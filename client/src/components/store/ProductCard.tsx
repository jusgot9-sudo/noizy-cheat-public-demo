import { useEffect, useRef, useState } from "react";
import { productAvailability, type ProductRecord } from "@shared/store";
import { lkr, safeSrc } from "@/lib/format";
import { resolveReviewVideo } from "./ReviewVideo";
import { PlatformBadge } from "./ProductImage";

const HOLD_MS = 380;

export function ProductCard({
  product,
  onViewDetails,
}: {
  product: ProductRecord;
  onViewDetails: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  // Hold the card (finger or mouse) to preview its video on the card itself; release to stop.
  const [previewing, setPreviewing] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const heldOpen = useRef(false);
  const video = product.reviewVideoUrl ? resolveReviewVideo(product.reviewVideoUrl) : null;
  const canPreview = video?.kind === "file" || video?.kind === "youtube";
  const startHold = () => {
    if (!canPreview) return;
    heldOpen.current = false;
    holdTimer.current = window.setTimeout(() => {
      heldOpen.current = true;
      setPreviewing(true);
    }, HOLD_MS);
  };
  const endHold = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setPreviewing(false);
  };
  useEffect(() => () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); }, []);
  const image = safeSrc(product.imageUrl);
  const availability = productAvailability(product);
  const fromPrice = product.packages.length ? Math.min(...product.packages.map(p => p.price)) : null;
  const availabilityLabel = availability === "online" ? "Online" : availability === "maintenance" ? "Maintenance" : "Offline";
  const availabilityTone = availability === "online" ? "border-ok/40 bg-black/75 text-ok" : availability === "maintenance" ? "border-amber-400/40 bg-black/75 text-amber-300" : "border-line bg-black/75 text-fg-muted";

  return (
    <button
      type="button"
      onClick={() => {
        if (heldOpen.current) {
          heldOpen.current = false; // the press was a video preview, not a tap
          return;
        }
        onViewDetails();
      }}
      onPointerDown={startHold}
      onPointerUp={endHold}
      onPointerLeave={endHold}
      onPointerCancel={endHold}
      onContextMenu={event => { if (canPreview) event.preventDefault(); }}
      aria-label={`Open ${product.name} details${canPreview ? " (press and hold to preview video)" : ""}`}
      style={canPreview ? ({ WebkitTouchCallout: "none", userSelect: "none" } as React.CSSProperties) : undefined}
      className="festive-card group relative isolate flex min-w-0 touch-manipulation flex-col overflow-hidden rounded-xl border border-line bg-surface text-left transition duration-300 card-glow hover:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span className="relative block aspect-square w-full overflow-hidden bg-raised">
        {image && !imageFailed ? (
          <img
            src={image}
            alt={product.name}
            onError={() => setImageFailed(true)}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
          />
        ) : (
          <span className="grid h-full w-full place-items-center bg-[radial-gradient(circle_at_50%_40%,#3a0b0b,#080303_70%)]">
            <span className="font-display text-6xl font-bold text-brand/70">
              {product.name.slice(0, 1).toUpperCase()}
            </span>
          </span>
        )}
        {previewing && video ? (
          <span className="absolute inset-0 z-10 block bg-black">
            {video.kind === "file" ? (
              <video src={video.src} autoPlay muted loop playsInline preload="auto" className="h-full w-full object-cover" />
            ) : (
              <iframe
                title={`${product.name} preview`}
                src={`${video.src}&autoplay=1&mute=1&controls=0&loop=0`}
                allow="autoplay; encrypted-media"
                className="pointer-events-none h-full w-full"
              />
            )}
            <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[9px] uppercase tracking-widest text-white">Preview</span>
          </span>
        ) : null}
        {canPreview && !previewing ? (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[9px] uppercase tracking-widest text-white/80">Hold ▶</span>
        ) : null}
        <span
          className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.08em] sm:left-3 sm:top-3 sm:gap-1.5 sm:px-2.5 sm:text-[9px] sm:tracking-[0.12em] ${availabilityTone}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${availability === "online" ? "bg-ok pulse-dot" : availability === "maintenance" ? "bg-amber-300" : "bg-fg-muted"}`} />
          {availabilityLabel}
        </span>
        <PlatformBadge
          product={product}
          className="absolute bottom-2 left-2 z-[1] whitespace-nowrap border-white/20 bg-black/85 px-2 py-1 text-[8px] font-bold tracking-[0.04em] text-white shadow-lg sm:bottom-3 sm:left-3 sm:text-[9px]"
        />
      </span>
      <span className="flex w-full flex-col justify-center gap-1 px-3 py-3 sm:px-4">
        <span className="min-w-0 break-words font-display text-[15px] font-semibold leading-tight text-white sm:text-base">
          {product.name}
        </span>
        {fromPrice != null ? (
          <span className="font-mono text-xs font-bold text-brand-soft sm:text-sm">
            {product.packages.length > 1 ? "From " : ""}{lkr(fromPrice)}
          </span>
        ) : null}
      </span>
    </button>
  );
}
