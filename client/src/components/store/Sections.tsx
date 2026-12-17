import { ProductImage } from "./ProductImage";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowUpRight, ChevronDown, Download, MessageCircle, Send, ShieldCheck } from "lucide-react";
import type { FaqRecord, ReviewRecord, StoreSettings } from "@shared/store";
import { prettyPhone, safeSrc, tgLink, waLink } from "@/lib/format";
import { trpc } from "@/lib/trpc";
import { Brand } from "./Brand";
import { ReviewVideo } from "./ReviewVideo";
import { SeasonalOverlay } from "./Seasonal";

export function Benefits({ settings }: { settings: StoreSettings }) {
  const benefits = [...settings.benefits].sort((a, b) => a.sort - b.sort);
  if (!benefits.length) return null;

  return (
    <section id="why" className="scroll-mt-24 border-t border-line py-16 sm:py-20">
      <div className="container">
        <div className="kicker">{settings.benefitsKicker || "> Why NOIZY"}</div>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {settings.benefitsTitle || "Built for Sri Lankan gamers"}
          </h2>
          <p className="max-w-md text-sm text-fg-muted">
            {settings.benefitsBody || "Check the listed availability and full price before you enquire. Our team can help with plan and device questions."}
          </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {benefits.map((benefit, index) => (
            <article
              key={benefit.id}
              className="group relative overflow-hidden rounded-xl border border-line bg-surface p-6 transition hover:border-brand/50"
            >
              <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-brand">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-4 font-display text-xl font-semibold text-white">{benefit.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">{benefit.body}</p>
              <span className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-brand/5 blur-2xl transition group-hover:bg-brand/10" aria-hidden="true" />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Reviews({ reviews, settings }: { reviews: ReviewRecord[]; settings: StoreSettings }) {
  if (!reviews.length && !settings.reviewVideoUrl) return null;

  return (
    <section id="reviews" className="scroll-mt-24 border-t border-line py-16 sm:py-20">
      <div className="container">
        <div className="kicker">{settings.reviewsKicker || "> Buyer feedback"}</div>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          {settings.reviewsTitle || "What buyers say"}
        </h2>
        {settings.reviewVideoUrl ? (
          <div className="mt-8 max-w-3xl">
            <ReviewVideo url={settings.reviewVideoUrl} title="NOIZY CHEAT customer review" />
          </div>
        ) : null}
        {reviews.length ? (
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[...reviews]
              .sort((a, b) => a.sort - b.sort)
              .map(review => (
                <figure key={review.id} className="relative rounded-xl border border-line bg-surface p-6">
                  <div className="flex items-center gap-0.5 text-brand" aria-label={`${review.stars} out of 5 stars`}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <span key={index} className={index < review.stars ? "text-brand" : "text-line"}>
                        ★
                      </span>
                    ))}
                  </div>
                  <blockquote className="mt-4 text-sm leading-relaxed text-fg/90">“{review.body}”</blockquote>
                  <figcaption className="mt-5 border-t border-line pt-4">
                    <strong className="block text-sm font-semibold text-white">{review.author}</strong>
                    <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted">
                      {review.productName}
                    </span>
                  </figcaption>
                </figure>
              ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function Faq({ faqs, settings }: { faqs: FaqRecord[]; settings: StoreSettings }) {
  if (!faqs.length) return null;

  return (
    <section id="faq" className="scroll-mt-24 border-t border-line py-16 sm:py-20">
      <div className="container grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <div className="kicker">{settings.faqKicker || "> FAQ"}</div>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {settings.faqTitle || "Questions, answered"}
          </h2>
          <p className="mt-3 max-w-sm text-sm text-fg-muted">
            {settings.faqBody || "Need help choosing a device or plan? Message our team and tell us what you need. We can reply in Sinhala, Tamil or English."}
          </p>
          <div className="mt-6 inline-flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-xs text-fg-muted">
            <ShieldCheck className="h-4 w-4 text-brand" />
            Ask us to confirm availability before you pay
          </div>
        </div>

        <div className="divide-y divide-line border-y border-line">
          {[...faqs]
            .sort((a, b) => a.sort - b.sort)
            .map(faq => (
              <details key={faq.id} className="group py-4">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-left">
                  <span className="text-sm font-semibold text-white">{faq.question}</span>
                  <ChevronDown className="h-4 w-4 flex-none text-fg-muted transition group-open:rotate-180" />
                </summary>
                <p className="pb-1 pt-2 text-sm leading-relaxed text-fg-muted">{faq.answer}</p>
              </details>
            ))}
        </div>
      </div>
    </section>
  );
}

export function Contact({ settings }: { settings: StoreSettings }) {
  const wa = waLink(settings.whatsapp, `Hello ${settings.storeName}, I need help with an order.`);

  return (
    <section id="contact" className="scroll-mt-24 py-16 sm:py-20">
      <div className="container">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-surface">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_300px_at_85%_20%,rgba(168,85,247,0.18),transparent_70%)]"
            aria-hidden="true"
          />
          <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div>
              <div className="kicker">{settings.contactKicker || "> Contact"}</div>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {settings.contactTitle || "Need a hand?"}
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-fg-muted">
                {settings.contactBody || "Ask about device compatibility, plan duration or current availability. We’ll answer your questions before you decide."}
              </p>
              {settings.supportNote ? (
                <p className="mt-4 border-l-2 border-brand/60 pl-3 text-xs leading-relaxed text-fg-muted">
                  {settings.supportNote}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3">
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-16 items-center justify-between gap-4 rounded-lg border border-line bg-black/40 px-4 py-3 transition hover:border-brand/60 hover:bg-raised"
              >
                <span className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-md bg-brand/15 text-brand">
                    <MessageCircle className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-fg-muted">WhatsApp</span>
                    <strong className="mt-0.5 block text-sm text-white">{prettyPhone(settings.whatsapp)}</strong>
                  </span>
                </span>
                <ArrowUpRight className="h-4 w-4 text-fg-muted transition group-hover:text-brand" />
              </a>

              <a
                href={tgLink(settings.telegram)}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-16 items-center justify-between gap-4 rounded-lg border border-line bg-black/40 px-4 py-3 transition hover:border-brand/60 hover:bg-raised"
              >
                <span className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-md bg-brand/15 text-brand">
                    <Send className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-fg-muted">Telegram</span>
                    <strong className="mt-0.5 block text-sm text-white">@{String(settings.telegram || "").replace(/^@/, "")}</strong>
                  </span>
                </span>
                <ArrowUpRight className="h-4 w-4 text-fg-muted transition group-hover:text-brand" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer({ settings }: { settings: StoreSettings }) {
  return (
    <footer className="border-t border-line py-8">
      <div className="container flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <Brand logoUrl={settings.logoUrl} storeName={settings.storeName} compact />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-fg-muted">
          {settings.showCatalog ? <a href="#panels" className="transition hover:text-white">Panels</a> : null}
          {settings.showReviews ? <a href="#reviews" className="transition hover:text-white">Reviews</a> : null}
          {settings.showFaq ? <a href="#faq" className="transition hover:text-white">FAQ</a> : null}
          {settings.showContact ? <a href="#contact" className="transition hover:text-white">Contact</a> : null}
          {(settings.footerLinks ?? []).map((link, index) => {
            const external = /^https:\/\//i.test(link.url);
            return (
              <a key={`${link.url}-${index}`} href={link.url} className="transition hover:text-white" {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {link.label}
              </a>
            );
          })}
        </div>
      </div>
      <div className="container mt-5 flex flex-col gap-1 border-t border-line pt-5 text-[11px] text-fg-muted sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} {settings.footerNote || settings.storeName}</span>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Made in Sri Lanka · LKR only</span>
      </div>
    </footer>
  );
}

function MaintenanceProductLinks() {
  const links = trpc.store.productLinks.useQuery(undefined, { staleTime: 30_000 });
  if (!links.data?.length) return null;
  return (
    <div className="mt-6 border-t border-line pt-5 text-left">
      <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-fg-muted">Still browsing a product link?</p>
      <ul className="mt-2 space-y-1.5">
        {links.data.map(item => (
          <li key={item.slug}>
            <Link href={`/product/${item.slug}`} className="inline-flex min-h-9 items-center text-sm text-brand-soft underline-offset-4 hover:underline">
              View {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Maintenance({
  settings,
  serverNow,
  showProductLinks = false,
}: {
  settings: StoreSettings;
  serverNow?: number;
  /** Shows a "View <product>" list below the message — product pages stay open during maintenance. */
  showProductLinks?: boolean;
}) {
  const logo = safeSrc(settings.logoUrl);
  const wa = waLink(settings.whatsapp, `Hello ${settings.storeName}, when will the store reopen?`);
  const [now, setNow] = useState(() => Date.now());
  // Follow the server clock, not the visitor's (possibly wrong) device clock.
  const [offset] = useState(() => (serverNow ? serverNow - Date.now() : 0));

  useEffect(() => {
    if (!settings.maintenanceUntil) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [settings.maintenanceUntil]);

  const remaining = settings.maintenanceUntil
    ? Math.max(0, Date.parse(settings.maintenanceUntil) - (now + offset))
    : 0;
  const countdown = remaining
    ? `${Math.floor(remaining / 3_600_000)}h ${String(Math.floor((remaining % 3_600_000) / 60_000)).padStart(2, "0")}m ${String(Math.floor((remaining % 60_000) / 1000)).padStart(2, "0")}s`
    : "";

  return (
    <div className="relative isolate grid min-h-screen place-items-center bg-ink px-4 py-16">
      <SeasonalOverlay settings={settings} fullPage snowOnly />
      <div className="relative z-[1] w-full max-w-md rounded-xl border border-line bg-surface p-8 text-center">
        {logo ? (
          <img src={logo} alt={settings.storeName} className="mx-auto w-40 rounded-lg" />
        ) : null}
        <div className="kicker mt-6">Store paused</div>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">{settings.storeName}</h1>
        <p className="mt-3 text-sm leading-relaxed text-fg-muted">{settings.maintenanceMessage}</p>
        {countdown ? (
          <div className="mt-5 rounded-lg border border-brand/30 bg-brand/10 px-4 py-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-brand-soft">Auto reopen in</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">{countdown}</p>
          </div>
        ) : null}
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-soft"
        >
          <MessageCircle className="h-4 w-4" />
          Ask on WhatsApp
        </a>
        <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">
          NOIZY CHEAT · Sri Lanka
        </p>
        {showProductLinks ? <MaintenanceProductLinks /> : null}
      </div>
    </div>
  );
}

export function FreePanels({ settings }: { settings: StoreSettings }) {
  const panels = [...settings.freePanels].sort((a, b) => a.sort - b.sort);
  if (!panels.length) return null;
  const platformLabel = { android: "Android", ios: "iOS", both: "Android + iOS" } as const;

  return (
    <section id="free" className="scroll-mt-24 border-t border-line py-16 sm:py-20">
      <div className="container">
        <div className="kicker">{settings.freePanelsKicker || "> Free downloads"}</div>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{settings.freePanelsTitle || "Free panels"}</h2>
          <p className="max-w-md text-sm text-fg-muted">{settings.freePanelsBody}</p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {panels.map(panel => {
            const img = safeSrc(panel.imageUrl);
            return (
              <article key={panel.id} className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition hover:border-brand/50">
                <ProductImage src={panel.imageUrl} alt={panel.name} className="h-40 w-full object-cover" platform={panel.platform === "both" ? "iOS • Android" : panel.platform === "ios" ? "iOS" : "Android"} />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted">
                    <span className="rounded-full border border-ok/40 bg-ok/10 px-2 py-0.5 text-ok">Free</span>
                    <span>{platformLabel[panel.platform]}</span>
                    {panel.version ? <span>· {panel.version}</span> : null}
                    {panel.size ? <span>· {panel.size}</span> : null}
                  </div>
                  <h3 className="mt-3 font-display text-lg font-semibold text-white">{panel.name}</h3>
                  {panel.description ? <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">{panel.description}</p> : <div className="flex-1" />}
                  <a href={panel.downloadUrl} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-soft">
                    <Download className="h-4 w-4" /> Download free
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
