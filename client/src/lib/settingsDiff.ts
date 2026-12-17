import type { StoreSettings } from "@shared/store";

/** Keys whose value differs between the server copy and the admin's draft. */
export function diffSettings(base: StoreSettings, draft: StoreSettings): Partial<StoreSettings> {
  const changed: Record<string, unknown> = {};
  for (const key of Object.keys(draft) as (keyof StoreSettings)[]) {
    if (JSON.stringify(draft[key]) !== JSON.stringify(base[key])) changed[key] = draft[key];
  }
  return changed as Partial<StoreSettings>;
}
