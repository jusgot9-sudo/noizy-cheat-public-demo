import { describe, expect, it } from "vitest";
import { diffSettings } from "./settingsDiff";
import { isStorePaused, storeIsPaused } from "@shared/store";
import { DEFAULT_SETTINGS } from "../../../server/store";

describe("maintenance", () => {
  it("is OFF by default", () => {
    expect(isStorePaused(DEFAULT_SETTINGS)).toBe(false);
  });
  it("is ON with no timer until switched off", () => {
    expect(isStorePaused({ maintenance: true, maintenanceUntil: "" })).toBe(true);
  });
  it("reopens automatically once the timer has passed", () => {
    const until = new Date(Date.now() + 60_000).toISOString();
    expect(isStorePaused({ maintenance: true, maintenanceUntil: until })).toBe(true);
    expect(isStorePaused({ maintenance: true, maintenanceUntil: until }, Date.now() + 61_000)).toBe(false);
  });
  it("trusts the server verdict over local calculation", () => {
    expect(storeIsPaused({ paused: false, settings: { ...DEFAULT_SETTINGS, maintenance: true } })).toBe(false);
  });
});

describe("diffSettings", () => {
  it("sends only changed keys so a stale copy cannot overwrite other switches", () => {
    const changed = diffSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, showSnow: false });
    expect(changed).toEqual({ showSnow: false });
  });
});
