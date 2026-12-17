import { emailConfigProblems } from "./customerSecurity";

type LayerState = "active" | "limited" | "not_configured";

/** Safe, read-only summary. Never returns secret values, only configured/not-configured flags. */
export function buildSecurityOverview(env: NodeJS.ProcessEnv = process.env, runtime: { proxyHeadersSeenWithoutTrust?: boolean } = {}) {
  const proxyHops = Number(env.TRUST_PROXY_HOPS || "0");
  const emailProblems = emailConfigProblems(env);
  return {
    checkedAt: new Date().toISOString(),
    protectionLayers: [
      { id: "headers", label: "HTTP response headers", state: "active" as LayerState, detail: "MIME sniffing, referrer and permissions policies; HSTS is enabled in production." },
      { id: "server-banner", label: "Server fingerprint reduction", state: "active" as LayerState, detail: "Express X-Powered-By header is disabled." },
      { id: "ip-bans", label: "IP ban enforcement", state: "active" as LayerState, detail: "Database-backed bans are checked by the server middleware." },
      { id: "customer-csrf", label: "Customer session and CSRF checks", state: "active" as LayerState, detail: "Mutations validate the customer session and CSRF token." },
      { id: "passwords", label: "Customer password hashing", state: "active" as LayerState, detail: "Passwords use salted scrypt hashing and timing-safe verification." },
      { id: "upload-validation", label: "Upload validation", state: "active" as LayerState, detail: "Allowed file types, sizes and content signatures are checked server-side." },
      { id: "rate-limits", label: "Abuse rate limits", state: "limited" as LayerState, detail: "Limits are process-local; they are not shared between multiple server instances." },
      { id: "ban-feed", label: "Shared IP ban feed (Node, Next.js, PHP, C#, C++ kits)", state: (env.SECURITY_FEED_TOKEN?.trim().length ?? 0) >= 32 ? "active" as LayerState : "not_configured" as LayerState, detail: (env.SECURITY_FEED_TOKEN?.trim().length ?? 0) >= 32 ? "Token-protected feed is on; connected kits are listed below." : "Set SECURITY_FEED_TOKEN (32+ random characters) to let other servers enforce the same IP bans." },
      { id: "visit-log", label: "Visitor IP log", state: "active" as LayerState, detail: "Every page load is stored with IP, time, page, country and device for 90 days (repeat loads within 5 minutes are merged)." },
      runtime.proxyHeadersSeenWithoutTrust
        ? { id: "client-ip", label: "Real visitor IP detection", state: "limited" as LayerState, detail: "Requests come through a proxy but TRUST_PROXY_HOPS is 0, so logged and banned IPs are the proxy's. Set TRUST_PROXY_HOPS (1 when Cloudflare is directly in front)." }
        : { id: "client-ip", label: "Real visitor IP detection", state: (proxyHops > 0 ? "active" : "limited") as LayerState, detail: proxyHops > 0 ? `Trusting ${proxyHops} proxy hop(s) when reading the visitor IP.` : "TRUST_PROXY_HOPS is 0: the direct connection IP is used. Correct only when no proxy or CDN is in front of the server." },
      { id: "attack-log", label: "Persistent attack-event history", state: "not_configured" as LayerState, detail: "Blocked or suspicious requests are not stored in a dedicated event log." },
    ],
    integrations: [
      { id: "turnstile", label: "Cloudflare Turnstile", configured: Boolean(env.TURNSTILE_SECRET_KEY?.trim()), detail: "Verification fails closed when the server key is missing." },
      { id: "google-admin-oauth", label: "Google admin sign-in", configured: Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()), detail: "The client secret remains server-side." },
      { id: "customer-email", label: "Customer verification email", configured: emailProblems.length === 0, detail: emailProblems.length ? `${emailProblems.length} configuration issue(s) detected; secret values are not shown.` : "Required sender and provider settings appear configured." },
    ],
    monitoring: {
      persistedAttackEvents: false,
      rateLimitScope: "process-local",
      archiveProjectsConnected: 0,
      archiveProjectsFound: 44,
    },
  };
}
