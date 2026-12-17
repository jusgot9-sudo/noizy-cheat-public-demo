import { useEffect, useState, type CSSProperties } from "react";
import { resolveSeason, type StoreSettings } from "@shared/store";
import { safeSrc } from "@/lib/format";
import { AmbientSound } from "./AmbientSound";
import { SeasonCanvas } from "./SeasonCanvas";

const FALLBACK_LOGO = "/assets/noizy-logo.jpg";
function motionDuration(speed: number, base: number) {
  return `${Math.max(4, base / Math.max(0.35, speed))}s`;
}

/** Tiny hand-drawn Santa (inline SVG, no external image) with a real walk cycle. */
export function WalkingSanta({ speed }: { speed: number }) {
  return (
    <div className="season-santa-trek" style={{ animationDuration: motionDuration(speed, 34) }}>
      <div className="season-santa-flip" style={{ animationDuration: motionDuration(speed, 34) }}>
        <svg viewBox="0 0 40 52" className="season-santa-body h-11 w-8 sm:h-14 sm:w-10" role="img" aria-label="Little Santa walking across the page">
          <g className="santa-leg santa-leg-a"><rect x="14" y="36" width="5" height="12" rx="2" fill="#2a1a12" /></g>
          <g className="santa-leg santa-leg-b"><rect x="22" y="36" width="5" height="12" rx="2" fill="#2a1a12" /></g>
          <g className="santa-torso">
            <rect x="9" y="17" width="23" height="22" rx="8" fill="#e11d1d" />
            <rect x="9" y="30" width="23" height="4" fill="#111" />
            <rect x="18" y="29.5" width="5" height="5" rx="1" fill="#f5c542" />
            <rect x="9" y="36" width="23" height="4" rx="2" fill="#fff" />
            <g className="santa-arm"><rect x="6" y="20" width="5" height="14" rx="2.5" fill="#c81414" /><circle cx="8.5" cy="35" r="2.6" fill="#fff" /></g>
            <circle cx="20.5" cy="12" r="8" fill="#f2c9a0" />
            <path d="M12 14c0 9 4 12 8.5 12s8.5-3 8.5-12c-3 3-6 3.5-8.5 3.5S15 17 12 14z" fill="#fff" />
            <circle cx="17.5" cy="11" r="1" fill="#222" />
            <circle cx="23.5" cy="11" r="1" fill="#222" />
            <path d="M12.5 9c1-6 5-8 8-8s7 2 8 8z" fill="#e11d1d" />
            <rect x="12" y="8" width="17" height="3" rx="1.5" fill="#fff" />
            <circle cx="20.5" cy="1.5" r="2.4" fill="#fff" />
          </g>
        </svg>
      </div>
    </div>
  );
}

export function SeasonalOverlay({ settings, fullPage = false, snowOnly = false }: { settings: StoreSettings; fullPage?: boolean; snowOnly?: boolean }) {
  const speed = settings.animationSpeed || 0.65;
  const showSanta = settings.showSanta && !snowOnly;
  const season = settings.showSnow ? resolveSeason(settings.seasonMode) : null;
  if (!season && !showSanta) return null;

  return (
    <div
      className={`pointer-events-none ${fullPage ? "fixed inset-0 z-0" : "absolute inset-0 z-0"} overflow-hidden`}
      aria-hidden="true"
      style={{ "--season-speed": String(speed) } as CSSProperties}
    >
      {season ? <SeasonCanvas season={season} speed={speed} className={fullPage ? "opacity-60" : "opacity-90"} /> : null}
      {showSanta ? <WalkingSanta speed={speed} /> : null}
    </div>
  );
}

export function StoreLoading({
  logoUrl,
  storeName,
  message,
  showSnow = true,
  showSanta = true,
  animationSpeed = 0.65,
  ambientSoundUrl = "",
  durationMs = 7000,
}: {
  logoUrl?: string;
  storeName?: string;
  message?: string;
  showSnow?: boolean;
  showSanta?: boolean;
  animationSpeed?: number;
  ambientSoundUrl?: string;
  durationMs?: number;
}) {
  const [logo, setLogo] = useState(safeSrc(logoUrl || FALLBACK_LOGO) || FALLBACK_LOGO);
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => {
    setLogo(safeSrc(logoUrl || FALLBACK_LOGO) || FALLBACK_LOGO);
    setLogoFailed(false);
  }, [logoUrl]);
  const settings = {
    showSnow,
    showSanta,
    showLoader: true,
    animationSpeed,
  } as StoreSettings;

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-ink px-4">
      <SeasonalOverlay settings={settings} fullPage />
      <AmbientSound src={ambientSoundUrl} />
      <h1 className="sr-only">NOIZY CHEAT Sri Lanka Mobile Panel Store</h1>
      <h2 className="sr-only">Trusted iOS and Android panels with clear LKR prices</h2>
      <div className="relative z-10 w-full max-w-xs text-center">
        <div className="mx-auto grid h-28 w-28 place-items-center rounded-2xl border border-brand/45 bg-black p-2 shadow-[0_0_55px_rgba(255,26,26,0.22)]">
          {!logoFailed ? (
            <img
              src={logo}
              alt={storeName || "NOIZY CHEAT"}
              onError={() => {
                if (logo !== FALLBACK_LOGO) setLogo(FALLBACK_LOGO);
                else setLogoFailed(true);
              }}
              className="h-full w-full rounded-xl object-cover"
            />
          ) : (
            <span className="font-display text-5xl font-bold text-brand">N</span>
          )}
        </div>
        <div className="mx-auto mt-7 h-1.5 w-40 overflow-hidden rounded-full bg-line">
          <span className="loading-fill block h-full origin-left rounded-full bg-brand" style={{ animationDuration: `${durationMs}ms` }} />
        </div>
        <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.24em] text-fg-muted">
          {message || "Loading the store…"}
        </p>
      </div>
    </div>
  );
}
