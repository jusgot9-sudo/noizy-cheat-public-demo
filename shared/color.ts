/** Brand colour helpers. Only 6-digit hex is accepted; anything else falls back to the site-wide violet theme. */
export const DEFAULT_BRAND = "#a855f7";

export function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Mix a colour toward white by `amount` (0–1). Used for the softer hover/highlight shade. */
export function lighten(hex: string, amount: number): string {
  const safe = isHexColor(hex) ? hex : DEFAULT_BRAND;
  const channel = (offset: number) => {
    const value = parseInt(safe.slice(offset, offset + 2), 16);
    return Math.round(value + (255 - value) * amount).toString(16).padStart(2, "0");
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
