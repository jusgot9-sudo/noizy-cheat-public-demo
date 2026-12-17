import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, ShieldCheck } from "lucide-react";

type Phase = "checking" | "verified" | "failed" | "done";
const SEEN_KEY = "noizy-ip-verified";
const MIN_SHOW_MS = 1600;
const VERIFY_SCREEN_MS = 6000;

function seenThisSession() {
  try { return window.sessionStorage.getItem(SEEN_KEY) === "1"; } catch { return false; }
}
function markSeen() {
  try { window.sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* private mode: show again next load */ }
}

/**
 * First-load screen. It asks OUR server which IP it sees for this connection (/api/visitor-check) and shows that
 * address. Nothing here is faked: the IP comes from the server response, never from the browser.
 * If the check fails the site still opens (fail open) so a hiccup never locks visitors out.
 */
export default function IpVerifyScreen() {
  const [phase, setPhase] = useState<Phase>(() => (seenThisSession() || window.location.pathname.startsWith("/admin2010") ? "done" : "checking"));
  const [ip, setIp] = useState("");
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (phase !== "checking") return;
    let cancelled = false;
    let finished = false;
    const startedAt = Date.now();
    const stepTimer = window.setInterval(() => setStep(n => Math.min(n + 1, 2)), 450);
    const controller = new AbortController();
    const abort = window.setTimeout(() => controller.abort(), 8000);
    const finishTimer = window.setTimeout(() => {
      finished = true;
      markSeen();
      setPhase("done");
      window.clearTimeout(abort);
    }, VERIFY_SCREEN_MS);
    (async () => {
      let next: Phase = "failed", seenIp = "";
      try {
        const response = await fetch("/api/visitor-check", { cache: "no-store", credentials: "same-origin", signal: controller.signal });
        const data = (await response.json()) as { verified?: boolean; ip?: string | null };
        if (response.ok && data.verified && data.ip) { seenIp = data.ip; next = "verified"; }
      } catch { /* handled as failed */ }
      const wait = Math.max(0, MIN_SHOW_MS - (Date.now() - startedAt));
      window.setTimeout(() => {
        if (cancelled || finished) return;
        setIp(seenIp);
        setPhase(next);
      }, wait);
    })();
    return () => { cancelled = true; window.clearInterval(stepTimer); window.clearTimeout(abort); window.clearTimeout(finishTimer); controller.abort(); };
  // Run once: changing to "verified" must not cancel the timer that closes this screen.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "done") return null;
  const steps = ["Connecting securely", "Reading your IP address", "Verifying connection"];
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[9999] grid place-items-center bg-ink px-6">
      <div className="w-full max-w-sm text-center">
        <div className="font-display text-2xl font-extrabold tracking-[0.3em] text-white">NOIZY <span className="text-brand">CHEAT</span></div>
        <div className="mx-auto mt-8 grid h-16 w-16 place-items-center rounded-full border border-line bg-surface">
          {phase === "checking" ? <Loader2 className="h-7 w-7 animate-spin text-brand" /> : phase === "verified" ? <ShieldCheck className="h-7 w-7 text-ok" /> : <AlertTriangle className="h-7 w-7 text-brand-soft" />}
        </div>
        {phase === "checking" && (
          <>
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">{steps[step]}…</p>
            <div className="mx-auto mt-4 h-1 w-48 overflow-hidden rounded-full bg-line"><div className="h-full w-1/3 animate-pulse rounded-full bg-brand" /></div>
          </>
        )}
        {phase === "verified" && (
          <>
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-ok">IP verified</p>
            <p className="mt-2 break-all font-mono text-xl font-bold text-white">{ip}</p>
            <p className="mt-2 text-xs text-fg-muted">This is the address our server sees for your connection.</p>
          </>
        )}
        {phase === "failed" && (
          <>
            <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-brand-soft">Could not verify IP</p>
            <p className="mt-2 text-xs text-fg-muted">Continuing to the store…</p>
          </>
        )}
      </div>
    </div>
  );
}
