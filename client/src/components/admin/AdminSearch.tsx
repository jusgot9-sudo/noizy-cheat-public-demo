import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, Package, Search, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { hasFullAccess, type AdminRole } from "@shared/store";
import type { AdminSection } from "./AdminShell";

type Target = { id: AdminSection; label: string; keywords: string; ownerOnly?: boolean; staffAllowed?: boolean };

/** Every admin section with extra words people may type to find it. */
const TARGETS: Target[] = [
  { id: "overview", label: "Overview", keywords: "dashboard stats home live paused switches" },
  { id: "products", label: "Panels", keywords: "products panel add edit hide delete photo package price duration" },
  { id: "prices", label: "Price list", keywords: "prices lkr cost table" },
  { id: "home", label: "Home page", keywords: "hero tagline announcement logo benefits banner" },
  { id: "ai", label: "AI copy desk", keywords: "ai write text generate copy" },
  { id: "reviews", label: "Reviews", keywords: "review stars video buyer" },
  { id: "faq", label: "FAQ", keywords: "faq question answer help" },
  { id: "orders", label: "Orders", keywords: "order orders status new contacted done", staffAllowed: true },
  { id: "messages", label: "Messages", keywords: "message chat support reply ticket customer", staffAllowed: true },
  { id: "freepanels", label: "Free panels", keywords: "free download apk ios" },
  { id: "maintenance", label: "Maintenance", keywords: "maintenance pause close store message" },
  { id: "settings", label: "Settings", keywords: "settings whatsapp telegram footer backup export restore" },
  { id: "seo", label: "SEO", keywords: "seo google search meta title description" },
  { id: "wallet", label: "Wallet", keywords: "wallet topup payment bank balance" },
  { id: "customers", label: "Customer recovery", keywords: "customers accounts password reset ban recovery email" },
  { id: "security", label: "Security", keywords: "security attack protection audit scan bans monitoring" },
  { id: "access", label: "Account / Access", keywords: "access admin staff roles owner approve accounts", ownerOnly: true },
  { id: "manual", label: "User manual", keywords: "manual guide help how to tutorial", staffAllowed: true },
];

const norm = (v: unknown) => String(v ?? "").toLowerCase();

export function AdminSearch({ role, onSection }: { role: AdminRole; onSection: (s: AdminSection) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const isStaff = role === "staff";
  const term = norm(q).trim();

  const products = trpc.admin.products.list.useQuery(undefined, { enabled: open && !isStaff, staleTime: 30_000 });
  const orders = trpc.admin.orders.list.useQuery(undefined, { enabled: open, staleTime: 30_000 });

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 30);
    else setQ("");
  }, [open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sections = useMemo(() => {
    const allowed = TARGETS.filter(t => (isStaff ? t.staffAllowed : t.ownerOnly ? hasFullAccess(role) : true));
    if (!term) return allowed.slice(0, 8);
    return allowed.filter(t => norm(t.label).includes(term) || t.keywords.includes(term));
  }, [term, role, isStaff]);

  const panelHits = useMemo(() => {
    if (!term || !products.data) return [];
    return products.data
      .filter(p => [p.name, p.tag, p.compatibility, p.description].some(v => norm(v).includes(term)))
      .slice(0, 6);
  }, [term, products.data]);

  const orderHits = useMemo(() => {
    if (!term || !orders.data) return [];
    return orders.data
      .filter(o => [o.productName, o.packageLabel, o.status, o.id].some(v => norm(v).includes(term)))
      .slice(0, 6);
  }, [term, orders.data]);

  function go(section: AdminSection) {
    onSection(section);
    setOpen(false);
  }

  const none = term && !sections.length && !panelHits.length && !orderHits.length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid h-9 w-9 place-items-center rounded-md border border-line bg-surface text-white transition hover:border-brand/50"
        aria-label="Search admin"
        title="Search (Ctrl+K)"
      >
        <Search className="h-4 w-4" />
      </button>

      {open ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/80 px-3 pt-16 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-3 shadow-2xl" onClick={e => e.stopPropagation()} role="dialog" aria-label="Search admin">
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3">
              <Search className="h-4 w-4 flex-none text-fg-muted" />
              <input
                ref={input}
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="Search sections, panels, orders…"
                className="h-11 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-fg-muted"
              />
              <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded text-fg-muted hover:text-white" aria-label="Close search">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto pr-1">
              {sections.length ? (
                <div>
                  <p className="px-1 pb-1 font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">Sections</p>
                  {sections.map(t => (
                    <button key={t.id} type="button" onClick={() => go(t.id)} className="flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm text-white transition hover:bg-raised">
                      {t.label}
                    </button>
                  ))}
                </div>
              ) : null}

              {panelHits.length ? (
                <div>
                  <p className="px-1 pb-1 font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">Panels</p>
                  {panelHits.map(p => (
                    <button key={p.id} type="button" onClick={() => go("products")} className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm text-white transition hover:bg-raised">
                      <Package className="h-4 w-4 flex-none text-brand" />
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="flex-none font-mono text-[9px] uppercase text-fg-muted">{p.hidden ? "hidden" : p.availability ?? "online"}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {orderHits.length ? (
                <div>
                  <p className="px-1 pb-1 font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">Orders</p>
                  {orderHits.map(o => (
                    <button key={o.id} type="button" onClick={() => go("orders")} className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm text-white transition hover:bg-raised">
                      <ClipboardList className="h-4 w-4 flex-none text-brand" />
                      <span className="min-w-0 flex-1 truncate">{o.productName} — {o.packageLabel}</span>
                      <span className="flex-none font-mono text-[9px] uppercase text-fg-muted">{o.status}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {none ? <p className="px-2 py-6 text-center text-sm text-fg-muted">No results for “{q}”.</p> : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
