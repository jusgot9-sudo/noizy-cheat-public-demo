import { isIP } from "node:net";
import { and, desc, eq, gte, like, lt, sql } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { getDb } from "./db";
import { siteVisits } from "../drizzle/schema";
import { normalizeIp } from "./bans";
import { consumeRequestLimit } from "./customerSecurity";

const RETENTION_DAYS = 90;
const DEDUPE_MS = 5 * 60_000; // the same IP opening the same page again within 5 minutes is one visit
const BOT_PATTERN = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|curl\/|wget|python-requests|httpclient|monitor|uptime/i;

export const isBotUserAgent = (userAgent: string | undefined | null) => !userAgent || BOT_PATTERN.test(userAgent);

/** Only real page loads are logged: GET requests that ask for HTML. API calls, assets and files are skipped. */
export function shouldLogVisit(req: { method: string; path: string; headers: Record<string, unknown> }) {
  if (req.method !== "GET") return false;
  const path = req.path;
  if (path.startsWith("/api/") || path.startsWith("/assets/") || path.startsWith("/@") || path.startsWith("/src/") || path.startsWith("/node_modules/")) return false;
  if (/\.[a-z0-9]{1,8}$/i.test(path)) return false;
  return String(req.headers.accept ?? "").includes("text/html");
}

const recentVisits = new Map<string, number>();
/** Returns true when this IP+path was already logged inside the dedupe window (and should be skipped). */
export function isDuplicateVisit(ip: string, path: string, now = Date.now()) {
  const key = `${ip}|${path}`;
  const last = recentVisits.get(key) ?? 0;
  if (now - last < DEDUPE_MS) return true;
  recentVisits.set(key, now);
  if (recentVisits.size > 20_000) for (const [k, t] of recentVisits) if (now - t > DEDUPE_MS) recentVisits.delete(k);
  return false;
}

/** The IP the server believes the visitor has. Behind Cloudflare this is only the REAL visitor IP when TRUST_PROXY_HOPS is set correctly. */
export function clientIpOf(req: Pick<Request, "ip" | "socket">): string | null {
  return normalizeIp(req.ip || req.socket?.remoteAddress || "");
}

let proxyHeadersWithoutTrust = false;
/** True once a request arrived with proxy headers while TRUST_PROXY_HOPS is 0, i.e. logged IPs are probably the proxy's, not the visitor's. */
export const proxyHeadersSeenWithoutTrust = () => proxyHeadersWithoutTrust;

export function visitLogMiddleware(req: Request, _res: Response, next: NextFunction) {
  next(); // never slow the page down: everything below is fire-and-forget
  try {
    if (!proxyHeadersWithoutTrust && Number(process.env.TRUST_PROXY_HOPS || "0") === 0 && (req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"])) {
      proxyHeadersWithoutTrust = true;
      console.warn("[Visits] Requests arrive through a proxy but TRUST_PROXY_HOPS=0, so logged IPs are the proxy's. Set TRUST_PROXY_HOPS (Cloudflare directly in front: 1).");
    }
    if (!shouldLogVisit(req)) return;
    const ip = clientIpOf(req);
    if (!ip || isDuplicateVisit(ip, req.path)) return;
    const userAgent = String(req.headers["user-agent"] ?? "").slice(0, 300) || null;
    const referrer = String(req.headers.referer ?? "").slice(0, 300) || null;
    const country = String(req.headers["cf-ipcountry"] ?? "").slice(0, 8).toUpperCase() || null;
    void getDb()
      .then(db => db?.insert(siteVisits).values({ ip, path: req.path.slice(0, 300), userAgent, referrer, country, isBot: isBotUserAgent(userAgent) }))
      .catch(error => console.error("[Visits] Could not store visit:", error instanceof Error ? error.message : error));
  } catch { /* logging must never break a page load */ }
}

export async function pruneOldVisits() {
  const db = await getDb();
  if (!db) return;
  await db.delete(siteVisits).where(lt(siteVisits.visitedAt, new Date(Date.now() - RETENTION_DAYS * 86_400_000)));
}
export function startVisitPruning() {
  void pruneOldVisits().catch(() => undefined);
  setInterval(() => void pruneOldVisits().catch(() => undefined), 6 * 3_600_000).unref();
}

/** Public endpoint used by the loading screen: tells the visitor which IP the server sees. */
export function visitorCheckHandler(req: Request, res: Response) {
  res.set("Cache-Control", "no-store");
  const ip = clientIpOf(req);
  const limited = consumeRequestLimit(`visitor-check:${ip ?? "unknown"}`, 60, 60_000);
  if (!limited.allowed) return res.status(429).json({ verified: false, ip: null, checkedAt: new Date().toISOString() });
  res.json({ verified: Boolean(ip), ip, ipVersion: ip ? (isIP(ip) === 6 ? 6 : 4) : null, checkedAt: new Date().toISOString() });
}

const asDate = (value: unknown) => { const d = new Date(value as string); return Number.isNaN(d.getTime()) ? null : d; };

export async function getVisitorOverview(input: { hours: number; search?: string; includeBots: boolean; limit: number }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const since = new Date(Date.now() - input.hours * 3_600_000);
  const term = (input.search ?? "").trim().replace(/[%_\\]/g, "");
  const botFilter = input.includeBots ? undefined : eq(siteVisits.isBot, false);
  const where = and(gte(siteVisits.visitedAt, since), botFilter, term ? like(siteVisits.ip, `${term}%`) : undefined);

  const [totals] = await db
    .select({ visits: sql<number>`COUNT(*)`, uniqueIps: sql<number>`COUNT(DISTINCT ${siteVisits.ip})` })
    .from(siteVisits)
    .where(where);
  const byIp = await db
    .select({
      ip: siteVisits.ip,
      visits: sql<number>`COUNT(*)`,
      firstSeen: sql<string>`MIN(${siteVisits.visitedAt})`,
      lastSeen: sql<string>`MAX(${siteVisits.visitedAt})`,
      country: sql<string | null>`MAX(${siteVisits.country})`,
    })
    .from(siteVisits)
    .where(where)
    .groupBy(siteVisits.ip)
    .orderBy(sql`MAX(${siteVisits.visitedAt}) DESC`)
    .limit(Math.min(Math.max(input.limit, 1), 500));
  const recent = await db.select().from(siteVisits).where(where).orderBy(desc(siteVisits.id)).limit(Math.min(Math.max(input.limit, 1), 500));
  return {
    generatedAt: new Date().toISOString(),
    retentionDays: RETENTION_DAYS,
    totals: { visits: Number(totals?.visits ?? 0), uniqueIps: Number(totals?.uniqueIps ?? 0) },
    byIp: byIp.map(r => ({ ip: r.ip, visits: Number(r.visits), firstSeen: asDate(r.firstSeen)?.toISOString() ?? null, lastSeen: asDate(r.lastSeen)?.toISOString() ?? null, country: r.country })),
    recent: recent.map(r => ({ id: r.id, ip: r.ip, path: r.path, userAgent: r.userAgent, referrer: r.referrer, country: r.country, isBot: Boolean(r.isBot), visitedAt: r.visitedAt.toISOString() })),
  };
}
