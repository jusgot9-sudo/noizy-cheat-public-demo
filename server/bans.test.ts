import { describe, expect, it } from "vitest";
import { findActiveBan, matchBan, normalizeEmail, normalizeIp } from "./bans";

describe("ban matching", () => {
  it("treats Gmail dot and +tag variants as the same mailbox", () => {
    expect(normalizeEmail("John.Doe+shop@Gmail.com")).toBe("johndoe@gmail.com");
    expect(normalizeEmail("johndoe@googlemail.com")).toBe("johndoe@gmail.com");
    expect(normalizeEmail("a.b+c@example.com")).toBe("a.b+c@example.com"); // non-gmail untouched
  });
  it("normalizes IPv4-mapped IPv6 and rejects garbage", () => {
    expect(normalizeIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("not-an-ip")).toBeNull();
    expect(normalizeIp("2001:DB8::1")).toBe("2001:db8::1");
  });
  it("matches active bans, ignores expired ones and other kinds", () => {
    const now = Date.now();
    const entries = [
      { kind: "email" as const, value: "johndoe@gmail.com", expiresAt: null },
      { kind: "ip" as const, value: "203.0.113.7", expiresAt: now - 1000 },
      { kind: "ip" as const, value: "198.51.100.2", expiresAt: now + 60_000 },
    ];
    expect(matchBan(entries, "email", "John.Doe+x@gmail.com", now)).toBe(true);
    expect(matchBan(entries, "ip", "203.0.113.7", now)).toBe(false); // expired
    expect(matchBan(entries, "ip", "::ffff:198.51.100.2", now)).toBe(true);
    expect(matchBan(entries, "ip", "johndoe@gmail.com", now)).toBe(false);
  });
  it("returns the active expiry and treats an expired ban as absent", () => {
    const now = 1_000_000;
    const expiry = now + 3_600_000;
    const entries = [
      { kind: "email" as const, value: "user@example.com", expiresAt: expiry },
      { kind: "email" as const, value: "old@example.com", expiresAt: now },
    ];
    expect(findActiveBan(entries, "email", "USER@example.com", now)?.expiresAt).toBe(expiry);
    expect(findActiveBan(entries, "email", "old@example.com", now)).toBeNull();
    expect(findActiveBan(entries, "email", "missing@example.com", now)).toBeNull();
  });
});
