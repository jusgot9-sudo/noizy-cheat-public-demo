import { describe, expect, it } from "vitest";
import { discountPercent, resolveSeason } from "@shared/store";
import { DEFAULT_SETTINGS } from "../../../server/store";

describe("season + discount helpers", () => {
  it("auto follows the month", () => {
    expect(resolveSeason("auto", new Date(2026, 11, 14))).toBe("winter");
    expect(resolveSeason("auto", new Date(2026, 6, 10))).toBe("rain");
    expect(resolveSeason("auto", new Date(2026, 9, 10))).toBe("autumn");
    expect(resolveSeason("auto", new Date(2026, 1, 10))).toBe("summer");
    expect(resolveSeason("auto", new Date(2026, 3, 10))).toBe("spring");
  });
  it("manual choice wins and off disables", () => {
    expect(resolveSeason("summer", new Date(2026, 11, 14))).toBe("summer");
    expect(resolveSeason("off")).toBeNull();
  });
  it("defaults keep the season layer on and auto", () => {
    expect(DEFAULT_SETTINGS.seasonMode).toBe("auto");
  });
  it("discountPercent never changes prices, only derives a badge", () => {
    expect(discountPercent({ price: 200, compareAtPrice: 250 })).toBe(20);
    expect(discountPercent({ price: 200 })).toBe(0);
    expect(discountPercent({ price: 200, compareAtPrice: 200 })).toBe(0);
  });
});
