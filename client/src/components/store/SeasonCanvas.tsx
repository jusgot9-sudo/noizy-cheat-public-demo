import { useEffect, useRef } from "react";
import type { ActiveSeason } from "@shared/store";

type Particle = {
  x: number;
  y: number;
  z: number; // depth 0.3..1 (bigger = closer, faster, brighter)
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  phase: number;
  hue: number;
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function budget(season: ActiveSeason, width: number) {
  const phone = width < 640;
  const base: Record<ActiveSeason, number> = { winter: 90, rain: 130, autumn: 28, summer: 38, spring: 34 };
  return Math.round(base[season] * (phone ? 0.6 : 1));
}

function spawn(season: ActiveSeason, w: number, h: number, initial: boolean): Particle {
  const z = rand(0.35, 1);
  const p: Particle = {
    x: rand(-0.05, 1.05) * w,
    y: initial ? rand(0, h) : rand(-60, -8),
    z,
    vx: 0,
    vy: 0,
    r: 1,
    rot: rand(0, Math.PI * 2),
    vr: rand(-1, 1),
    phase: rand(0, Math.PI * 2),
    hue: rand(0, 1),
  };
  switch (season) {
    case "winter":
      p.r = 0.8 + z * 2.6;
      p.vy = 28 + z * 55;
      p.vx = rand(-6, 6);
      break;
    case "rain":
      p.r = 9 + z * 16; // streak length
      p.vy = 520 + z * 620;
      p.vx = -90 - z * 70; // wind slant
      p.y = initial ? rand(0, h) : rand(-120, -10);
      break;
    case "autumn":
      p.r = 6 + z * 9;
      p.vy = 24 + z * 38;
      p.vx = rand(8, 26);
      p.vr = rand(-2.2, 2.2);
      break;
    case "summer":
      // drifting warm dust / pollen motes and heat shimmer sparks
      p.y = rand(0, h);
      p.r = 0.8 + z * 2;
      p.vy = -rand(4, 14);
      p.vx = rand(-5, 9);
      break;
    case "spring":
      p.r = 4 + z * 5;
      p.vy = 20 + z * 30;
      p.vx = rand(10, 30);
      p.vr = rand(-2, 2);
      break;
  }
  return p;
}

function drawLeaf(ctx: CanvasRenderingContext2D, p: Particle) {
  const palette = ["#d9531e", "#e8892b", "#b8321a", "#c7a02a", "#8a3b16"];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(p.phase))); // tumbling flip
  ctx.fillStyle = palette[Math.floor(p.hue * palette.length) % palette.length];
  ctx.globalAlpha = 0.55 + p.z * 0.4;
  ctx.beginPath();
  ctx.moveTo(0, -p.r);
  ctx.bezierCurveTo(p.r * 0.9, -p.r * 0.4, p.r * 0.7, p.r * 0.7, 0, p.r);
  ctx.bezierCurveTo(-p.r * 0.7, p.r * 0.7, -p.r * 0.9, -p.r * 0.4, 0, -p.r);
  ctx.fill();
  ctx.strokeStyle = "rgba(60,20,5,0.55)";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(0, -p.r);
  ctx.lineTo(0, p.r);
  ctx.stroke();
  ctx.restore();
}

