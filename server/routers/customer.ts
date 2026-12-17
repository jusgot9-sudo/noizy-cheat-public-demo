import { and, desc, eq, gt, inArray, lt, like, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { router, publicProcedure } from "../_core/trpc";
import { getActiveBan, isBanned } from "../bans";
import { getDb } from "../db";
import {
  customerAccounts as accounts,
  customerEmailCodes as codes,
  customerSessions as sessions,
  customerTickets as tickets,
  customerTicketMessages as messages,
  customerTicketAttachments as attachments,
  customerTicketReads as reads,
} from "../../drizzle/schema";
import {
  createEmailCode,
  hashCode,
  hashHex,
  passwordHash,
  parseAttachments,
  sendCustomerEmail,
  takeEmailCooldown,
  releaseEmailCooldown,
  EmailDeliveryError,
  EMAIL_COOLDOWN_SECONDS,
  validateAge,
  verifyPassword,
  verifyTurnstile,
  safeEqualHex,
  createVerifyLinkToken,
  verifyVerifyLinkToken,
  createPasswordResetToken,
  verifyPasswordResetToken,
  consumeRequestLimit,
} from "../customerSecurity";
import {
  clearCustomerSession,
  createCustomerSession,
  requireCsrf,
} from "../customerSession";
import { resolveAdmin } from "../adminAuth";
import { storageGetSignedUrl, storagePutPrivate } from "../storage";
import { getSettings } from "../store";
import { cancelTopup, createTopup, getCustomerWallet, WalletError } from "../wallet";
import { passwordStrength } from "../../shared/password";
import { WALLET_METHODS, normalizeWalletPayments, topupBounds, usableWalletMethods, validateTopupAmount } from "../../shared/wallet";

// Public Turnstile site key for NOIZY CHEAT domains; the secret remains server-side.
const TURNSTILE_SITE_KEY =
  process.env.TURNSTILE_SITE_KEY || "0x4AAAAAAGsbA6WREMl0bFUs";
import { getPublicOrigin } from "../publicOrigin";
import { deleteAccountContent, renderEmail, resetPasswordContent, verifyEmailContent } from "../emailTemplates";

const attachmentSchema = z
  .array(
    z.object({
      fileName: z.string().trim().min(1).max(180),
      // 16 MiB binary files need approximately 22.4 million Base64 characters.
      data: z.string().max(22_400_000),
    })
  )
  .max(5)
  .optional()
  .default([]);
const messageInputSchema = z
  .object({
    body: z.string().trim().max(10_000),
    attachments: attachmentSchema,
  })
  .refine(value => Boolean(value.body) || value.attachments.length > 0, {
    message: "Write a message or attach at least one file.",
    path: ["body"],
  });
const nameSchema = z.string().trim().min(1).max(120);
function fail(
  code:
    | "BAD_REQUEST"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "TOO_MANY_REQUESTS"
    | "SERVICE_UNAVAILABLE"
    | "NOT_FOUND",
  message: string
): never {
  throw new TRPCError({ code, message });
}
const codeIssuance = new Map<string, number[]>();
const resetIssuance = new Map<string, number[]>();
function rateCode(key: string) {
  const now = Date.now(),
    recent = (codeIssuance.get(key) || []).filter(x => x > now - 3600_000);
  if (recent.length >= 5) return false;
  recent.push(now);
  codeIssuance.set(key, recent);
  if (codeIssuance.size > 20_000) {
    for (const [bucketKey, timestamps] of codeIssuance) {
      const active = timestamps.filter(timestamp => timestamp > now - 3600_000);
      if (active.length) codeIssuance.set(bucketKey, active);
      else codeIssuance.delete(bucketKey);
    }
  }
  return true;
}
function enforceCustomerRateLimit(req: { ip?: string; socket?: { remoteAddress?: string } }, scope: string, identity: string, maximum: number, windowMs: number) {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const key = `${scope}:${ip}:${createHash("sha256").update(identity.trim().toLowerCase()).digest("hex").slice(0, 24)}`;
  const result = consumeRequestLimit(key, maximum, windowMs);
  if (!result.allowed) {
    fail("TOO_MANY_REQUESTS", "Too many attempts. Please wait a little and try again.");
  }
}
const customerProcedure = publicProcedure.use(({ ctx, next }) => {
  const s = ctx.customerSession;
  if (!s) fail("UNAUTHORIZED", "Customer sign-in required");
  if (!s.account.emailVerifiedAt || !s.account.profileCompletedAt)
    fail("FORBIDDEN", "Verified email and completed profile required");
  return next({ ctx: { ...ctx, customer: s.account, customerSession: s } });
});
const customerMutation = customerProcedure.use(({ ctx, next }) => {
  try {
    requireCsrf(ctx.customerSession);
  } catch {
    fail("FORBIDDEN", "CSRF validation failed");
  }
  return next({ ctx });
});
const profileMutation = publicProcedure.use(({ ctx, next }) => {
  const s = ctx.customerSession;
  if (!s?.account.emailVerifiedAt)
    fail("UNAUTHORIZED", "Verified customer sign-in required");
  try {
    requireCsrf(s);
  } catch {
    fail("FORBIDDEN", "CSRF validation failed");
  }
  return next({ ctx: { ...ctx, customer: s.account } });
});
const supportAdmin = publicProcedure.use(async ({ ctx, next }) => {
  const admin = await resolveAdmin(ctx.user);
  if (!admin) fail("FORBIDDEN", "Admin access required");
  return next({ ctx: { ...ctx, admin } });
});
const supportWriter = supportAdmin.use(({ ctx, next }) => {
  if (ctx.admin.role === "staff")
    fail("FORBIDDEN", "Your account has view-only access");
  return next({ ctx });
});
async function walletCall<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof WalletError) {
      fail(error.code === "SERVICE_UNAVAILABLE" ? "SERVICE_UNAVAILABLE" : error.code === "NOT_FOUND" ? "NOT_FOUND" : "BAD_REQUEST", error.message);
    }
    throw error;
  }
}
async function dbOrFail() {
  const db = await getDb();
  if (!db) fail("SERVICE_UNAVAILABLE", "Database unavailable");
  return db;
}
async function issueCode(
  email: string,
  purpose: "verify" | "delete",
  customerId: number
) {
  if (!rateCode(`${email}:${purpose}`))
    fail("TOO_MANY_REQUESTS", "Code issuance limit reached");
  const db = await dbOrFail();
  const [recent] = await db
    .select({ count: sql<number>`count(*)` })
    .from(codes)
    .where(
      and(
        eq(codes.customerId, customerId),
        eq(codes.purpose, purpose),
        gt(codes.createdAt, new Date(Date.now() - 60 * 60_000))
      )
    );
  if (Number(recent?.count || 0) >= 5)
    fail("TOO_MANY_REQUESTS", "Code issuance limit reached");
  const code = createEmailCode();
  const verifyLink = purpose === "verify"
    ? `${getPublicOrigin()}/account?verify=${encodeURIComponent(createVerifyLinkToken(customerId))}`
    : "";
  await db
    .insert(codes)
    .values({
      customerId,
      purpose,
      codeHash: hashCode(email, purpose, code),
      expiresAt: new Date(Date.now() + 600_000),
    });
  const content = purpose === "verify" ? verifyEmailContent(verifyLink) : deleteAccountContent(code);
  const { html, text } = renderEmail(content);
  try {
    await sendCustomerEmail(email, purpose === "verify" ? "Verify your NOIZY CHEAT account" : "Confirm account deletion", text, html);
  } catch (error) {
    // Admins read the exact reason in the server log ("[Email] NOT SENT ...") and in Admin -> E-mail delivery check.
    console.error(`[Email] ${purpose} e-mail failed:`, error instanceof EmailDeliveryError ? `${error.reason} - ${error.hint}` : error);
    releaseEmailCooldown(purpose === "verify" ? "verify" : "delete", email);
    fail("SERVICE_UNAVAILABLE", "Email delivery service is unavailable");
  }
}
async function completeEmailVerification(customerId: number, res: any) {
  const db = await dbOrFail();
  const [account] = await db.select().from(accounts).where(eq(accounts.id, customerId)).limit(1);
  if (!account) fail("BAD_REQUEST", "Invalid or expired verification link");
  // Already verified (link opened twice, verified via Google, or by an admin): report it
  // truthfully but do NOT start a new session from a replayed link.
  if (account.emailVerifiedAt) return { success: true, alreadyVerified: true, csrfToken: "" };
  await db.update(accounts).set({ emailVerifiedAt: new Date() }).where(eq(accounts.id, account.id));
  await db.delete(codes).where(and(eq(codes.customerId, account.id), eq(codes.purpose, "verify")));
  const csrfToken = await createCustomerSession(account.id, res);
  return { success: true, csrfToken };
}
async function notifyAdminOfTicket(ticketId: number, subject: string, customerEmail: string) {
  const supportEmail = process.env.SUPPORT_EMAIL?.trim() || "hacker@Noizycheat.store";
  if (!supportEmail) {
    console.warn("[Support email] SUPPORT_EMAIL is not configured; ticket notification skipped");
    return;
  }
  await sendCustomerEmail(
    supportEmail,
    `New NOIZY support ticket #${ticketId}`,
    `A customer opened a support ticket: ${subject} (${customerEmail}). Review it in the admin panel at ${getPublicOrigin()}/admin2010.`
  ).catch(error => console.warn("[Support email] Admin notification could not be sent:", error instanceof Error ? error.message : "unknown error"));
}
async function notifyCustomer(customerId: number) {
  const db = await dbOrFail();
  const [account] = await db
    .select({ email: accounts.email })
    .from(accounts)
    .where(eq(accounts.id, customerId))
    .limit(1);
  if (!account) return;
  await sendCustomerEmail(
    account.email,
    "A new NOIZY support message",
    `Our support team has replied to your private conversation. Sign in at ${getPublicOrigin()}/account to read it.`
  ).catch(error => console.warn("[Support email] Customer notification could not be sent:", error instanceof Error ? error.message : "unknown error"));
}
async function saveMessage(
  ticketId: number,
  senderType: "customer" | "admin",
  senderId: number,
  body: string,
  files: ReturnType<typeof parseAttachments>
) {
  const db = await dbOrFail();
  // Upload first so a failed private-storage operation cannot leave an empty
  // message row behind. Persist the message, attachment metadata and ticket
  // timestamp together so the conversation remains internally consistent.
  const uploadedFiles = await Promise.all(
    files.map(async file => {
      try {
        const uploaded = await storagePutPrivate(
          `support/${ticketId}/${randomBytes(12).toString("hex")}-${file.fileName}`,
          file.bytes,
          file.mime
        );
        return { file, objectKey: uploaded.key };
      } catch {
        fail("SERVICE_UNAVAILABLE", "Private attachment storage is unavailable");
      }
    })
  );
  return db.transaction(async tx => {
    const [row] = await tx
      .insert(messages)
      .values({ ticketId, senderType, senderId, body })
      .$returningId();
    if (uploadedFiles.length) {
      await tx.insert(attachments).values(
        uploadedFiles.map(({ file, objectKey }) => ({
          messageId: row.id,
          objectKey,
          filename: file.fileName,
          mimeType: file.mime,
          byteSize: file.size,
        }))
      );
    }
    await tx
      .update(tickets)
      .set({ updatedAt: new Date() })
      .where(eq(tickets.id, ticketId));
    return row.id;
  });
}
async function createTicketWithFirstMessage(
  customerId: number,
  subject: string,
  senderType: "customer" | "admin",
  senderId: number,
  body: string,
  files: ReturnType<typeof parseAttachments>
) {
  const db = await dbOrFail();
  return db.transaction(async tx => {
    const [ticket] = await tx
      .insert(tickets)
      .values({ customerId, subject })
      .$returningId();
    // Keep the initial ticket and its first message in one DB transaction.
    // A failed private upload or message insert therefore cannot expose an
    // empty conversation to either the customer or support team.
    const uploadedFiles = await Promise.all(
      files.map(async file => {
        try {
          const uploaded = await storagePutPrivate(
            `support/${ticket.id}/${randomBytes(12).toString("hex")}-${file.fileName}`,
            file.bytes,
            file.mime
          );
          return { file, objectKey: uploaded.key };
        } catch {
          fail("SERVICE_UNAVAILABLE", "Private attachment storage is unavailable");
        }
      })
    );
    const [message] = await tx
      .insert(messages)
      .values({ ticketId: ticket.id, senderType, senderId, body })
      .$returningId();
    if (uploadedFiles.length) {
      await tx.insert(attachments).values(
        uploadedFiles.map(({ file, objectKey }) => ({
          messageId: message.id,
          objectKey,
          filename: file.fileName,
          mimeType: file.mime,
          byteSize: file.size,
        }))
      );
    }
    return ticket.id;
  });
}

