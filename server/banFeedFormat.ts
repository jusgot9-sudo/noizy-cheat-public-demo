import { createHash, timingSafeEqual } from "node:crypto";

export const FEED_AGENTS = ["node", "nextjs", "php", "csharp", "cpp"] as const;
export type FeedAgent = (typeof FEED_AGENTS)[number];
export type FeedBan = { ip: string; expiresAt: number | null; reason?: string | null };

export const isFeedAgent = (value: unknown): value is FeedAgent => typeof value === "string" && (FEED_AGENTS as readonly string[]).includes(value);

/**
 * Plain-text feed, trivially parsed by any language:
 *   line 1:  "# noizy-ban-feed v1 <generatedAtEpochMs>"
 *   others:  "<ip>\t<expiresAtEpochMs or 0 for permanent>"
 */
export function formatBanFeedText(bans: FeedBan[], now = Date.now()): string {
  const lines = [`# noizy-ban-feed v1 ${now}`];
  for (const ban of bans) {
    if (ban.expiresAt !== null && ban.expiresAt <= now) continue;
    if (/[\s]/.test(ban.ip)) continue;
    lines.push(`${ban.ip}\t${ban.expiresAt ?? 0}`);
  }
  return lines.join("\n") + "\n";
}

export function formatBanFeedJson(bans: FeedBan[], now = Date.now()) {
  return {
    version: 1,
    generatedAt: new Date(now).toISOString(),
    bans: bans
      .filter(ban => ban.expiresAt === null || ban.expiresAt > now)
      .map(ban => ({ ip: ban.ip, expiresAt: ban.expiresAt ? new Date(ban.expiresAt).toISOString() : null, reason: ban.reason ?? null })),
  };
}

/** Constant-time check of "Authorization: Bearer <token>" against the configured token. Tokens shorter than 32 chars are refused. */
export function feedTokenMatches(header: string | undefined, expected: string | undefined): boolean {
  if (!expected || expected.length < 32 || !header) return false;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) return false;
  const a = createHash("sha256").update(match[1]!).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
