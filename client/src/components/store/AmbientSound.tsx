import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, Volume2, VolumeX } from "lucide-react";

const AUDIO_SRC = "/audio/noizy-winter-ambient.mp3";
const DEFAULT_VOLUME = 0.06;
const SETTINGS_KEY = "noizy-sound-settings";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

type SoundSettings = { enabled: boolean; volume: number };

function readSettings(): SoundSettings {
  const fallback = { enabled: true, volume: DEFAULT_VOLUME };
  if (typeof window === "undefined") return fallback;
  try {
    const stored = window.localStorage.getItem(SETTINGS_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<SoundSettings>;
      if (typeof parsed.enabled === "boolean" && typeof parsed.volume === "number") {
        return { enabled: parsed.enabled, volume: Math.min(0.2, Math.max(0, parsed.volume)) };
      }
    }
  } catch {
    // Use the quiet default when browser storage is unavailable.
  }
  const enabled = document.cookie.match(/(?:^|; )noizy_sound_enabled=(true|false)/)?.[1];
  const volume = document.cookie.match(/(?:^|; )noizy_sound_volume=([0-9.]+)/)?.[1];
  return {
    enabled: enabled !== "false",
    volume: volume ? Math.min(0.2, Math.max(0, Number(volume) || DEFAULT_VOLUME)) : DEFAULT_VOLUME,
  };
}

function persistSettings(settings: SoundSettings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Cookie fallback below still preserves the preference.
  }
  document.cookie = `noizy_sound_enabled=${settings.enabled}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
  document.cookie = `noizy_sound_volume=${settings.volume}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
}

export function AmbientSound({ src, on = true, volumePct = 100 }: { src?: string; on?: boolean; volumePct?: number }) {
  // Season switch: the admin can turn a season's loop off; volumePct scales the visitor's own level.
  const scale = Math.min(1, Math.max(0, volumePct / 100));
  const audioRef = useRef<HTMLAudioElement>(null);
  const initial = useRef<SoundSettings>(readSettings());
  const [playing, setPlaying] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [volume, setVolume] = useState(initial.current.volume);
  const [enabled, setEnabled] = useState(initial.current.enabled);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume * scale;
    audio.loop = true;
    if (!enabled || !on) return;
    // Fade the new season's loop in over ~0.8s so the change is gentle, not a jump.
    let fade: number | undefined;
    const target = volume * scale;
    audio.volume = 0;
    audio.play()
      .then(() => {
        setPlaying(true);
        setNeedsGesture(false);
        const started = Date.now();
        fade = window.setInterval(() => {
          const t = Math.min(1, (Date.now() - started) / 800);
          audio.volume = target * t;
          if (t >= 1 && fade) window.clearInterval(fade);
        }, 50);
      })
      .catch(() => setNeedsGesture(true));
    return () => {
      if (fade) window.clearInterval(fade);
      audio.pause();
      audio.currentTime = 0;
    };
  }, [enabled, on, src]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume * scale;
  }, [volume, scale]);

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      setPlaying(false);
      setEnabled(false);
      persistSettings({ enabled: false, volume });
      return;
    }
    audio.volume = volume;
    try {
      await audio.play();
      setPlaying(true);
      setEnabled(true);
      setNeedsGesture(false);
      persistSettings({ enabled: true, volume });
    } catch {
      setNeedsGesture(true);
    }
  };

  const changeVolume = (next: number) => {
    const safeVolume = Math.min(0.2, Math.max(0, next));
    setVolume(safeVolume);
    if (audioRef.current) audioRef.current.volume = safeVolume * scale;
    const nextEnabled = safeVolume > 0;
    setEnabled(nextEnabled);
    if (!nextEnabled) {
      audioRef.current?.pause();
      setPlaying(false);
    }
    persistSettings({ enabled: nextEnabled, volume: safeVolume });
  };

  return (
    <div className="ambient-sound-control pointer-events-none fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-3 z-50 flex items-center gap-1.5 sm:left-1/2 sm:-translate-x-1/2">
      <audio ref={audioRef} src={src || AUDIO_SRC} preload="auto" loop aria-hidden="true" />
      {showControls ? (
        <label className="pointer-events-auto flex h-10 items-center gap-2 rounded-full border border-white/15 bg-black/85 px-3 shadow-[0_0_22px_rgba(160,210,255,0.16)] backdrop-blur-sm">
          <span className="sr-only">Winter sound volume</span>
          <input
            type="range"
            min="0"
            max="0.2"
            step="0.01"
            value={volume}
            onChange={event => changeVolume(Number(event.target.value))}
            className="h-1.5 w-24 accent-brand"
            aria-label="Winter sound volume"
          />
          <span className="font-mono text-[9px] text-fg-muted">{Math.round(volume * 100)}%</span>
        </label>
      ) : null}
      <button
        type="button"
        onClick={toggle}
        className="pointer-events-auto inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-white/15 bg-black/80 text-white shadow-[0_0_22px_rgba(160,210,255,0.16)] backdrop-blur-sm transition hover:border-brand/60 hover:text-brand-soft"
        aria-label={playing ? "Mute winter background sound" : "Play winter background sound"}
        title={needsGesture ? "Tap to enable quiet winter ambience" : "Toggle winter ambience"}
      >
        {playing ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </button>
      <button
        type="button"
        onClick={() => setShowControls(value => !value)}
        className="pointer-events-auto inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-white/15 bg-black/80 text-white shadow-[0_0_22px_rgba(160,210,255,0.16)] backdrop-blur-sm transition hover:border-brand/60 hover:text-brand-soft"
        aria-label="Adjust winter sound volume"
        aria-expanded={showControls}
      >
        <SlidersHorizontal className="h-4 w-4" />
      </button>
    </div>
  );
}
