import { ArrowDown, ArrowUpRight, MessageCircle } from "lucide-react";
import type { StoreSettings } from "@shared/store";
import { safeSrc, waLink } from "@/lib/format";
import { SeasonalOverlay } from "./Seasonal";

function TerminalRow({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-fg-muted">{label}</span>
      <span className="min-w-4 flex-1 border-b border-dotted border-line" aria-hidden="true" />
      <span className={accent ? "font-bold text-ok" : "text-white"}>{value}</span>
    </div>
  );
}

export function Hero({ settings, liveCount }: { settings: StoreSettings; liveCount: number }) {
  const words = (settings.heroTitle || "NOIZY CHEAT").trim().split(/\s+/);
  const first = words[0] || "NOIZY";
  const rest = words.slice(1).join(" ");
  const logo = safeSrc(settings.logoUrl);
  const wa = waLink(
    settings.whatsapp,
    `Hello ${settings.storeName}, I want to buy a panel. Can you help me choose?`
  );

  const stats = [
    { value: String(liveCount).padStart(2, "0"), label: "Live panels" },
    { value: "iOS + Android", label: "Platforms" },
    { value: "LKR", label: "Clear pricing" },
    { value: "WhatsApp", label: "Order channel" },
  ];

  return (
    <section className="relative overflow-hidden">
      <SeasonalOverlay settings={{ ...settings, showSanta: true }} />
      {settings.seasonalMessage && settings.showSeasonalMessage !== false ? (
        <div className="container relative z-[1] pt-5 text-center sm:pt-7">
          <p className="holiday-headline mx-auto max-w-4xl font-display text-[clamp(1.45rem,5vw,3.1rem)] font-bold leading-tight tracking-[0.04em] text-white">
            {settings.seasonalMessage}
          </p>
        </div>
      ) : null}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.55]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(circle at 50% 20%, black, transparent 75%)",
        }}
        aria-hidden="true"
      />
      <div className="container relative z-[1] grid gap-12 pb-16 pt-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-16 lg:pb-24 lg:pt-20">
        <div className="fade-up">
          <div className="kicker flex items-center gap-3">
            <span className="inline-block h-px w-8 bg-brand" aria-hidden="true" />
            {settings.heroKicker || "SRI LANKA · MOBILE PANEL STORE"}
          </div>

          <h1 className="mt-5 font-display text-[clamp(3.6rem,10vw,7.2rem)] font-bold leading-[0.84] tracking-[-0.02em]">
            <span className="block text-white">{first.toUpperCase()}</span>
            {rest ? (
              <span className="glitch block text-brand" data-text={rest.toUpperCase()}>
                {rest.toUpperCase()}
              </span>
            ) : null}
          </h1>

          <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.28em] text-fg-muted sm:text-[11px]">
            {settings.heroAccent || "TRUSTED MOBILE PANEL SELLER"}
          </p>

          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-fg-muted sm:text-base">
            {settings.heroBody}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-brand px-6 text-sm font-semibold text-white shadow-[0_0_32px_rgba(168,85,247,0.3)] transition hover:bg-brand-soft"
            >
              <MessageCircle className="h-4 w-4" />
              Chat with us on WhatsApp
              <ArrowUpRight className="h-4 w-4" />
            </a>
            {settings.showCatalog ? (
              <a
                href="#panels"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-line bg-surface px-6 text-sm font-semibold text-white transition hover:border-brand/60 hover:bg-raised"
              >
                Browse panels
                <ArrowDown className="h-4 w-4" />
              </a>
            ) : null}
          </div>

          {settings.showHeroStats ? (
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-6 sm:grid-cols-4">
              {stats.map(stat => (
                <div key={stat.label}>
                  <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">{stat.label}</dt>
                  <dd className="mt-1.5 font-display text-lg font-semibold text-white">{stat.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>

        <div className="fade-up relative mx-auto w-full max-w-[440px] lg:mx-0" style={{ animationDelay: "120ms" }}>
          <div
            className="absolute -inset-6 rounded-3xl bg-[radial-gradient(circle_at_50%_45%,rgba(168,85,247,0.2),transparent_70%)] blur-2xl"
            aria-hidden="true"
          />
          <div className="relative overflow-hidden rounded-xl border border-line bg-[#070707] shadow-[0_30px_80px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <div className="flex gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-brand/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#3a3a3a]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#3a3a3a]" />
              </div>
              <span className="font-mono text-[10px] tracking-wider text-fg-muted">noizy@store:~</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ok">online</span>
            </div>

            <div className="relative px-5 pb-5 pt-6">
              <div
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(168,85,247,0.17),transparent_65%)]"
                aria-hidden="true"
              />
              {logo ? (
                <img
                  src={logo}
                  alt={`${settings.storeName} logo`}
                  className="brush-logo relative mx-auto w-full max-w-[320px] rounded-lg"
                />
              ) : (
                <div className="relative mx-auto grid aspect-square w-full max-w-[280px] place-items-center rounded-lg border border-line bg-black">
                  <span className="font-display text-6xl font-bold text-brand">N</span>
                </div>
              )}

              <div className="relative mt-6 space-y-2 font-mono text-[11px]">
                <TerminalRow label="store.status" value={settings.maintenance ? "PAUSED" : "OPEN"} accent={!settings.maintenance} />
                <TerminalRow label="panels.live" value={`${liveCount} PANELS`} />
                <TerminalRow label="delivery" value="WHATSAPP" />
                <TerminalRow label="pricing" value="LKR" />
                <div className="pt-1 text-fg-muted">
                  <span className="text-brand">$</span> <span className="text-white">ready</span>
                  <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-brand align-middle" />
                </div>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">
            <span>Sri Lanka</span>
            <span className="text-brand">Sri Lanka · Mobile panels</span>
          </div>
        </div>
      </div>
    </section>
  );
}