async function renderMessages(ticketId: number) {
  const db = await dbOrFail();
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.ticketId, ticketId))
    .orderBy(messages.createdAt);
  if (!rows.length) return [];
  const [owner] = await db
    .select({ name: accounts.name })
    .from(accounts)
    .innerJoin(tickets, eq(tickets.customerId, accounts.id))
    .where(eq(tickets.id, ticketId))
    .limit(1);
  const fileRows = await db
    .select()
    .from(attachments)
    .where(inArray(attachments.messageId, rows.map(row => row.id)));
  const filesByMessage = new Map<number, typeof fileRows>();
  for (const file of fileRows) {
    const current = filesByMessage.get(file.messageId) ?? [];
    current.push(file);
    filesByMessage.set(file.messageId, current);
  }
  return Promise.all(
    rows.map(async message => ({
      id: message.id,
      authorType: message.senderType,
      authorName:
        message.senderType === "admin" ? "Support" : owner?.name || "Customer",
      body: message.body,
      createdAt: message.createdAt.toISOString(),
      attachments: await Promise.all(
        (filesByMessage.get(message.id) ?? []).map(async file => ({
          fileName: file.filename,
          mime: file.mimeType,
          size: file.byteSize,
          signedUrl: await storageGetSignedUrl(file.objectKey, 300),
        }))
      ),
    }))
  );
}
async function ownTicket(ticketId: number, customerId: number) {
  const db = await dbOrFail();
  const [ticket] = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, ticketId), eq(tickets.customerId, customerId)))
    .limit(1);
  if (!ticket) fail("NOT_FOUND", "Ticket not found");
  return ticket;
}
async function readMark(
  ticketId: number,
  kind: "customer" | "admin",
  id: number
) {
  const db = await dbOrFail();
  const [existing] = await db
    .select({ id: reads.id })
    .from(reads)
    .where(
      and(
        eq(reads.ticketId, ticketId),
        eq(reads.readerType, kind),
        eq(reads.readerId, id)
      )
    )
    .orderBy(desc(reads.lastReadAt))
    .limit(1);
  if (existing) {
    await db.update(reads).set({ lastReadAt: new Date() }).where(eq(reads.id, existing.id));
  } else {
    await db.insert(reads).values({ ticketId, readerType: kind, readerId: id, lastReadAt: new Date() });
  }
}
export const customerRouter = router({
  auth: router({
    config: publicProcedure.query(() => ({
      turnstileSiteKey: TURNSTILE_SITE_KEY,
    })),
    me: publicProcedure.query(({ ctx }) => {
      const s = ctx.customerSession;
      return {
        account: s
          ? {
              id: s.account.id,
              email: s.account.email,
              name: s.account.name || "",
              age: s.account.age,
              emailVerifiedAt: s.account.emailVerifiedAt?.toISOString() || null,
              profileComplete: Boolean(s.account.profileCompletedAt),
              googleLinked: Boolean(s.account.googleSub),
            }
          : null,
        csrfToken: s?.csrfToken || null,
      };
    }),
    register: publicProcedure
      .input(
        z.object({
          email: z.email(),
          name: nameSchema,
          age: z.number().int(),
          password: z.string().min(10).max(256),
          turnstileToken: z.string().min(1),
        })
      )
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "register", input.email, 5, 60 * 60_000);
        if (!validateAge(input.age))
          fail("BAD_REQUEST", "You must be at least 13 years old");
        if (!(await verifyTurnstile(input.turnstileToken, ctx.req.ip)))
          fail("FORBIDDEN", "Turnstile verification failed");
        const db = await dbOrFail(),
          email = input.email.trim().toLowerCase();
        if (await isBanned("email", email)) fail("FORBIDDEN", "This e-mail address is blocked");
        const strength = passwordStrength(input.password);
        if (!strength.allowed) fail("BAD_REQUEST", `Password is too weak. ${strength.hint}`);
        const pw = await passwordHash(input.password);
        try {
          const [r] = await db
            .insert(accounts)
            .values({
              email,
              name: input.name,
              age: input.age,
              profileCompletedAt: new Date(),
              ...{ passwordSalt: pw.salt, passwordHash: pw.hash },
            })
            .$returningId();
          takeEmailCooldown("verify", email);
          let emailSent = true;
          try {
            await issueCode(email, "verify", r.id);
          } catch (mailError) {
            if (!(mailError instanceof TRPCError)) throw mailError;
            emailSent = false; // account exists; the person can press "Resend" once mail delivery works
          }
          return { success: true, verificationRequired: true, emailSent, retryAfterSeconds: emailSent ? EMAIL_COOLDOWN_SECONDS : 5 };
        } catch (e) {
          if (e instanceof TRPCError) throw e;
          fail("BAD_REQUEST", "An account with this email may already exist");
        }
      }),
    verifyEmail: publicProcedure
      .input(z.object({ email: z.email(), code: z.string().regex(/^\d{6}$/) }))
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "verify-email", input.email, 8, 15 * 60_000);
        const db = await dbOrFail(),
          email = input.email.toLowerCase();
        const [account] = await db
          .select()
          .from(accounts)
          .where(eq(accounts.email, email))
          .limit(1);
        if (!account) fail("BAD_REQUEST", "Invalid or expired code");
        const [code] = await db
          .select()
          .from(codes)
          .where(
            and(
              eq(codes.customerId, account.id),
              eq(codes.purpose, "verify"),
              gt(codes.expiresAt, new Date())
            )
          )
          .orderBy(desc(codes.createdAt))
          .limit(1);
        if (!code || code.attempts >= 5)
          fail("BAD_REQUEST", "Invalid or expired code");
        if (
          !safeEqualHex(hashCode(email, "verify", input.code), code.codeHash)
        ) {
          await db
            .update(codes)
            .set({ attempts: sql`${codes.attempts} + 1` })
            .where(
              and(
                eq(codes.id, code.id),
                lt(codes.attempts, 5),
                gt(codes.expiresAt, new Date())
              )
            );
          fail("BAD_REQUEST", "Invalid or expired code");
        }
        await db.delete(codes).where(eq(codes.id, code.id));
        return completeEmailVerification(account.id, ctx.res);
      }),
    verifyEmailLink: publicProcedure
      .input(z.object({ token: z.string().min(20).max(512) }))
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "verify-email-link", input.token, 10, 15 * 60_000);
        const customerId = verifyVerifyLinkToken(input.token);
        if (!customerId) fail("BAD_REQUEST", "Invalid or expired verification link");
        return completeEmailVerification(customerId, ctx.res);
      }),
    requestPasswordReset: publicProcedure
      .input(z.object({ email: z.email(), turnstileToken: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "password-reset", input.email, 3, 60 * 60_000);
        const ip = ctx.req.ip || ctx.req.socket.remoteAddress || "unknown";
        enforceCustomerRateLimit(ctx.req, "password-reset-ip", ip, 12, 60 * 60_000);
        if (!(await verifyTurnstile(input.turnstileToken, ctx.req.ip)))
          fail("FORBIDDEN", "Turnstile verification failed");
        const email = input.email.trim().toLowerCase(), now = Date.now();
        // One reset e-mail per minute per address (same answer whether or not the account exists).
        const waitReset = takeEmailCooldown("password-reset", email);
        if (waitReset > 0) fail("TOO_MANY_REQUESTS", `Please wait ${waitReset}s before requesting another email.`);
        const recent = (resetIssuance.get(email) || []).filter(x => x > now - 3600_000);
        if (recent.length >= 3) return { success: true };
        recent.push(now); resetIssuance.set(email, recent);
        const db = await dbOrFail();
        const [account] = await db.select().from(accounts).where(eq(accounts.email, email)).limit(1);
        if (account?.passwordHash && account.emailVerifiedAt) {
          const token = createPasswordResetToken(account.id, account.passwordHash);
          const url = `${getPublicOrigin()}/account?reset=${encodeURIComponent(token)}`;
          const { html, text } = renderEmail(resetPasswordContent(url));
          await sendCustomerEmail(email, "Reset your NOIZY CHEAT password", text, html).catch(error => {
            console.error("[Password reset] E-mail delivery failed:", error instanceof EmailDeliveryError ? `${error.reason} - ${error.hint}` : error);
            releaseEmailCooldown("password-reset", email); // our failure: let them try again straight away
          });
        } else if (account && !account.emailVerifiedAt) {
          // The address was never verified (often because the first e-mail never arrived), so a reset link would
          // be refused. Send a fresh verification link instead; the reply to the visitor stays identical.
          await issueCode(email, "verify", account.id).catch(error => {
            console.error("[Password reset] Verification e-mail for an unverified account failed:", error instanceof Error ? error.message : error);
            releaseEmailCooldown("password-reset", email);
          });
        }
        return { success: true, retryAfterSeconds: EMAIL_COOLDOWN_SECONDS };
      }),
    completePasswordReset: publicProcedure
      .input(z.object({ token: z.string().min(20).max(512), password: z.string().min(10).max(256) }))
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "complete-password-reset", input.token, 6, 15 * 60_000);
        const parsed = verifyPasswordResetToken(input.token);
        if (!parsed) fail("BAD_REQUEST", "This reset link has expired or was already used. Please request a new one.");
        const db = await dbOrFail();
        const [account] = await db.select().from(accounts).where(eq(accounts.id, parsed.customerId)).limit(1);
        if (!account?.passwordHash || !safeEqualHex(hashHex(account.passwordHash), parsed.credentialHash))
          fail("BAD_REQUEST", "This reset link has expired or was already used. Please request a new one.");
        const strength = passwordStrength(input.password);
        if (!strength.allowed) fail("BAD_REQUEST", `Password is too weak. ${strength.hint}`);
        const next = await passwordHash(input.password);
        await db.update(accounts).set({ passwordSalt: next.salt, passwordHash: next.hash }).where(eq(accounts.id, account.id));
        await db.delete(sessions).where(eq(sessions.customerId, account.id));
        clearCustomerSession(ctx.res);
        return { success: true };
      }),
    resendCode: publicProcedure
      .input(z.object({ email: z.email() }))
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "resend-verification", input.email, 5, 60 * 60_000);
        const db = await dbOrFail(),
          email = input.email.toLowerCase(),
          [account] = await db
            .select()
            .from(accounts)
            .where(eq(accounts.email, email))
            .limit(1);
        const waitVerify = takeEmailCooldown("verify", email);
        if (waitVerify > 0) fail("TOO_MANY_REQUESTS", `Please wait ${waitVerify}s before requesting another email.`);
        if (account && !account.emailVerifiedAt) {
          try {
            await issueCode(email, "verify", account.id);
          } catch (error) {
            releaseEmailCooldown("verify", email);
            throw error;
          }
        }
        return { success: true, retryAfterSeconds: EMAIL_COOLDOWN_SECONDS };
      }),
    login: publicProcedure
      .input(
        z.object({
          email: z.email(),
          password: z.string().min(1).max(256),
          turnstileToken: z.string().min(1),
        })
      )
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "customer-login", input.email, 10, 15 * 60_000);
        const ip = ctx.req.ip || ctx.req.socket.remoteAddress || "unknown";
        enforceCustomerRateLimit(ctx.req, "customer-login-ip", ip, 30, 15 * 60_000);
        if (!(await verifyTurnstile(input.turnstileToken, ctx.req.ip)))
          fail("FORBIDDEN", "Turnstile verification failed");
        const db = await dbOrFail(),
          [a] = await db
            .select()
            .from(accounts)
            .where(eq(accounts.email, input.email.toLowerCase()))
            .limit(1);
        if (
          !a?.passwordHash ||
          !a.passwordSalt ||
          !(await verifyPassword(
            input.password,
            a.passwordSalt,
            a.passwordHash
          ))
        )
          fail("UNAUTHORIZED", "Invalid email or password");
        const ban = await getActiveBan("email", a.email);
        if (ban) {
          if (ban.expiresAt === null)
            fail("FORBIDDEN", "ACCOUNT_BANNED_PERMANENT");
          fail("FORBIDDEN", `ACCOUNT_BANNED_UNTIL:${ban.expiresAt}`);
        }
        if (!a.emailVerifiedAt) return { verificationRequired: true };
        const csrf = await createCustomerSession(a.id, ctx.res);
        return { success: true, verificationRequired: false, csrfToken: csrf };
      }),
    completeProfile: profileMutation
      .input(z.object({ name: nameSchema, age: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        if (!validateAge(input.age))
          fail("BAD_REQUEST", "You must be at least 13 years old");
        const db = await dbOrFail();
        await db
          .update(accounts)
          .set({
            name: input.name,
            age: input.age,
            profileCompletedAt: new Date(),
          })
          .where(eq(accounts.id, ctx.customer.id));
        return { success: true };
      }),
    logout: publicProcedure.mutation(async ({ ctx }) => {
      if (ctx.customerSession) {
        try {
          requireCsrf(ctx.customerSession);
        } catch {
          fail("FORBIDDEN", "CSRF validation failed");
        }
        const db = await dbOrFail();
        await db
          .delete(sessions)
          .where(eq(sessions.id, ctx.customerSession.sessionId));
      }
      clearCustomerSession(ctx.res);
      return { success: true };
    }),
  }),
  account: router({
    requestDeletionCode: customerMutation.mutation(async ({ ctx }) => {
      await issueCode(ctx.customer.email, "delete", ctx.customer.id);
      return { success: true };
    }),
    deleteWithCode: customerMutation
      .input(z.object({ code: z.string().regex(/^\d{6}$/) }))
      .mutation(async ({ ctx, input }) => {
        const db = await dbOrFail(),
          [c] = await db
            .select()
            .from(codes)
            .where(
              and(
                eq(codes.customerId, ctx.customer.id),
                eq(codes.purpose, "delete"),
                gt(codes.expiresAt, new Date())
              )
            )
            .orderBy(desc(codes.createdAt))
            .limit(1);
        if (
          !c ||
          c.attempts >= 5 ||
          !safeEqualHex(
            hashCode(ctx.customer.email, "delete", input.code),
            c.codeHash
          )
        ) {
          if (c)
            await db
              .update(codes)
              .set({ attempts: sql`${codes.attempts} + 1` })
              .where(
                and(
                  eq(codes.id, c.id),
                  lt(codes.attempts, 5),
                  gt(codes.expiresAt, new Date())
                )
              );
          fail("BAD_REQUEST", "Invalid or expired code");
        }
        enforceCustomerRateLimit(ctx.req, "account-delete", String(ctx.customer.id), 5, 15 * 60_000);
        // Remove relational data atomically. Private object-store blobs may remain
        // orphaned because the configured storage adapter exposes no delete API.
        await db.transaction(async tx => {
          const owned = await tx
            .select({ id: tickets.id })
            .from(tickets)
            .where(eq(tickets.customerId, ctx.customer.id));
          const ticketIds = owned.map(ticket => ticket.id);
          if (ticketIds.length) {
            const ownedMessages = await tx
              .select({ id: messages.id })
              .from(messages)
              .where(inArray(messages.ticketId, ticketIds));
            const messageIds = ownedMessages.map(message => message.id);
            if (messageIds.length) {
              await tx.delete(attachments).where(inArray(attachments.messageId, messageIds));
              await tx.delete(messages).where(inArray(messages.id, messageIds));
            }
            await tx.delete(reads).where(inArray(reads.ticketId, ticketIds));
            await tx.delete(tickets).where(inArray(tickets.id, ticketIds));
          }
          await tx.delete(codes).where(eq(codes.customerId, ctx.customer.id));
          await tx.delete(sessions).where(eq(sessions.customerId, ctx.customer.id));
          await tx.delete(accounts).where(eq(accounts.id, ctx.customer.id));
        });
        clearCustomerSession(ctx.res);
        return { success: true };
      }),
  }),
  wallet: router({
    /** Balance, history and (only when the wallet is on) the payment details to pay to. */
    overview: customerProcedure.query(async ({ ctx }) => {
      const settings = await getSettings();
      if (!settings.walletEnabled) return { enabled: false as const };
      const payments = normalizeWalletPayments(settings.walletPayments);
      const methods = usableWalletMethods(payments);
      const { min, max } = topupBounds(payments);
      const wallet = await walletCall(() => getCustomerWallet(ctx.customer.id));
      return {
        enabled: true as const,
        methods,
        bounds: { min, max },
        details: {
          bank_transfer: methods.includes("bank_transfer") ? payments.bank : null,
          google_pay: methods.includes("google_pay") ? payments.googlePay : null,
          paypal: methods.includes("paypal") ? payments.paypal : null,
        },
        ...wallet,
      };
    }),
    requestTopup: customerMutation
      .input(
        z.object({
          method: z.enum(WALLET_METHODS),
          amountLkr: z.number().int().positive(),
          reference: z.string().trim().min(4, "Enter the payment reference or transaction ID").max(120),
          note: z.string().trim().max(300).optional().default(""),
          // 8 MiB image as Base64 is about 11.2 million characters.
          receipt: z.object({ fileName: z.string().trim().min(1).max(180), data: z.string().max(11_300_000) }).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const limit = consumeRequestLimit(`wallet-topup:${ctx.customer.id}`, 6, 60 * 60_000);
        if (!limit.allowed) fail("TOO_MANY_REQUESTS", "Too many top-up requests. Please wait a little and try again.");
        const settings = await getSettings();
        if (!settings.walletEnabled) fail("FORBIDDEN", "The wallet is not available right now.");
        const payments = normalizeWalletPayments(settings.walletPayments);
        if (!usableWalletMethods(payments).includes(input.method)) fail("BAD_REQUEST", "That payment method is not available.");
        const amountProblem = validateTopupAmount(input.amountLkr, payments);
        if (amountProblem) fail("BAD_REQUEST", amountProblem);
        if (input.method === "bank_transfer" && !input.receipt) fail("BAD_REQUEST", "Attach a photo or screenshot of your bank transfer receipt.");

        let receiptKey: string | null = null;
        if (input.receipt) {
          let parsed: ReturnType<typeof parseAttachments>[number];
          try {
            [parsed] = parseAttachments([input.receipt]);
          } catch (error) {
            fail("BAD_REQUEST", error instanceof Error ? error.message : "Invalid receipt file");
          }
          if (!parsed.mime.startsWith("image/") || parsed.size > 8 * 1024 * 1024) fail("BAD_REQUEST", "The receipt must be an image up to 8 MB.");
          try {
            const safeName = parsed.fileName.replace(/[^A-Za-z0-9._-]/g, "_").slice(-80);
            const stored = await storagePutPrivate(`wallet/${ctx.customer.id}/${randomBytes(12).toString("hex")}-${safeName}`, parsed.bytes, parsed.mime);
            receiptKey = stored.key;
          } catch {
            fail("SERVICE_UNAVAILABLE", "Receipt storage is unavailable. Try again shortly.");
          }
        }
        const created = await walletCall(() =>
          createTopup({
            customerId: ctx.customer.id,
            method: input.method,
            amountLkr: input.amountLkr,
            reference: input.reference,
            note: input.note,
            receiptKey,
          })
        );
        return { success: true, id: created.id };
      }),
    cancelTopup: customerMutation
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await walletCall(() => cancelTopup(ctx.customer.id, input.id));
        return { success: true };
      }),
  }),
  tickets: router({
    list: customerProcedure.query(async ({ ctx }) => {
      const db = await dbOrFail(),
        rows = await db
          .select()
          .from(tickets)
          .where(eq(tickets.customerId, ctx.customer.id))
          .orderBy(desc(tickets.updatedAt));
      return Promise.all(
        rows.map(async t => {
          const [last] = await db
            .select()
            .from(messages)
            .where(eq(messages.ticketId, t.id))
            .orderBy(desc(messages.createdAt))
            .limit(1);
          const [read] = await db
            .select()
            .from(reads)
            .where(
              and(
                eq(reads.ticketId, t.id),
                eq(reads.readerType, "customer"),
                eq(reads.readerId, ctx.customer.id)
              )
            )
            .orderBy(desc(reads.lastReadAt))
            .limit(1);
          const unread = await db
            .select({ n: sql<number>`count(*)` })
            .from(messages)
            .where(
              and(
                eq(messages.ticketId, t.id),
                eq(messages.senderType, "admin"),
                read ? gt(messages.createdAt, read.lastReadAt) : sql`1=1`
              )
            );
          return {
            id: t.id,
            subject: t.subject,
            status: t.status,
            createdAt: t.createdAt.toISOString(),
            lastMessageAt:
              last?.createdAt.toISOString() || t.createdAt.toISOString(),
            unreadCount: Number(unread[0]?.n || 0),
          };
        })
      );
    }),
    create: customerMutation
      .input(
        z.object({
          subject: z.string().trim().min(1).max(180).refine(value => !/[\u0000-\u001f\u007f]/.test(value), "Subject contains unsupported characters"),
        }).and(messageInputSchema)
      )
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "ticket-create", String(ctx.customer.id), 5, 60 * 60_000);
        const files = parseAttachments(input.attachments);
        const ticketId = await createTicketWithFirstMessage(
          ctx.customer.id,
          input.subject,
          "customer",
          ctx.customer.id,
          input.body,
          files
        );
        await notifyAdminOfTicket(ticketId, input.subject, ctx.customer.email);
        return { id: ticketId };
      }),
    messages: customerProcedure
      .input(z.object({ ticketId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await ownTicket(input.ticketId, ctx.customer.id);
        await readMark(input.ticketId, "customer", ctx.customer.id);
        return renderMessages(input.ticketId);
      }),
    send: customerMutation
      .input(
        z.object({ ticketId: z.number().int().positive() }).and(messageInputSchema)
      )
      .mutation(async ({ ctx, input }) => {
        enforceCustomerRateLimit(ctx.req, "ticket-message", String(ctx.customer.id), 30, 15 * 60_000);
        const t = await ownTicket(input.ticketId, ctx.customer.id);
        if (t.status === "closed") fail("FORBIDDEN", "This ticket is closed");
        const files = parseAttachments(input.attachments);
        await saveMessage(t.id, "customer", ctx.customer.id, input.body, files);
        await notifyAdminOfTicket(t.id, t.subject, ctx.customer.email);
        return { success: true };
      }),
  }),
});
export const supportAdminRouter = router({
  list: supportAdmin.query(async ({ ctx }) => {
    const db = await dbOrFail(),
      rows = await db
        .select({ t: tickets, a: accounts })
        .from(tickets)
        .innerJoin(accounts, eq(tickets.customerId, accounts.id))
        .orderBy(desc(tickets.updatedAt));
    return Promise.all(
      rows.map(async ({ t, a }) => {
        const [last] = await db
          .select()
          .from(messages)
          .where(eq(messages.ticketId, t.id))
          .orderBy(desc(messages.createdAt))
          .limit(1);
        const [read] = await db
          .select()
          .from(reads)
          .where(
            and(
              eq(reads.ticketId, t.id),
              eq(reads.readerType, "admin"),
              eq(reads.readerId, ctx.admin.userId)
            )
          )
          .orderBy(desc(reads.lastReadAt))
          .limit(1);
        const u = await db
          .select({ n: sql<number>`count(*)` })
          .from(messages)
          .where(
            and(
              eq(messages.ticketId, t.id),
              eq(messages.senderType, "customer"),
              read ? gt(messages.createdAt, read.lastReadAt) : sql`1=1`
            )
          );
        return {
          id: t.id,
          subject: t.subject,
          status: t.status,
          createdAt: t.createdAt.toISOString(),
          lastMessageAt:
            last?.createdAt.toISOString() || t.createdAt.toISOString(),
          unreadCount: Number(u[0]?.n || 0),
          customerId: a.id,
          customerName: a.name || "",
          customerEmail: a.email,
        };
      })
    );
  }),
  customers: supportWriter
    .input(z.object({ query: z.string().trim().min(2).max(120) }))
    .query(async ({ input }) => {
      const db = await dbOrFail();
      return (
        await db
          .select({
            id: accounts.id,
            name: accounts.name,
            email: accounts.email,
          })
          .from(accounts)
          .where(
            or(
              like(accounts.email, `%${input.query}%`),
              like(accounts.name, `%${input.query}%`)
            )
          )
          .limit(50)
      ).map(row => ({ ...row, id: row.id }));
    }),
  startConversation: supportWriter
    .input(
      z.object({
        customerId: z.number().int().positive(),
        body: z.string().trim().min(1).max(10000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      enforceCustomerRateLimit(ctx.req, "support-start", String(ctx.admin.userId), 30, 15 * 60_000);
      const db = await dbOrFail(),
        [a] = await db
          .select()
          .from(accounts)
          .where(eq(accounts.id, input.customerId))
          .limit(1);
      if (!a || !a.emailVerifiedAt || !a.profileCompletedAt)
        fail("BAD_REQUEST", "Customer account unavailable");
      const ticketId = await createTicketWithFirstMessage(
        a.id,
        "Support conversation",
        "admin",
        ctx.admin.userId,
        input.body,
        []
      );
      await notifyCustomer(a.id);
      return { id: ticketId };
    }),
  messages: supportAdmin
    .input(z.object({ ticketId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const db = await dbOrFail(),
        [t] = await db
          .select()
          .from(tickets)
          .where(eq(tickets.id, input.ticketId))
          .limit(1);
      if (!t) fail("NOT_FOUND", "Ticket not found");
      await readMark(t.id, "admin", ctx.admin.userId);
      return renderMessages(t.id);
    }),
  reply: supportWriter
    .input(
      z.object({ ticketId: z.number().int().positive() }).and(messageInputSchema)
    )
    .mutation(async ({ ctx, input }) => {
      enforceCustomerRateLimit(ctx.req, "support-reply", String(ctx.admin.userId), 60, 15 * 60_000);
      const db = await dbOrFail(),
        [t] = await db
          .select()
          .from(tickets)
          .where(eq(tickets.id, input.ticketId))
          .limit(1);
      if (!t) fail("NOT_FOUND", "Ticket not found");
      if (t.status === "closed") fail("FORBIDDEN", "Reopen this ticket before replying");
      await saveMessage(
        t.id,
        "admin",
        ctx.admin.userId,
        input.body,
        parseAttachments(input.attachments)
      );
      await notifyCustomer(t.customerId);
      return { success: true };
    }),
  close: supportWriter
    .input(z.object({ ticketId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await dbOrFail();
      const [ticket] = await db.select({ id: tickets.id }).from(tickets).where(eq(tickets.id, input.ticketId)).limit(1);
      if (!ticket) fail("NOT_FOUND", "Ticket not found");
      await db.update(tickets).set({ status: "closed", updatedAt: new Date() }).where(eq(tickets.id, input.ticketId));
      return { success: true };
    }),
  reopen: supportWriter
    .input(z.object({ ticketId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = await dbOrFail();
      const [ticket] = await db.select({ id: tickets.id }).from(tickets).where(eq(tickets.id, input.ticketId)).limit(1);
      if (!ticket) fail("NOT_FOUND", "Ticket not found");
      await db.update(tickets).set({ status: "open", updatedAt: new Date() }).where(eq(tickets.id, input.ticketId));
      return { success: true };
    }),
});
