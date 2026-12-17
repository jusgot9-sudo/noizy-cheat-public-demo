import { and, count, desc, eq, sql } from "drizzle-orm";
import { customerAccounts, walletAccounts, walletTopups, walletTransactions } from "../drizzle/schema";
import {
  WALLET_HARD_MAX_BALANCE_LKR,
  WALLET_MAX_PENDING_TOPUPS,
  lkrToCents,
  topupReferenceKey,
  type WalletMethod,
} from "../shared/wallet";
import { getDb } from "./db";

/** A problem the customer or admin can fix; routers turn this into a friendly error. */
export class WalletError extends Error {
  constructor(
    message: string,
    readonly code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" | "SERVICE_UNAVAILABLE" = "BAD_REQUEST",
  ) {
    super(message);
  }
}

const MAX_BALANCE_CENTS = lkrToCents(WALLET_HARD_MAX_BALANCE_LKR);

async function requireDb() {
  const db = await getDb();
  if (!db) throw new WalletError("Database unavailable", "SERVICE_UNAVAILABLE");
  return db;
}

function isDuplicateKey(error: unknown): boolean {
  const e = error as { code?: string; errno?: number; cause?: { code?: string; errno?: number } } | null;
  return e?.code === "ER_DUP_ENTRY" || e?.errno === 1062 || e?.cause?.code === "ER_DUP_ENTRY" || e?.cause?.errno === 1062;
}

function affected(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  return Number((header as { affectedRows?: number } | null)?.affectedRows ?? 0);
}

export async function getBalanceCents(customerId: number): Promise<number> {
  const db = await requireDb();
  const [row] = await db.select({ balanceCents: walletAccounts.balanceCents }).from(walletAccounts).where(eq(walletAccounts.customerId, customerId)).limit(1);
  return row?.balanceCents ?? 0;
}

export async function getCustomerWallet(customerId: number) {
  const db = await requireDb();
  const [balanceCents, transactions, topups] = await Promise.all([
    getBalanceCents(customerId),
    db.select().from(walletTransactions).where(eq(walletTransactions.customerId, customerId)).orderBy(desc(walletTransactions.id)).limit(30),
    db.select().from(walletTopups).where(eq(walletTopups.customerId, customerId)).orderBy(desc(walletTopups.id)).limit(20),
  ]);
  return {
    balanceCents,
    transactions: transactions.map(t => ({
      id: t.id,
      kind: t.kind,
      amountCents: t.amountCents,
      balanceAfterCents: t.balanceAfterCents,
      reference: t.reference,
      createdAt: t.createdAt.toISOString(),
    })),
    topups: topups.map(t => ({
      id: t.id,
      method: t.method,
      amountCents: t.amountCents,
      reference: t.reference,
      status: t.status,
      reviewNote: t.reviewNote || "",
      createdAt: t.createdAt.toISOString(),
    })),
  };
}

export async function createTopup(input: {
  customerId: number;
  method: WalletMethod;
  amountLkr: number;
  reference: string;
  note: string;
  receiptKey: string | null;
}) {
  const db = await requireDb();
  const [pending] = await db
    .select({ n: count() })
    .from(walletTopups)
    .where(and(eq(walletTopups.customerId, input.customerId), eq(walletTopups.status, "pending")));
  if ((pending?.n ?? 0) >= WALLET_MAX_PENDING_TOPUPS) {
    throw new WalletError(`You already have ${WALLET_MAX_PENDING_TOPUPS} top-ups waiting for review. Please wait for them to be checked.`, "CONFLICT");
  }
  const reference = input.reference.trim().slice(0, 120);
  try {
    const [row] = await db
      .insert(walletTopups)
      .values({
        customerId: input.customerId,
        method: input.method,
        amountCents: lkrToCents(input.amountLkr),
        reference,
        referenceKey: topupReferenceKey(input.method, reference),
        note: input.note.trim().slice(0, 300),
        receiptKey: input.receiptKey,
      })
      .$returningId();
    return { id: row.id };
  } catch (error) {
    if (isDuplicateKey(error)) throw new WalletError("This payment reference was already submitted. If this is a mistake, contact support.", "CONFLICT");
    throw error;
  }
}

