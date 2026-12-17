import { describe, expect, it } from "vitest";
import { feedTokenMatches, formatBanFeedJson, formatBanFeedText } from "./banFeedFormat";

const now = 1_800_000_000_000;
describe("ban feed", () => {
  it("lists permanent and unexpired bans, skips expired ones", () => {
    const text = formatBanFeedText([{ ip: "1.2.3.4", expiresAt: null }, { ip: "5.6.7.8", expiresAt: now + 1000 }, { ip: "9.9.9.9", expiresAt: now - 1 }], now);
    expect(text).toBe(`# noizy-ban-feed v1 ${now}\n1.2.3.4\t0\n5.6.7.8\t${now + 1000}\n`);
    expect(formatBanFeedJson([{ ip: "9.9.9.9", expiresAt: now - 1 }], now).bans).toEqual([]);
  });
  it("accepts only the exact bearer token of at least 32 characters", () => {
    const token = "a".repeat(40);
    expect(feedTokenMatches(`Bearer ${token}`, token)).toBe(true);
    expect(feedTokenMatches(`Bearer ${token}x`, token)).toBe(false);
    expect(feedTokenMatches(token, token)).toBe(false);
    expect(feedTokenMatches(undefined, token)).toBe(false);
    expect(feedTokenMatches("Bearer short", "short")).toBe(false);
    expect(feedTokenMatches("Bearer anything", undefined)).toBe(false);
  });
});
