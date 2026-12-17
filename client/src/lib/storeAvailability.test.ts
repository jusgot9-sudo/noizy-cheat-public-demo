import { describe, expect, it } from "vitest";
import { isNewYearModeActive, productAvailability } from "../../../shared/store";

describe("productAvailability", () => {
  it("keeps explicit maintenance and offline states", () => {
    expect(productAvailability({ availability: "maintenance", inStock: true })).toBe("maintenance");
    expect(productAvailability({ availability: "offline", inStock: true })).toBe("offline");
  });

  it("falls back to legacy stock values when availability is absent", () => {
    expect(productAvailability({ inStock: true })).toBe("online");
    expect(productAvailability({ inStock: false })).toBe("offline");
  });
});

describe("isNewYearModeActive", () => {
  const startsAt = "2026-12-13T18:00:00.000Z";
  const endsAt = "2027-01-01T18:00:00.000Z";

  it("activates inclusively at the configured start and exclusively at the end", () => {
    const settings = { newYearModeEnabled: true, newYearStartsAt: startsAt, newYearEndsAt: endsAt };
    expect(isNewYearModeActive(settings, Date.parse(startsAt))).toBe(true);
    expect(isNewYearModeActive(settings, Date.parse(endsAt) - 1)).toBe(true);
    expect(isNewYearModeActive(settings, Date.parse(endsAt))).toBe(false);
  });

  it("remains disabled when the admin toggle is off", () => {
    expect(isNewYearModeActive({ newYearModeEnabled: false, newYearStartsAt: startsAt, newYearEndsAt: endsAt }, Date.parse(startsAt))).toBe(false);
  });
});
