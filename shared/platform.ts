/**
 * One source of truth for the platform badge shown on every panel (cards, dialog, product page, admin).
 * Derived from the panel's own compatibility text, so an iOS panel never shows an Android icon.
 */
export type Platform = "ios" | "android" | "both" | "external";

export function platformOf(product: { compatibility?: string; tag?: string }): Platform {
  const text = `${product.compatibility || ""} ${product.tag || ""}`.toLowerCase();
  const ios = /\bios\b|iphone|ipad|\bipa\b/.test(text);
  const android = /android/.test(text);
  if (ios && android) return "both";
  if (ios) return "ios";
  if (android) return "android";
  return "external";
}

export const PLATFORM_LABEL: Record<Platform, string> = {
  ios: "iOS",
  android: "Android",
  both: "iOS • Android",
  external: "External",
};
