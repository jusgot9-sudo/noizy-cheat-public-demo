import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { Request, Response } from "express";
import { getDb } from "./db";
import { accessBans, securityAgents } from "../drizzle/schema";
import { consumeRequestLimit } from "./customerSecurity";
import { clientIpOf } from "./visitLog";
import { feedTokenMatches, formatBanFeedJson, formatBanFeedText, isFeedAgent, type FeedBan } from "./banFeedFormat";

export const feedConfigured = () => (process.env.SECURITY_FEED_TOKEN?.trim().length ?? 0) >= 32;

async function activeIpBans(): Promise<FeedBan[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db
    .select()
    .from(accessBans)
    .where(and(eq(accessBans.kind, "ip"), or(isNull(accessBans.expiresAt), gt(accessBans.expiresAt, new Date()))))
    .orderBy(desc(accessBans.id))
    .limit(10_000);
  return rows.map(r => ({ ip: r.value, expiresAt: r.expiresAt ? r.expiresAt.getTime() : null, reason: r.reason }));
}

async function recordAgent(platform: string, ip: string | null) {
  const db = await getDb();
  if (!db) return;
  await db
    .insert(securityAgents)
    .values({ platform, pulls: 1, lastIp: ip })
    .onDuplicateKeyUpdate({ set: { pulls: sql`${securityAgents.pulls} + 1`, lastIp: ip, lastSeenAt: new Date() } });
}

export async function listAgents() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(securityAgents);
  return rows.map(r => ({ platform: r.platform, pulls: r.pulls, lastIp: r.lastIp, lastSeenAt: r.lastSeenAt.toISOString() }));
}

/** GET /api/security/ban-feed(.txt). Bearer-token protected; kits for Node, Next.js, PHP, C# and C++ pull this list. */
export function banFeedHandler(format: "json" | "text") {
  return async (req: Request, res: Response) => {
    res.set("Cache-Control", "no-store");
    if (!feedConfigured()) return res.status(503).json({ error: "feed_disabled", hint: "Set SECURITY_FEED_TOKEN (32+ random characters) on the server." });
    const ip = clientIpOf(req);
    if (!consumeRequestLimit(`ban-feed:${ip ?? "unknown"}`, 120, 60_000).allowed) return res.status(429).json({ error: "rate_limited" });
    if (!feedTokenMatches(req.headers.authorization, process.env.SECURITY_FEED_TOKEN?.trim())) return res.status(401).json({ error: "unauthorized" });
    try {
      const bans = await activeIpBans();
      const agent = String(req.headers["x-noizy-agent"] ?? "").toLowerCase();
      if (isFeedAgent(agent)) void recordAgent(agent, ip).catch(() => undefined);
      if (format === "text") return res.type("text/plain").send(formatBanFeedText(bans));
      return res.json(formatBanFeedJson(bans));
    } catch (error) {
      console.error("[BanFeed] failed:", error instanceof Error ? error.message : error);
      return res.status(503).json({ error: "unavailable" });
    }
  };
}
