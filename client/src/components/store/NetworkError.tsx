import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";

/** Error page shown when the store cannot be reached. Retries by itself without reloading the page. */
export function NetworkError({ error, retrying, onRetry }: { error: unknown; retrying: boolean; onRetry: () => void }) {
  const [seconds, setSeconds] = useState(8);
  const status = (error as { data?: { httpStatus?: number } } | null)?.data?.httpStatus;
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const code = offline ? "NET_OFFLINE" : status ? `HTTP_${status}` : "NET_ERROR";

  useEffect(() => {
    if (retrying) return;
    if (seconds <= 0) {
      onRetry();
      setSeconds(8);
      return;
    }
    const t = window.setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [seconds, retrying, onRetry]);

  return (
    <div className="cyber-grid grid min-h-screen place-items-center bg-ink px-4">
      <div className="w-full max-w-md rounded-xl border border-brand/40 bg-surface p-8 text-center shadow-[0_0_60px_rgba(255,26,26,0.18)]">
        <WifiOff className="mx-auto h-10 w-10 text-brand" aria-hidden="true" />
        <div className="mt-4 font-display text-6xl font-bold tracking-tight text-brand">{status ?? "404"}</div>
        <div className="kicker mt-2">{code}</div>
        <h1 className="mt-3 font-display text-xl font-bold text-white">Connection problem</h1>
        <p className="mt-2 text-sm text-fg-muted">
          {offline ? "You appear to be offline." : "We couldn't reach the store right now."} Your page stays open — we'll retry automatically.
        </p>
        <p className="mt-3 font-mono text-xs text-brand-soft" aria-live="polite">{retrying ? "Retrying…" : `Retrying in ${seconds}s`}</p>
        <button
          type="button"
          onClick={() => { setSeconds(8); onRetry(); }}
          className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-md bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-soft"
        >
          <RefreshCw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} /> Try now
        </button>
      </div>
    </div>
  );
}
