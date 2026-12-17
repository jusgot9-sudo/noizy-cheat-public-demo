import { useEffect, useState } from "react";
import {
  BookOpen,
  Bell,
  ClipboardList,
  ExternalLink,
  Gift,
  KeyRound,
  HelpCircle,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Power,
  Search,
  Wallet,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { hasFullAccess, type AdminRole } from "@shared/store";
import { Link } from "wouter";
import { safeSrc } from "@/lib/format";
import { AdminSearch } from "./AdminSearch";
import { AdminBackdrop, AdminIntro } from "./ui";

export type AdminSection =
  | "overview"
  | "products"
  | "prices"
  | "home"
  | "ai"
  | "reviews"
  | "faq"
  | "orders"
  | "messages"
  | "freepanels"
  | "manual"
  | "maintenance"
  | "settings"
  | "seo"
  | "wallet"
  | "customers"
  | "security"
  | "access";

const items: { id: AdminSection; label: string; icon: typeof LayoutDashboard; ownerOnly?: boolean; staffAllowed?: boolean }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "products", label: "Panels", icon: Package },
  { id: "prices", label: "Price list", icon: ClipboardList },
  { id: "home", label: "Home page", icon: House },
  { id: "ai", label: "AI copy desk", icon: Sparkles },
  { id: "reviews", label: "Reviews", icon: Star },
  { id: "faq", label: "FAQ", icon: HelpCircle },
  { id: "orders", label: "Orders", icon: ClipboardList, staffAllowed: true },
  { id: "messages", label: "Messages", icon: MessageSquare, staffAllowed: true },
  { id: "freepanels", label: "Free panels", icon: Gift },
  { id: "maintenance", label: "Maintenance", icon: Power },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "seo", label: "SEO", icon: Search },
  { id: "wallet", label: "Wallet", icon: Wallet },
  { id: "customers", label: "Customer recovery", icon: KeyRound },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "access", label: "Account / Access", icon: Users, ownerOnly: true },
  { id: "manual", label: "User manual", icon: BookOpen, staffAllowed: true },
];

const titles: Record<AdminSection, string> = {
  overview: "Overview",
  products: "Panels",
  prices: "Price list",
  home: "Home page",
  ai: "AI copy desk",
  reviews: "Reviews",
  faq: "FAQ",
  orders: "Orders",
  messages: "Messages",
  freepanels: "Free panels",
  manual: "User manual",
  maintenance: "Maintenance",
  settings: "Settings",
  seo: "SEO",
  wallet: "Wallet",
  customers: "Customer recovery",
  security: "Security center",
  access: "Account / Access",
};

