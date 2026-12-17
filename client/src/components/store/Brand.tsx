import { useEffect, useState } from "react";
import { Link } from "wouter";
import { safeSrc } from "@/lib/format";

export function Brand({
  logoUrl,
  storeName,
  tagline,
  compact = false,
}: {
  logoUrl: string;
  storeName: string;
  tagline?: string;
  compact?: boolean;
}) {
  const src = safeSrc(logoUrl);
  const fallbackSrc = "/assets/noizy-logo.jpg";
  const [imageSrc, setImageSrc] = useState(src || fallbackSrc);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    setImageSrc(src || fallbackSrc);
    setImageFailed(false);
  }, [src]);
  const words = (storeName || "NOIZY CHEAT").trim().split(/\s+/);
  const first = words[0] || "NOIZY";
  const rest = words.slice(1).join(" ");

  return (
    <Link href="/" className="flex min-w-0 items-center gap-3" aria-label={`${storeName} home`}>
      {!imageFailed ? (
        <img
          src={imageSrc}
          alt={storeName}
          onError={() => {
            if (imageSrc !== fallbackSrc) setImageSrc(fallbackSrc);
            else setImageFailed(true);
          }}
          className="h-11 w-11 flex-none rounded-md border border-line object-cover"
        />
      ) : (
        <span className="grid h-11 w-11 flex-none place-items-center rounded-md border border-line bg-black font-display text-lg font-bold text-brand">
          {first.slice(0, 1)}
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate font-display text-[17px] font-bold leading-none tracking-[0.08em]">
          {first.toUpperCase()} {rest && <span className="text-brand">{rest.toUpperCase()}</span>}
        </span>
        {!compact && tagline ? (
          <span className="mt-1.5 hidden truncate font-mono text-[9px] sm:block uppercase tracking-[0.16em] text-fg-muted">
            {tagline}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

export function Ticker({
  storeName,
  tagline,
  tickerText,
  animationSpeed = 0.65,
}: {
  storeName: string;
  tagline: string;
  tickerText?: string;
  animationSpeed?: number;
}) {
  const line = `${storeName} // ${tagline} // ${tickerText || "CLEAR LKR PRICING // WHATSAPP ORDERS"} //`;
  const half = Array.from({ length: 6 }, () => line);
  const items = [...half, ...half];

  return (
    <div className="relative overflow-hidden border-b border-black/40 bg-brand text-black">
      <div
        className="marquee flex w-max items-center gap-10 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.22em]"
        style={{ animationDuration: `${Math.max(18, Math.round(32 / Math.max(0.35, animationSpeed)))}s` }}
      >
        {items.map((text, index) => (
          <span key={index} className="flex flex-none items-center gap-10">
            {text}
            <span aria-hidden="true">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}
