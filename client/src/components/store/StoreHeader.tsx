import { useState } from "react";
import { ArrowUpRight, Menu, MessageCircle, UserRound, X } from "lucide-react";
import type { StoreSettings } from "@shared/store";
import { waLink } from "@/lib/format";
import { Brand } from "./Brand";

export function StoreHeader({ settings }: { settings: StoreSettings }) {
  const [open, setOpen] = useState(false);
  const wa = waLink(settings.whatsapp, `Hello ${settings.storeName}, I need help choosing a panel.`);
  const links = [
    settings.showCatalog ? { href: "#panels", label: "Panels" } : null,
    settings.showBenefits ? { href: "#why", label: "Why us" } : null,
    settings.showReviews ? { href: "#reviews", label: "Reviews" } : null,
    settings.showFaq ? { href: "#faq", label: "FAQ" } : null,
    settings.showContact ? { href: "#contact", label: "Contact" } : null,
  ].filter((link): link is { href: string; label: string } => link !== null);

  return (
    <header className="store-header sticky top-0 z-40 border-b border-line bg-black/90 backdrop-blur-xl">
      <div className="container flex h-[74px] items-center justify-between gap-4">
        <Brand logoUrl={settings.logoUrl} storeName={settings.storeName} tagline={settings.tagline} />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {links.map(link => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-2 text-sm text-fg-muted transition hover:bg-raised hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a href="/account" aria-label="Account and support" className="grid h-10 w-10 place-items-center rounded-md border border-line text-white transition hover:border-brand/60"><UserRound className="h-4 w-4" /></a>
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with us on WhatsApp to order or ask a question"
            className="inline-flex items-center gap-2 rounded-md bg-brand px-3.5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(168,85,247,0.28)] transition hover:bg-brand-soft sm:px-4"
          >
            <MessageCircle className="h-4 w-4" />
            <span className="hidden sm:inline">WhatsApp</span>
            <ArrowUpRight className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => setOpen(v => !v)}
            className="grid h-10 w-10 place-items-center rounded-md border border-line text-white transition hover:border-brand/60 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <nav className="store-mobile-nav border-t border-line bg-black lg:hidden" aria-label="Mobile navigation">
          <div className="container grid gap-1 py-3">
            {links.map(link => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-md px-3 text-sm text-fg-muted transition hover:bg-raised hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
