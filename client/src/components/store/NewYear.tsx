import { useEffect, useRef } from "react";

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type Particle = { vx: number; vy: number; life: number; age: number; hue: number };
type Burst = { x: number; y: number; particles: Particle[] };

/** Lightweight fireworks on a full-screen canvas. Off when the visitor prefers reduced motion. */
export function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reducedMotion()) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    let frame = 0;
    let lastBurst = 0;
    const bursts: Burst[] = [];
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    const launch = () => {
      const particles = Array.from({ length: 46 }, (_, i) => {
        const angle = (i / 46) * Math.PI * 2;
        const speed = 1.5 + Math.random() * 2.2;
        return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 60 + Math.random() * 20, age: 0, hue: Math.random() < 0.5 ? 0 : 45 };
      });
      bursts.push({ x: canvas.width * (0.15 + Math.random() * 0.7), y: canvas.height * (0.15 + Math.random() * 0.35), particles });
    };
    const tick = (now: number) => {
      if (now - lastBurst > 1400 && bursts.length < 4) {
        launch();
        lastBurst = now;
      }
      context.clearRect(0, 0, canvas.width, canvas.height);
      for (const burst of bursts) {
        for (const p of burst.particles) {
          p.age += 1;
          // Particles fly outward, slow down under gravity, and fade out.
          const t = p.age;
          const px = burst.x + p.vx * t;
          const py = burst.y + p.vy * t + 0.0175 * t * t;
          const alpha = Math.max(0, 1 - t / p.life);
          context.fillStyle = p.hue === 0 ? `rgba(255,70,70,${alpha})` : `rgba(255,214,120,${alpha})`;
          context.fillRect(px, py, 2.5, 2.5);
        }
      }
      for (let i = bursts.length - 1; i >= 0; i--) {
        if (bursts[i].particles.every(p => p.age >= p.life)) bursts.splice(i, 1);
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[2] h-full w-full" />;
}

/** Plays the New Year sound once per page visit. Browsers may block autoplay; that is fine — it stays silent. */
export function NewYearSound({ src }: { src: string }) {
  useEffect(() => {
    if (!src || reducedMotion()) return;
    const audio = new Audio(src);
    audio.volume = 0.2;
    audio.play().catch(() => undefined);
    return () => audio.pause();
  }, [src]);
  return null;
}
