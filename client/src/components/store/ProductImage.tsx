import { useEffect, useState, type CSSProperties } from "react";
import { Smartphone } from "lucide-react";
import { safeSrc } from "@/lib/format";
import { platformOf, PLATFORM_LABEL } from "@shared/platform";

/**
 * Product photo that never leaves a hole: if the file is missing or fails to load,
 * a branded placeholder with the panel's platform appears instead of a blank box.
 */
export function ProductImage({
  src,
  alt,
  className = "",
  loading = "lazy",
  style,
  platform,
}: {
  src: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  style?: CSSProperties;
  /** Optional: the platform text shown on the placeholder. */
  platform?: string;
}) {
  const safe = safeSrc(src);
  const [failed, setFailed] = useState(false);
  // A new photo gets a fresh chance to load.
  useEffect(() => setFailed(false), [safe]);
  if (!safe || failed) {
    return (
      <span
        role="img"
        aria-label={alt}
        style={style}
        className={`grid place-items-center bg-[radial-gradient(circle_at_50%_40%,#3a0b0b,#080303_70%)] text-center ${className}`}
      >
        <span className="flex flex-col items-center gap-1 text-brand-soft/80">
          <Smartphone className="h-6 w-6" aria-hidden="true" />
          <span className="font-mono text-[10px] uppercase tracking-[0.14em]">{platform || "NOIZY CHEAT"}</span>
        </span>
      </span>
    );
  }
  return <img src={safe} alt={alt} loading={loading} decoding="async" style={style} onError={() => setFailed(true)} className={className} />;
}

/** Platform badge shared by every surface: derived from the panel's own data. */
export function PlatformBadge({ product, className = "" }: { product: { compatibility?: string; tag?: string }; className?: string }) {
  const platform = platformOf(product);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border border-line bg-black/70 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted ${className}`} data-platform={platform}>
      <Smartphone className="h-3 w-3" aria-hidden="true" />
      {PLATFORM_LABEL[platform]}
    </span>
  );
}
