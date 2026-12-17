import { describe, expect, it } from "vitest";
import { takeEmailCooldown } from "./customerSecurity";

describe("email cooldown", () => {
  it("allows the first email, then blocks for 60 seconds, then allows again", () => {
    const t0 = 1_000_000;
    expect(takeEmailCooldown("t-reset", "A@b.com", 60, t0)).toBe(0);
    expect(takeEmailCooldown("t-reset", "a@b.com", 60, t0 + 10_000)).toBe(50);
    expect(takeEmailCooldown("t-reset", "a@b.com", 60, t0 + 59_000)).toBe(1);
    expect(takeEmailCooldown("t-reset", "a@b.com", 60, t0 + 60_000)).toBe(0);
  });
  it("is separate per address and per kind", () => {
    const t0 = 5_000_000;
    expect(takeEmailCooldown("t-a", "x@y.com", 60, t0)).toBe(0);
    expect(takeEmailCooldown("t-a", "z@y.com", 60, t0)).toBe(0);
    expect(takeEmailCooldown("t-b", "x@y.com", 60, t0)).toBe(0);
  });
});