export function AdminShell({
  role,
  email,
  name,
  section,
  onSection,
  newOrders,
  live,
  logoUrl,
  children,
}: {
  role: AdminRole;
  email: string;
  name: string;
  section: AdminSection;
  onSection: (section: AdminSection) => void;
  newOrders: number;
  live: boolean;
  logoUrl: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const fallbackLogo = "/assets/noizy-logo.jpg";
  const requestedLogo = safeSrc(logoUrl);
  const [logo, setLogo] = useState(requestedLogo || fallbackLogo);
  const logout = trpc.auth.logout.useMutation();
  useEffect(() => {
    setLogo(requestedLogo || fallbackLogo);
    setLogoFailed(false);
  }, [requestedLogo]);

  const visibleItems = items.filter(item => {
    if (role === "staff") return item.staffAllowed;
    if (item.ownerOnly) return hasFullAccess(role);
    return true;
  });

  const roleLabel = role === "owner" ? "Owner" : role === "developer" ? "Developer" : role === "admin" ? "Admin" : "Staff";

  async function signOut() {
    await logout.mutateAsync();
    window.location.href = "/admin2010";
  }

  return (
    <div className="cyber-grid relative min-h-screen">
      <AdminBackdrop />
      <AdminIntro
        logo={
          logoFailed ? (
            <span className="grid h-24 w-24 place-items-center rounded-3xl border border-brand/50 bg-black font-display text-4xl font-bold text-brand shadow-[0_0_60px_rgb(var(--brand-rgb)/0.6)]">N</span>
          ) : (
            <img src={logo} alt="" className="h-24 w-24 rounded-3xl border border-brand/50 object-cover shadow-[0_0_60px_rgb(var(--brand-rgb)/0.6)]" />
          )
        }
      />
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-[#05020c]/80 backdrop-blur-sm lg:hidden"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        className={`admin-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line transition-transform duration-300 ease-out lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <Link href="/admin2010" className="flex items-center gap-2.5">
            <span className="admin-logo-tile h-10 w-10 flex-none">
              {logoFailed ? (
                <span className="grid h-full w-full place-items-center bg-black font-display text-sm font-bold text-brand">N</span>
              ) : (
                <img src={logo} alt="NOIZY CHEAT logo" onError={() => {
                  if (logo !== fallbackLogo) setLogo(fallbackLogo);
                  else setLogoFailed(true);
                }} className="h-full w-full bg-black object-cover" />
              )}
            </span>
            <span>
              <span className="block font-display text-[13px] font-bold leading-none tracking-[0.12em] text-white">
                NOIZY <span className="text-brand">CHEAT</span>
              </span>
              <span className="mt-1 block font-mono text-[8px] uppercase tracking-[0.18em] text-fg-muted">
                Admin control
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid h-8 w-8 place-items-center rounded text-fg-muted hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Admin sections">
          <p className="px-3 pb-2 pt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">
            {role === "staff" ? "Orders" : "Manage store"}
          </p>
          {visibleItems.map(item => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSection(item.id);
                  setOpen(false);
                }}
                data-active={active}
                aria-current={active ? "page" : undefined}
                className={`admin-nav-item flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium ${
                  active ? "text-white" : "text-fg-muted"
                }`}
              >
                <Icon className="h-4 w-4 flex-none" />
                <span className="flex-1">{item.label}</span>
                {item.id === "orders" && newOrders > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                      active ? "bg-black/30 text-white" : "bg-brand text-white"
                    }`}
                  >
                    {newOrders}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-line p-3">
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">{name || email}</p>
              <p className="truncate font-mono text-[9px] text-fg-muted">{email}</p>
            </div>
            <span className="flex-none rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-brand-soft">
              {roleLabel}
            </span>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-9 items-center gap-2 rounded-md px-2 text-xs text-fg-muted transition hover:bg-raised hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View store
          </a>
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-xs text-fg-muted transition hover:bg-raised hover:text-brand"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="relative z-10 lg:pl-64">
        <header className="admin-header sticky top-0 z-30 flex h-16 items-center justify-between gap-3 px-3 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="admin-logo-tile h-10 w-10 flex-none lg:hidden">
              {logoFailed ? (
                <span className="grid h-full w-full place-items-center bg-black font-display text-sm font-bold text-brand">N</span>
              ) : (
                <img src={logo} alt="" className="h-full w-full bg-black object-cover" />
              )}
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-fg-muted">Admin</p>
              <p className="truncate font-display text-[15px] font-bold text-white">{titles[section]}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AdminSearch role={role} onSection={onSection} />
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] sm:inline-flex ${
                live
                  ? "border-ok/40 bg-ok/10 text-ok shadow-[0_0_18px_rgb(87_217_143/0.18)]"
                  : "border-brand/40 bg-brand/10 text-brand-soft"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${live ? "animate-pulse bg-ok" : "bg-brand"}`} />
              {live ? "Store live" : "Store paused"}
            </span>
            <button type="button" onClick={() => onSection("orders")} className="admin-icon-btn" aria-label={newOrders > 0 ? `${newOrders} new orders` : "Orders"}>
              <Bell className="h-[18px] w-[18px]" />
              {newOrders > 0 ? <span className="admin-badge">{newOrders > 99 ? "99+" : newOrders}</span> : null}
            </button>
            {role !== "staff" ? (
              <button type="button" onClick={() => onSection("settings")} className="admin-icon-btn hidden sm:grid" aria-label="Settings">
                <Settings className="h-[18px] w-[18px]" />
              </button>
            ) : null}
            <a href="/" target="_blank" rel="noopener noreferrer" className="admin-icon-btn hidden sm:grid" aria-label="View store">
              <ExternalLink className="h-[18px] w-[18px]" />
            </a>
            <button type="button" onClick={() => setOpen(true)} className="admin-icon-btn lg:hidden" aria-label="Open sidebar">
              <Menu className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
