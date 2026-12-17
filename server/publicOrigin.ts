const DEFAULT_PUBLIC_ORIGIN = "https://noizyweb-i29gfc67.manus.space";

export function getPublicOrigin(): string {
  const configured = (process.env.PUBLIC_ORIGIN || DEFAULT_PUBLIC_ORIGIN).trim();
  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new Error("PUBLIC_ORIGIN must be a valid absolute URL");
  }
  const localHttp = parsed.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if ((parsed.protocol !== "https:" && !localHttp) || parsed.username || parsed.password ||
      parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("PUBLIC_ORIGIN must be an HTTPS origin without a path, query or fragment");
  }
  return parsed.origin;
}