export async function cancelTopup(customerId: number, topupId: number) {
  const db = await requireDb();
  const result = await db
    .update(walletTopups)
    .set({ status: "cancelled", reviewedAt: new Date(), reviewedBy: "customer" })
    .where(and(eq(walletTopups.id, topupId), eq(walletTopups.customerId, customerId), eq(walletTopups.status, "pending")));
  if (affected(result) !== 1) throw new WalletError("This top-up can no longer be cancelled.", "CONFLICT");
}

/**
 * Credit the customer. Runs in ONE transaction: the top-up row is locked, must still be pending,
 * and the UNIQUE topupId on wallet_transactions means a second approval can never credit again.
 */
export async function approveTopup(topupId: number, actorEmail: string) {
  const db = await requireDb();
  return db.transaction(async tx => {
    const [topup] = await tx.select().from(walletTopups).where(eq(walletTopups.id, topupId)).limit(1).for("update");
    if (!topup) throw new WalletError("Top-up not found", "NOT_FOUND");
    if (topup.status !== "pending") throw new WalletError(`This top-up was already ${topup.status}.`, "CONFLICT");

    await tx.insert(walletAccounts).values({ customerId: topup.customerId }).onDuplicateKeyUpdate({ set: { customerId: topup.customerId } });
    const credited = await tx
      .update(walletAccounts)
      .set({ balanceCents: sql`${walletAccounts.balanceCents} + ${topup.amountCents}` })
      .where(and(eq(walletAccounts.customerId, topup.customerId), sql`${walletAccounts.balanceCents} + ${topup.amountCents} <= ${MAX_BALANCE_CENTS}`));
    if (affected(credited) !== 1) throw new WalletError("This would take the wallet above the maximum balance.", "CONFLICT");

    const [account] = await tx.select({ balanceCents: walletAccounts.balanceCents }).from(walletAccounts).where(eq(walletAccounts.customerId, topup.customerId)).limit(1);
    await tx.insert(walletTransactions).values({
      customerId: topup.customerId,
      kind: "credit",
      amountCents: topup.amountCents,
      reference: `Top-up #${topup.id}`,
      topupId: topup.id,
      balanceAfterCents: account?.balanceCents ?? topup.amountCents,
      actor: actorEmail.toLowerCase(),
    });
    await tx.update(walletTopups).set({ status: "approved", reviewedBy: actorEmail.toLowerCase(), reviewedAt: new Date() }).where(eq(walletTopups.id, topup.id));
    return { customerId: topup.customerId, amountCents: topup.amountCents, balanceCents: account?.balanceCents ?? 0 };
  });
}

export async function rejectTopup(topupId: number, actorEmail: string, reason: string) {
  const db = await requireDb();
  const result = await db
    .update(walletTopups)
    .set({ status: "rejected", reviewedBy: actorEmail.toLowerCase(), reviewNote: reason.trim().slice(0, 300), reviewedAt: new Date() })
    .where(and(eq(walletTopups.id, topupId), eq(walletTopups.status, "pending")));
  if (affected(result) !== 1) throw new WalletError("This top-up was already reviewed.", "CONFLICT");
}

