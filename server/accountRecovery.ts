import { randomInt } from "node:crypto";
import { desc, eq, like, or, sql } from "drizzle-orm";
import { getDb } from "./db";
import { adminAuditLog, customerAccounts, customerSessions } from "../drizzle/schema";
import { passwordHash } from "./customerSecurity";
import type { AdminRole } from "../shared/store";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // no look-alike characters

/** Cryptographically random temporary password (16 chars, ~92 bits). Shown to the admin once, never stored in plain text. */
export function generateRecoveryPassword(length = 16): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db;
}

export async function writeAudit(actor: { email: string; role: AdminRole }, action: string, target?: string | null) {
  const db = await requireDb();
  await db.insert(adminAuditLog).values({ actorEmail: actor.email.toLowerCase(), actorRole: actor.role, action, target: target ?? null });
}

export async function listAudit(limit = 50) {
  const db = await requireDb();
  const rows = await db.select().from(adminAuditLog).orderBy(desc(adminAuditLog.id)).limit(Math.min(Math.max(limit, 1), 200));
  return rows.map(r => ({ id: r.id, actorEmail: r.actorEmail, actorRole: r.actorRole, action: r.action, target: r.target, createdAt: r.createdAt.toISOString() }));
}

/** Customer rows for the recovery desk. Password hashes/salts are never selected. */
export async function listCustomers(search: string, limit = 25) {
  const db = await requireDb();
  const term = search.trim().replace(/[%_\\]/g, "");
  const where = term ? or(like(customerAccounts.email, `%${term}%`), like(customerAccounts.name, `%${term}%`)) : undefined;
  const rows = await db
    .select({
      id: customerAccounts.id,
      email: customerAccounts.email,
      name: customerAccounts.name,
      emailVerifiedAt: customerAccounts.emailVerifiedAt,
      hasPassword: sql<number>`(${customerAccounts.passwordHash} IS NOT NULL)`,
      googleLinked: sql<number>`(${customerAccounts.googleSub} IS NOT NULL)`,
      createdAt: customerAccounts.createdAt,
    })
    .from(customerAccounts)
    .where(where)
    .orderBy(desc(customerAccounts.id))
    .limit(Math.min(Math.max(limit, 1), 100));
  return rows.map(r => ({
    id: r.id,
    email: r.email,
    name: r.name,
    verified: Boolean(r.emailVerifiedAt),
    hasPassword: Boolean(r.hasPassword),
    googleLinked: Boolean(r.googleLinked),
    createdAt: r.createdAt.toISOString(),
  }));
}

/**
 * Replace the customer's password with a fresh temporary one and sign out all their sessions.
 * The plaintext is returned exactly once to the calling admin. It cannot be read back later
 * (only a salted scrypt hash is stored), so an old password can never be "viewed".
 */
export async function issueRecoveryPassword(customerId: number) {
  const db = await requireDb();
  const [account] = await db.select().from(customerAccounts).where(eq(customerAccounts.id, customerId)).limit(1);
  if (!account) return null;
  const temporary = generateRecoveryPassword();
  const next = await passwordHash(temporary);
  await db.update(customerAccounts).set({ passwordSalt: next.salt, passwordHash: next.hash }).where(eq(customerAccounts.id, account.id));
  await db.delete(customerSessions).where(eq(customerSessions.customerId, account.id));
  return { email: account.email, temporaryPassword: temporary };
}

export async function signOutCustomerEverywhere(customerId: number) {
  const db = await requireDb();
  await db.delete(customerSessions).where(eq(customerSessions.customerId, customerId));
}
