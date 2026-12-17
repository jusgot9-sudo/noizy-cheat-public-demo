/** Browser storage is optional. Private browsing, hardened browsers and embedded webviews may disable it. */
export function readBrowserStorage(key: string, area: "local" | "session" = "session"): string | null {
  if (typeof window === "undefined") return null;
  try {
    return (area === "local" ? window.localStorage : window.sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

export function writeBrowserStorage(key: string, value: string, area: "local" | "session" = "session"): boolean {
  if (typeof window === "undefined") return false;
  try {
    (area === "local" ? window.localStorage : window.sessionStorage).setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeBrowserStorage(key: string, area: "local" | "session" = "session"): void {
  if (typeof window === "undefined") return;
  try {
    (area === "local" ? window.localStorage : window.sessionStorage).removeItem(key);
  } catch {
    // Preferences and navigation hints must never break the app.
  }
}