/** Manual credit or debit by staff (refunds, corrections, spending on an order). Never below zero. */
export async function adjustWallet(input: { customerId: number; kind: "credit" | "debit"; amountLkr: number; reason: string; actorEmail: string }) {
  const db = await requireDb();
  const cents = lkrToCents(input.amountLkr);
  return db.transaction(async tx => {
    const [customer] = await tx.select({ id: customerAccounts.id }).from(customerAccounts).where(eq(customerAccounts.id, input.customerId)).limit(1);
    if (!customer) throw new WalletError("Customer not found", "NOT_FOUND");
    await tx.insert(walletAccounts).values({ customerId: input.customerId }).onDuplicateKeyUpdate({ set: { customerId: input.customerId } });
    const changed =
      input.kind === "credit"
        ? await tx
            .update(walletAccounts)
            .set({ balanceCents: sql`${walletAccounts.balanceCents} + ${cents}` })
            .where(and(eq(walletAccounts.customerId, input.customerId), sql`${walletAccounts.balanceCents} + ${cents} <= ${MAX_BALANCE_CENTS}`))
        : await tx
            .update(walletAccounts)
            .set({ balanceCents: sql`${walletAccounts.balanceCents} - ${cents}` })
            .where(and(eq(walletAccounts.customerId, input.customerId), sql`${walletAccounts.balanceCents} >= ${cents}`));
    if (affected(changed) !== 1) {
      throw new WalletError(input.kind === "credit" ? "That would pass the maximum wallet balance." : "The customer does not have enough balance.", "CONFLICT");
    }
    const [account] = await tx.select({ balanceCents: walletAccounts.balanceCents }).from(walletAccounts).where(eq(walletAccounts.customerId, input.customerId)).limit(1);
    await tx.insert(walletTransactions).values({
      customerId: input.customerId,
      kind: input.kind,
      amountCents: cents,
      reference: input.reason.trim().slice(0, 120),
      balanceAfterCents: account?.balanceCents ?? 0,
      actor: input.actorEmail.toLowerCase(),
    });
    return { balanceCents: account?.balanceCents ?? 0 };
  });
}

export async function listTopupsAdmin(status: "pending" | "approved" | "rejected" | "cancelled" | "all", limit = 50) {
  const db = await requireDb();
  const rows = await db
    .select({ t: walletTopups, email: customerAccounts.email, name: customerAccounts.name })
    .from(walletTopups)
    .leftJoin(customerAccounts, eq(walletTopups.customerId, customerAccounts.id))
    .where(status === "all" ? undefined : eq(walletTopups.status, status))
    .orderBy(desc(walletTopups.id))
    .limit(Math.min(Math.max(limit, 1), 200));
  return rows.map(({ t, email, name }) => ({
    id: t.id,
    customerId: t.customerId,
    customerEmail: email || "(deleted account)",
    customerName: name || "",
    method: t.method,
    amountCents: t.amountCents,
    reference: t.reference,
    note: t.note,
    hasReceipt: Boolean(t.receiptKey),
    status: t.status,
    reviewedBy: t.reviewedBy || "",
    reviewNote: t.reviewNote || "",
    createdAt: t.createdAt.toISOString(),
  }));
}

export async function getTopupReceiptKey(topupId: number): Promise<string | null> {
  const db = await requireDb();
  const [row] = await db.select({ receiptKey: walletTopups.receiptKey }).from(walletTopups).where(eq(walletTopups.id, topupId)).limit(1);
  return row?.receiptKey ?? null;
}

export async function listTransactionsAdmin(limit = 40) {
  const db = await requireDb();
  const rows = await db
    .select({ t: walletTransactions, email: customerAccounts.email })
    .from(walletTransactions)
    .leftJoin(customerAccounts, eq(walletTransactions.customerId, customerAccounts.id))
    .orderBy(desc(walletTransactions.id))
    .limit(Math.min(Math.max(limit, 1), 200));
  return rows.map(({ t, email }) => ({
    id: t.id,
    customerEmail: email || "(deleted account)",
    kind: t.kind,
    amountCents: t.amountCents,
    balanceAfterCents: t.balanceAfterCents,
    reference: t.reference,
    actor: t.actor,
    createdAt: t.createdAt.toISOString(),
  }));
}

export async function walletTotals() {
  const db = await requireDb();
  const [sum] = await db.select({ total: sql<number>`coalesce(sum(${walletAccounts.balanceCents}),0)` }).from(walletAccounts);
  const [pending] = await db.select({ n: count() }).from(walletTopups).where(eq(walletTopups.status, "pending"));
  return { totalBalanceCents: Number(sum?.total ?? 0), pendingCount: pending?.n ?? 0 };
}

export async function getCustomerEmail(customerId: number): Promise<string | null> {
  const db = await requireDb();
  const [row] = await db.select({ email: customerAccounts.email }).from(customerAccounts).where(eq(customerAccounts.id, customerId)).limit(1);
  return row?.email ?? null;
}