function drawPetal(ctx: CanvasRenderingContext2D, p: Particle) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(p.phase)));
  ctx.globalAlpha = 0.5 + p.z * 0.4;
  ctx.fillStyle = p.hue > 0.5 ? "#ffb3c7" : "#ff8fab";
  ctx.beginPath();
  ctx.ellipse(0, 0, p.r * 0.55, p.r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function SeasonCanvas({ season, speed = 0.65, className = "" }: { season: ActiveSeason; speed?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let particles: Particle[] = [];
    let ripples: { x: number; y: number; age: number }[] = [];
    let running = true;
    const timeScale = Math.max(0.35, speed) / 0.65;

    const resize = () => {
      const parent = canvas.parentElement;
      w = parent?.clientWidth || window.innerWidth;
      h = parent?.clientHeight || window.innerHeight;
      // Cap pixel ratio: 8K / hi-dpi screens stay smooth, phones stay cool.
      dpr = Math.min(window.devicePixelRatio || 1, w > 1800 ? 1 : 1.75);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(budget(season, w), reduced ? 14 : 400);
      particles = Array.from({ length: count }, () => spawn(season, w, h, true));
    };

    const draw = (dt: number, t: number) => {
      ctx.clearRect(0, 0, w, h);

      if (season === "summer") {
        // Warm sun glow in the corner + slow rotating rays.
        const gx = w * 0.88;
        const gy = -h * 0.04;
        const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.75);
        glow.addColorStop(0, "rgba(255,196,80,0.30)");
        glow.addColorStop(0.35, "rgba(255,120,30,0.10)");
        glow.addColorStop(1, "rgba(255,120,30,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(t * 0.00004 * timeScale);
        for (let i = 0; i < 9; i++) {
          ctx.rotate((Math.PI * 2) / 9);
          const g = ctx.createLinearGradient(0, 0, 0, Math.max(w, h));
          g.addColorStop(0, "rgba(255,210,120,0.12)");
          g.addColorStop(1, "rgba(255,210,120,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(-8, 0);
          ctx.lineTo(8, 0);
          ctx.lineTo(44, Math.max(w, h));
          ctx.lineTo(-44, Math.max(w, h));
          ctx.fill();
        }
        ctx.restore();
      }

      for (const p of particles) {
        const sway = Math.sin(t * 0.0012 * timeScale + p.phase);
        p.phase += dt * 1.4 * timeScale;
        p.rot += p.vr * dt * timeScale;
        p.y += p.vy * dt * timeScale;
        p.x += (p.vx + (season === "winter" || season === "autumn" || season === "spring" ? sway * 18 * p.z : 0)) * dt * timeScale;

        switch (season) {
          case "winter": {
            ctx.globalAlpha = 0.35 + p.z * 0.6;
            ctx.fillStyle = "#fff";
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case "rain": {
            ctx.globalAlpha = 0.18 + p.z * 0.4;
            ctx.strokeStyle = "#bcd7ff";
            ctx.lineWidth = 0.6 + p.z * 0.9;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + (p.vx / p.vy) * p.r, p.y - p.r);
            ctx.stroke();
            if (p.y > h - 4 && ripples.length < 40 && p.z > 0.7) ripples.push({ x: p.x, y: h - 2, age: 0 });
            break;
          }
          case "autumn":
            drawLeaf(ctx, p);
            break;
          case "spring":
            drawPetal(ctx, p);
            break;
          case "summer": {
            const tw = 0.4 + 0.6 * Math.abs(Math.sin(p.phase));
            ctx.globalAlpha = tw * (0.25 + p.z * 0.5);
            ctx.fillStyle = "#ffd98a";
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
        }

        const off = p.y > h + 30 || p.y < -80 || p.x > w + 60 || p.x < -80;
        if (off) Object.assign(p, spawn(season, w, h, false), season === "summer" ? { y: h + 10 } : {});
      }

      if (season === "rain" && ripples.length) {
        ctx.strokeStyle = "#bcd7ff";
        ctx.lineWidth = 0.8;
        ripples = ripples.filter(r => {
          r.age += dt * 2.4;
          if (r.age >= 1) return false;
          ctx.globalAlpha = (1 - r.age) * 0.4;
          ctx.beginPath();
          ctx.ellipse(r.x, r.y, 3 + r.age * 11, 1 + r.age * 3, 0, 0, Math.PI * 2);
          ctx.stroke();
          return true;
        });
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      draw(dt, now);
      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    resize();
    if (reduced) {
      draw(0, 0); // one still frame, no motion
    } else {
      raf = requestAnimationFrame(frame);
    }
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [season, speed]);

  return <canvas ref={ref} className={`pointer-events-none absolute inset-0 ${className}`} aria-hidden="true" />;
}
