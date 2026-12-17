/**
 * Date-only scheduling for the storefront. All "today" checks use Sri Lanka time (Asia/Colombo),
 * never the visitor's or server's local timezone, so a New Year window opens and closes on the same
 * Colombo calendar day for everyone.
 */
import type { ActiveSeason, SeasonMode, StoreSettings } from "./store";
import { resolveSeason } from "./store";

export const STORE_TIME_ZONE = "Asia/Colombo";

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function isYmd(value: string | undefined | null): value is string {
  if (!value || !YMD.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Today's calendar date in Sri Lanka, as YYYY-MM-DD. */
export function colomboDate(now: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: STORE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

/** Whole days from one YYYY-MM-DD to another (to − from). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Season forced by the admin's date schedule, if today falls inside it. Otherwise the manual/auto mode. */
export function resolveActiveSeason(settings: Pick<StoreSettings, "seasonMode" | "seasonSchedule">, now: number = Date.now()): ActiveSeason | null {
  const schedule = settings.seasonSchedule;
  if (schedule?.enabled && isYmd(schedule.startDate)) {
    const today = colomboDate(now);
    const afterStart = today >= schedule.startDate;
    // An empty end date means "from the start date until the admin turns the schedule off".
    const beforeEnd = !isYmd(schedule.endDate) || today <= schedule.endDate;
    if (afterStart && beforeEnd) return schedule.season;
  }
  return resolveSeason(settings.seasonMode as SeasonMode, new Date(now));
}

export type NewYearState = {
  state: "off" | "pre" | "live" | "ended";
  /** Days until the New Year start date while in the "pre" countdown. */
  daysLeft: number;
  /** True only while the New Year theme should show. */
  active: boolean;
};

export function newYearStatus(settings: Pick<StoreSettings, "newYearModeEnabled" | "newYearStartDate" | "newYearEndDate" | "newYearPreDays">, now: number = Date.now()): NewYearState {
  const off: NewYearState = { state: "off", daysLeft: 0, active: false };
  if (!settings.newYearModeEnabled || !isYmd(settings.newYearStartDate) || !isYmd(settings.newYearEndDate)) return off;
  const today = colomboDate(now);
  if (today < settings.newYearStartDate) {
    const daysLeft = daysBetween(today, settings.newYearStartDate);
    if (daysLeft <= Math.max(0, settings.newYearPreDays || 0)) return { state: "pre", daysLeft, active: false };
    return off;
  }
  if (today <= settings.newYearEndDate) return { state: "live", daysLeft: 0, active: true };
  return { state: "ended", daysLeft: 0, active: false };
}
