import {
  ArrowRight,
  BarChart3,
  Crown,
  UserRound,
  ClipboardList,
  EyeOff,
  Gift,
  HelpCircle,
  LayoutTemplate,
  LoaderCircle,
  Megaphone,
  MessageCircle,
  Package,
  Power,
  Radio,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Star,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { lkr, timeAgo } from "@/lib/format";
import type { StoreSettings } from "@shared/store";
import { AdminSectionHeader, ControlRow, CountUp, EmptyState, StatusBadge, Switch, cardClass } from "./ui";
import type { AdminSection } from "./AdminShell";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function Overview({
  onNavigate,
  active = true,
  name = "",
  roleLabel = "Admin",
}: {
  onNavigate: (section: AdminSection) => void;
  active?: boolean;
  name?: string;
  roleLabel?: string;
}) {
  const query = trpc.admin.overview.useQuery(undefined, { enabled: active, refetchOnWindowFocus: true });
  const settingsQuery = trpc.admin.settings.get.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const updateSettings = trpc.admin.settings.patch.useMutation();

  if (query.isLoading) {
    return <p className="text-sm text-fg-muted">Loading dashboard…</p>;
  }
  if (query.isError || !query.data) {
    return <EmptyState title="Could not load the dashboard" body="Reload the page and try again." />;
  }
  if (settingsQuery.isError || !settingsQuery.data) {
    return <EmptyState title="Store settings could not be loaded" body="The dashboard is available, but store controls are unavailable until settings can be verified." />;
  }

  const { stats, recentOrders, maintenance } = query.data;
  const settings = settingsQuery.data;

  async function setFlag<K extends keyof StoreSettings>(key: K, value: StoreSettings[K], label: string, extra: Partial<StoreSettings> = {}) {
    if (!settings) return;
    try {
      await updateSettings.mutateAsync({ [key]: value, ...extra } as Record<string, unknown>);
      toast.success(`${label} turned ${value ? "on" : "off"}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the store");
    } finally {
      // Always re-read the server's value so the switch shows what was really saved.
      await Promise.all([
        utils.admin.settings.get.invalidate(),
        utils.store.get.invalidate(),
        utils.admin.overview.invalidate(),
      ]);
    }
  }

  const pct = (part: number) => (stats.total > 0 ? Math.max(4, Math.min(100, Math.round((part / stats.total) * 100))) : 4);
  const cards = [
    { label: "Total panels", value: stats.total, icon: Package, hint: "In the catalog", color: "#22c55e", bar: stats.total > 0 ? 100 : 4 },
    { label: "Live now", value: stats.live, icon: Radio, hint: "Visible in the store", color: "#d946ef", bar: pct(stats.live) },
    { label: "Hidden", value: stats.hidden, icon: EyeOff, hint: "Not shown to buyers", color: "#f59e0b", bar: pct(stats.hidden) },
    { label: "New orders", value: stats.newOrders, icon: ShoppingBag, hint: "WhatsApp taps", color: "#f43f5e", bar: Math.max(4, Math.min(100, stats.newOrders * 10)) },
  ];

  return (
    <div>
      <div className="admin-hero mb-4">
        <div className="relative z-[1] flex items-center gap-3.5">
          <span className="admin-avatar">
            <UserRound className="h-7 w-7 text-white" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/75">{greeting()}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-2xl font-bold text-white">{name || "Admin"}</h2>
              <span className="admin-chip">{roleLabel}</span>
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 sm:inline-flex">
            <Crown className="h-4 w-4 text-amber-300" />
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white">{maintenance ? "Paused" : "Store live"}</span>
          </span>
        </div>
        <div className="admin-hero-inner mt-4 flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/25 bg-white/10 text-emerald-200">
              <Radio className="h-5 w-5" />
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/80">Live panels</span>
          </div>
          <p className="font-display text-3xl font-bold text-emerald-300 sm:text-4xl">
            <CountUp value={stats.live} />
            <span className="ml-1 text-lg font-semibold text-white/60">/ {stats.total}</span>
          </p>
        </div>
      </div>

      <AdminSectionHeader
        title="Overview"
        description="Full control of your store. Flip any switch and it goes live on the storefront immediately."
        action={
          <button type="button" onClick={() => onNavigate("products")} className="inline-flex min-h-10 items-center gap-2 rounded-md bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-soft">
            <Package className="h-4 w-4" />
            Manage panels
          </button>
        }
      />

      {settings ? (
        <section className="relative mb-4 overflow-hidden rounded-xl border border-brand/25 bg-deep p-4 shadow-[0_0_60px_rgb(var(--brand-rgb)/0.06)] sm:p-5">
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-brand/10 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="kicker text-brand">Control center</div>
              <h2 className="mt-1 font-display text-xl font-bold text-white">Store controls</h2>
              <p className="mt-1 max-w-xl text-xs text-fg-muted">
                Every switch is live. Turn a section off and it disappears from the storefront instantly.
              </p>
            </div>
            <div
              className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
                maintenance ? "border-brand/40 bg-brand/10" : "border-ok/35 bg-ok/[0.07]"
              }`}
            >
              <span className={`relative flex h-2.5 w-2.5 ${maintenance ? "" : "animate-pulse"}`}>
                <span
                  className={`absolute inline-flex h-full w-full rounded-full ${
                    maintenance ? "bg-brand" : "bg-ok"
                  }`}
                />
              </span>
              <div>
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-fg-muted">Store status</p>
                <p className={`font-display text-sm font-bold ${maintenance ? "text-brand-soft" : "text-ok"}`}>
                  {maintenance ? "PAUSED" : "LIVE"}
                </p>
              </div>
              <Switch
                checked={!maintenance}
                onChange={live => setFlag("maintenance", !live, "Storefront", { maintenanceUntil: "" })}
                disabled={updateSettings.isPending}
                label="Storefront live"
              />
            </div>
          </div>

          <div className="relative mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <ControlRow
              icon={Power}
              title="Storefront"
              description="Pause the whole store"
              checked={!maintenance}
              onChange={live => setFlag("maintenance", !live, "Storefront", { maintenanceUntil: "" })}
              disabled={updateSettings.isPending}
              onLabel="Live"
              offLabel="Paused"
              compact
            />
            <ControlRow
              icon={Megaphone}
              title="Announcement"
              description="Red strip under the ticker"
              checked={settings.announcementOn}
              onChange={value => setFlag("announcementOn", value, "Announcement")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={Wallet}
              title="Wallet Coming Soon"
              description="Show or hide the wallet notice on the storefront"
              checked={settings.walletComingSoon}
              onChange={value => setFlag("walletComingSoon", value, "Wallet Coming Soon")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={Package}
              title="Panel catalog"
              description="The main product grid"
              checked={settings.showCatalog}
              onChange={value => setFlag("showCatalog", value, "Panel catalog")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={LayoutTemplate}
              title="Hero section"
              description="Big headline and terminal card"
              checked={settings.showHero}
              onChange={value => setFlag("showHero", value, "Hero section")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={BarChart3}
              title="Hero stats"
              description="Live panels / platforms row"
              checked={settings.showHeroStats}
              onChange={value => setFlag("showHeroStats", value, "Hero stats")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={Radio}
              title="Brand ticker"
              description="Scrolling red top strip"
              checked={settings.showTicker}
              onChange={value => setFlag("showTicker", value, "Brand ticker")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={Sparkles}
              title="Why us cards"
              description="Benefits under the catalog"
              checked={settings.showBenefits}
              onChange={value => setFlag("showBenefits", value, "Why us cards")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={Star}
              title="Buyer reviews"
              description="Star reviews section"
              checked={settings.showReviews}
              onChange={value => setFlag("showReviews", value, "Buyer reviews")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={HelpCircle}
              title="FAQ section"
              description="Questions and answers"
              checked={settings.showFaq}
              onChange={value => setFlag("showFaq", value, "FAQ section")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={MessageCircle}
              title="Contact section"
              description="WhatsApp and Telegram cards"
              checked={settings.showContact}
              onChange={value => setFlag("showContact", value, "Contact section")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={MessageCircle}
              title="WhatsApp bubble"
              description="Floating mobile chat button"
              checked={settings.showFloatWhatsApp}
              onChange={value => setFlag("showFloatWhatsApp", value, "WhatsApp bubble")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={Snowflake}
              title="Snowfall"
              description="Falling festive layer"
              checked={settings.showSnow}
              onChange={value => setFlag("showSnow", value, "Snowfall")}
              disabled={updateSettings.isPending}
              compact
            />
            <ControlRow
              icon={Gift}
              title="Santa flight"
              description="Always shown on the home page"
              checked={true}
              onChange={() => undefined}
              disabled
              compact
            />
            <ControlRow
              icon={LoaderCircle}
              title="Logo loader"
              description="Splash screen on entry"
              checked={settings.showLoader}
              onChange={value => setFlag("showLoader", value, "Logo loader")}
              disabled={updateSettings.isPending}
              compact
            />
          </div>
        </section>
      ) : null}

      <div className="admin-stagger grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(card => {
          const Icon = card.icon;
          return (
            <article key={card.label} className="admin-tile" style={{ "--tile": card.color } as React.CSSProperties}>
              <div className="flex items-center gap-3">
                <span className="admin-tile-icon">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted">{card.label}</span>
              </div>
              <strong className="mt-3 block font-display text-4xl font-bold text-white">
                <CountUp value={card.value} />
              </strong>
              <span className="mt-0.5 block text-[11px] text-fg-muted">{card.hint}</span>
              <div className="admin-bar mt-3">
                <span style={{ width: `${card.bar}%` }} />
              </div>
            </article>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_0.7fr]">
        <section className={`${cardClass} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-brand" />
              <h2 className="font-display text-sm font-semibold text-white">Recent orders</h2>
            </div>
            <button type="button" onClick={() => onNavigate("orders")} className="inline-flex items-center gap-1 text-xs text-fg-muted transition hover:text-white">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentOrders.length ? (
            <ul className="divide-y divide-line">
              {recentOrders.map(order => (
                <li key={order.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-white">
                      {order.productName} <span className="text-fg-muted">· {order.packageLabel}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-fg-muted">{timeAgo(order.createdAt)}</p>
                  </div>
                  <div className="flex flex-none items-center gap-3">
                    <span className="text-sm font-semibold text-white">{lkr(order.price)}</span>
                    <StatusBadge tone={order.status === "new" ? "brand" : order.status === "done" ? "ok" : "muted"}>
                      {order.status}
                    </StatusBadge>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-10 text-center text-sm text-fg-muted">
              No orders yet. They appear here when customers tap a buy button.
            </div>
          )}
        </section>

        <section className={`${cardClass} p-5`}>
          <h2 className="font-display text-sm font-semibold text-white">Store status</h2>
          <div className="mt-4 flex items-center justify-between rounded-md border border-line bg-black/40 px-3 py-2.5">
            <span className="text-xs text-fg-muted">Storefront</span>
            <StatusBadge tone={maintenance ? "brand" : "ok"}>{maintenance ? "Paused" : "Open"}</StatusBadge>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-fg-muted">
            {maintenance
              ? "Visitors see your maintenance message instead of the catalog."
              : "Visitors can browse the catalog and order on WhatsApp."}
          </p>

          <div className="mt-5 space-y-2">
            <button type="button" onClick={() => onNavigate("home")} className="flex min-h-10 w-full items-center justify-between rounded-md border border-line px-3 text-xs text-white transition hover:border-brand/50">
              Edit home page <ArrowRight className="h-3.5 w-3.5 text-fg-muted" />
            </button>
            <button type="button" onClick={() => onNavigate("settings")} className="flex min-h-10 w-full items-center justify-between rounded-md border border-line px-3 text-xs text-white transition hover:border-brand/50">
              Store settings <ArrowRight className="h-3.5 w-3.5 text-fg-muted" />
            </button>
            <a href="/" target="_blank" rel="noopener noreferrer" className="flex min-h-10 w-full items-center justify-between rounded-md border border-line px-3 text-xs text-white transition hover:border-brand/50">
              Open storefront <ArrowRight className="h-3.5 w-3.5 text-fg-muted" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
