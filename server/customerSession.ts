import { and, eq, gt } from "drizzle-orm";
import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { parse } from "cookie";
import { customerAccounts, customerSessions } from "../drizzle/schema";
import { getDb } from "./db";
import { hashHex, safeEqualHex } from "./customerSecurity";
import { isBanned } from "./bans";
export const CUSTOMER_COOKIE = "__Host-customer_session";
export const CUSTOMER_CSRF_COOKIE = "customer_csrf";
export type CustomerSession = {
  account: typeof customerAccounts.$inferSelect;
  sessionId: number;
  csrfToken: string;
  csrfHash: string;
};
export async function resolveCustomerSession(
  req: Request
): Promise<CustomerSession | null> {
  const token = parse(req.headers.cookie || "")[CUSTOMER_COOKIE];
  if (!token) return null;
  const db = await getDb();
  if (!db) throw new Error("Database is not available; customer session cannot be verified");
  const [rows] = await db
    .select({ s: customerSessions, a: customerAccounts })
    .from(customerSessions)
    .innerJoin(
      customerAccounts,
      eq(customerSessions.customerId, customerAccounts.id)
    )
    .where(
      and(
        eq(customerSessions.tokenHash, hashHex(token)),
        gt(customerSessions.expiresAt, new Date())
      )
    )
    .limit(1);
  if (!rows) return null;
  if (await isBanned("email", rows.a.email)) return null;
  // Require the double-submit value in a custom header; a browser-attached cookie
  // alone is not proof of same-origin intent.
  const csrf = req.headers["x-csrf-token"];
  return {
    account: rows.a,
    sessionId: rows.s.id,
    csrfToken: typeof csrf === "string" ? csrf : "",
    csrfHash: rows.s.csrfHash,
  };
}
export function requireCsrf(session: CustomerSession) {
  if (
    !session.csrfToken ||
    !safeEqualHex(hashHex(session.csrfToken), session.csrfHash)
  )
    throw new Error("CSRF validation failed");
}
export async function createCustomerSession(customerId: number, res: Response) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [owner] = await db.select({ email: customerAccounts.email }).from(customerAccounts).where(eq(customerAccounts.id, customerId)).limit(1);
  if (owner && (await isBanned("email", owner.email))) throw new Error("This account has been blocked");
  const token = randomBytes(32).toString("base64url"),
    csrf = randomBytes(32).toString("base64url"),
    expiresAt = new Date(Date.now() + 30 * 86400_000);
  await db
    .insert(customerSessions)
    .values({
      customerId,
      tokenHash: hashHex(token),
      csrfHash: hashHex(csrf),
      expiresAt,
    });
  res.cookie(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge: 30 * 86400_000,
  });
  res.cookie(CUSTOMER_CSRF_COOKIE, csrf, {
    httpOnly: false,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge: 30 * 86400_000,
  });
  return csrf;
}
export function clearCustomerSession(res: Response) {
  res.clearCookie(CUSTOMER_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge: 0,
  });
  res.clearCookie(CUSTOMER_CSRF_COOKIE, {
    httpOnly: false,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge: 0,
  });
}
