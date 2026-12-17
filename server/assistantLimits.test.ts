import { describe, expect, it } from "vitest";
import { createAssistantRateLimiter } from "./assistantLimits";

describe("assistant rate limits", () => {
  it("allows Google customers to keep asking after 20 messages", () => {
    const allow = createAssistantRateLimiter();
    for (let i = 0; i < 20; i++) expect(allow("192.0.2.4", 42, 1_000 + i)).toBe(true);
    expect(allow("192.0.2.4", 42, 61_001)).toBe(true);
  });

  it("limits a Google customer only by a short burst window", () => {
    const allow = createAssistantRateLimiter();
    for (let i = 0; i < 30; i++) expect(allow("192.0.2.4", 42, 1_000 + i)).toBe(true);
    expect(allow("192.0.2.4", 42, 2_000)).toBe(false);
    expect(allow("192.0.2.4", 42, 61_001)).toBe(true);
  });

  it("keeps the existing guest burst limit", () => {
    const allow = createAssistantRateLimiter();
    for (let i = 0; i < 8; i++) expect(allow("192.0.2.8", null, 5_000 + i)).toBe(true);
    expect(allow("192.0.2.8", null, 6_000)).toBe(false);
  });

  it("keeps a separate hard IP cap for signed-in accounts", () => {
    const allow = createAssistantRateLimiter();
    for (let i = 0; i < 60; i++) expect(allow("192.0.2.9", i + 1, 10_000 + i)).toBe(true);
    expect(allow("192.0.2.9", 999, 11_000)).toBe(false);
  });
});
