const WINDOW_MS = 60_000;
const GUEST_PER_MINUTE = 8;
const GOOGLE_CUSTOMER_PER_MINUTE = 30;
const IP_HARD_CAP_PER_MINUTE = 60;

type Limiter = (ip: string, googleCustomerId: number | null, now?: number) => boolean;

export function createAssistantRateLimiter(windowMs = WINDOW_MS): Limiter {
  const buckets = new Map<string, number[]>();

  const take = (key: string, limit: number, now: number) => {
    const active = (buckets.get(key) ?? []).filter(timestamp => timestamp > now - windowMs);
    if (active.length >= limit) {
      buckets.set(key, active);
      return false;
    }
    active.push(now);
    buckets.set(key, active);
    if (buckets.size > 10_000) {
      for (const [bucketKey, values] of buckets) {
        if (!values.some(timestamp => timestamp > now - windowMs)) buckets.delete(bucketKey);
      }
      while (buckets.size > 10_000) buckets.delete(buckets.keys().next().value!);
    }
    return true;
  };

  return (ip, googleCustomerId, now = Date.now()) => {
    if (googleCustomerId === null) return take(`guest:${ip}`, GUEST_PER_MINUTE, now);
    if (!take(`google:${googleCustomerId}`, GOOGLE_CUSTOMER_PER_MINUTE, now)) return false;
    return take(`ip:${ip}`, IP_HARD_CAP_PER_MINUTE, now);
  };
}

export const assistantRateLimits = {
  guestPerMinute: GUEST_PER_MINUTE,
  googleCustomerPerMinute: GOOGLE_CUSTOMER_PER_MINUTE,
  ipHardCapPerMinute: IP_HARD_CAP_PER_MINUTE,
};
