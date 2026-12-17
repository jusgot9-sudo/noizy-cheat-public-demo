import { useEffect, useState } from "react";
import { ExternalLink, Play } from "lucide-react";

export type ReviewVideoSource =
  | { kind: "youtube"; src: string }
  | { kind: "file"; src: string }
  | { kind: "link"; src: string };

export function resolveReviewVideo(url: string): ReviewVideoSource | null {
  if (!url.trim()) return null;
  const normalized = url.trim();
  if (/^\/manus-storage\/public\/[A-Za-z0-9/_-]+\.(?:mp4|webm)$/i.test(normalized)) {
    return { kind: "file", src: normalized };
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let videoId = "";

    if (host === "youtu.be") {
      videoId = parsed.pathname.split("/").filter(Boolean)[0] || "";
    } else if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
      videoId = parsed.searchParams.get("v") || parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || "";
    }

    if (videoId && /^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
      return {
        kind: "youtube",
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?playsinline=1&rel=0`,
      };
    }
    if (/\.(mp4|webm|ogg)(?:$|\?)/i.test(parsed.href)) {
      return { kind: "file", src: parsed.href };
    }
    return { kind: "link", src: parsed.href };
  } catch {
    return null;
  }
}

export function ReviewVideo({ url, title }: { url: string; title: string }) {
  const source = resolveReviewVideo(url);
  const [started, setStarted] = useState(false);
  useEffect(() => setStarted(false), [url]);
  if (!source) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-black shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
      {source.kind === "youtube" && started ? (
        <iframe
          className="aspect-video w-full"
          src={`${source.src}&autoplay=1`}
          title={title}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : source.kind === "youtube" ? (
        <button
          type="button"
          onClick={() => setStarted(true)}
          className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_50%_40%,#3a0b0b,#080303_70%)] p-5 text-center text-white transition hover:bg-brand/10"
          aria-label={`Play product video: ${title}`}
        >
          <span className="grid h-14 w-14 place-items-center rounded-full border border-brand/50 bg-brand text-white shadow-[0_0_30px_rgba(255,43,28,0.3)]"><Play className="ml-1 h-6 w-6 fill-current" /></span>
          <span className="font-mono text-xs font-bold uppercase tracking-[0.16em]">Play product video</span>
        </button>
      ) : source.kind === "file" && started ? (
        <video
          className="aspect-video w-full bg-black object-contain"
          src={source.src}
          title={title}
          controls
          autoPlay
          playsInline
          preload="metadata"
        />
      ) : source.kind === "file" ? (
        <button
          type="button"
          onClick={() => setStarted(true)}
          className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_50%_40%,#3a0b0b,#080303_70%)] p-5 text-center text-white transition hover:bg-brand/10"
          aria-label={`Play product video: ${title}`}
        >
          <span className="grid h-14 w-14 place-items-center rounded-full border border-brand/50 bg-brand text-white shadow-[0_0_30px_rgba(255,43,28,0.3)]"><Play className="ml-1 h-6 w-6 fill-current" /></span>
          <span className="font-mono text-xs font-bold uppercase tracking-[0.16em]">Play product video</span>
        </button>
      ) : (
        <a
          href={source.src}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-24 items-center justify-center gap-2 p-5 text-sm font-semibold text-white transition hover:text-brand-soft"
        >
          <ExternalLink className="h-4 w-4" />
          <Play className="h-4 w-4" />
          Play product video
        </a>
      )}
    </div>
  );
}
