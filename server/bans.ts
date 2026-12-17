import { isIP } from "node:net";
import { desc, eq } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { getDb } from "./db";
import { accessBans } from "../drizzle/schema";

export type BanKind = "ip" | "email";

/** Canonical form so dot / +tag tricks on Gmail cannot dodge an e-mail ban. */
export function normalizeEmail(raw: string): string {
  const value = raw.trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at < 1) return value;
  let local = value.slice(0, at);
  let domain = value.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.split("+")[0]!.replace(/\./g, "");
  return `${local}@${domain}`;
}

export function normalizeIp(raw: string): string | null {
  let value = raw.trim();
  if (value.startsWith("::ffff:")) value = value.slice(7); // IPv4-mapped IPv6
  return isIP(value) ? value.toLowerCase() : null;
}

export type BanEntry = { kind: BanKind; value: string; expiresAt: number | null };
let cache: { at: number; entries: BanEntry[] } | null = null;
const TTL_MS = 20_000;

export function invalidateBanCache() {
  cache = null;
}

async function load(): Promise<BanEntry[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.entries;
  const db = await getDb();
  if (!db) return cache?.entries ?? []; // fail open: a DB outage must not lock every visitor out
  try {
    const rows = await db.select().from(accessBans);
    const entries = rows.map(r => ({ kind: r.kind as BanKind, value: r.value, expiresAt: r.expiresAt ? r.expiresAt.getTime() : null }));
    cache = { at: Date.now(), entries };
    return entries;
  } catch {
    return cache?.entries ?? [];
  }
}

export function findActiveBan(entries: BanEntry[], kind: BanKind, value: string, now = Date.now()): BanEntry | null {
  const target = kind === "email" ? normalizeEmail(value) : normalizeIp(value) ?? value;
  return entries.find(e => e.kind === kind && e.value === target && (e.expiresAt === null || e.expiresAt > now)) ?? null;
}

export function matchBan(entries: BanEntry[], kind: BanKind, value: string, now = Date.now()): boolean {
  return findActiveBan(entries, kind, value, now) !== null;
}

export async function getActiveBan(kind: BanKind, value: string) {
  return value ? findActiveBan(await load(), kind, value) : null;
}

export async function isBanned(kind: BanKind, value: string): Promise<boolean> {
  return (await getActiveBan(kind, value)) !== null;
}

/** Blocks banned IPs on every route except the health probes (so monitoring and recovery keep working). */
export function ipBanMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.path === "/api/health" || req.path === "/api/ready") return next();
  const ip = req.ip || req.socket.remoteAddress || "";
  isBanned("ip", ip)
    .then(banned => {
      if (!banned) return next();
      res.status(403).type("html").send(
        `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Access blocked</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#080303;color:#f5f3ef;font-family:system-ui,sans-serif;text-align:center"><div style="padding:24px"><div style="font-size:64px;font-weight:800;color:#ff1a1a">403</div><p>Access from your network has been blocked.</p></div></body>`
      );
    })
    .catch(() => next());
}

export async function listBans() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(accessBans).orderBy(desc(accessBans.id)).limit(500);
  return rows.map(r => ({
    id: r.id,
    kind: r.kind as BanKind,
    value: r.value,
    reason: r.reason,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
  }));
}

export async function addBan(input: { kind: BanKind; value: string; reason?: string; createdBy: string; hours?: number | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const value = input.kind === "email" ? normalizeEmail(input.value) : normalizeIp(input.value);
  if (!value || (input.kind === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))) throw new Error(input.kind === "ip" ? "Not a valid IP address" : "Not a valid e-mail address");
  const expiresAt = input.hours ? new Date(Date.now() + input.hours * 3_600_000) : null;
  await db.delete(accessBans).where(eq(accessBans.value, value)); // replace an older entry for the same target
  await db.insert(accessBans).values({ kind: input.kind, value, reason: input.reason?.slice(0, 240) || null, createdBy: input.createdBy, expiresAt });
  invalidateBanCache();
  return value;
}

export async function removeBan(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(accessBans).where(eq(accessBans.id, id));
  invalidateBanCache();
}
