import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { AdminGate, AdminLoading, AdminNotApproved } from "@/components/admin/AdminGate";
import { CustomersAdmin } from "@/components/admin/CustomersAdmin";
import { hasFullAccess } from "@shared/store";
import { AdminShell, type AdminSection } from "@/components/admin/AdminShell";
import { Overview } from "@/components/admin/Overview";
import { ProductsAdmin } from "@/components/admin/ProductsAdmin";
import { PriceListAdmin } from "@/components/admin/PriceListAdmin";
import { HomeAdmin } from "@/components/admin/HomeAdmin";
import { AICopyAdmin } from "@/components/admin/AICopyAdmin";
import { FaqAdmin, ReviewsAdmin } from "@/components/admin/ContentAdmin";
import { OrdersAdmin } from "@/components/admin/OrdersAdmin";
import { MessagesAdmin } from "@/components/admin/MessagesAdmin";
import { SettingsAdmin } from "@/components/admin/SettingsAdmin";
import { AccessAdmin } from "@/components/admin/AccessAdmin";
import { storeIsPaused } from "@shared/store";
import { MaintenanceAdmin } from "@/components/admin/MaintenanceAdmin";
import { FreePanelsAdmin } from "@/components/admin/FreePanelsAdmin";
import { ManualAdmin } from "@/components/admin/ManualAdmin";
import { SeoAdmin } from "@/components/admin/SeoAdmin";
import { WalletAdmin } from "@/components/admin/WalletAdmin";
import { SecurityAdmin } from "@/components/admin/SecurityAdmin";

const ADMIN_SECTION_KEY = "noizy-admin-section-v1";
const ADMIN_SECTIONS: AdminSection[] = ["overview", "products", "prices", "home", "ai", "reviews", "faq", "orders", "messages", "freepanels", "maintenance", "settings", "seo", "wallet", "customers", "security", "access", "manual"];
function readAdminSection(): AdminSection {
  try {
    const saved = window.sessionStorage.getItem(ADMIN_SECTION_KEY);
    return ADMIN_SECTIONS.includes(saved as AdminSection) ? saved as AdminSection : "overview";
  } catch {
    return "overview";
  }
}
function writeAdminSection(section: AdminSection) {
  try { window.sessionStorage.setItem(ADMIN_SECTION_KEY, section); } catch { /* optional preference */ }
}

export default function Admin() {
  const status = trpc.admin.status.useQuery(undefined, { retry: false, refetchOnWindowFocus: true });
  const store = trpc.store.get.useQuery(undefined, { staleTime: 0, refetchInterval: 15_000, refetchOnWindowFocus: true });
  const overview = trpc.admin.overview.useQuery(undefined, {
    enabled: Boolean(status.data?.approved),
    refetchInterval: 15_000,
  });
  const [section, setSection] = useState<AdminSection>(() =>
    typeof window !== "undefined" ? readAdminSection() : "overview"
  );

  const role = status.data?.role ?? null;

  useEffect(() => {
    document.title = "Admin — NOIZY CHEAT";
  }, []);

  // Violet admin theme: scoped to <html> so dialogs/selects/toasts (portals) are themed too,
  // and removed again when leaving the admin so the storefront keeps its own look.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("admin-theme");
    const meta = document.querySelector('meta[name="theme-color"]');
    const previous = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", "#07030f");
    return () => {
      root.classList.remove("admin-theme");
      if (meta && previous !== null) meta.setAttribute("content", previous);
    };
  }, []);

  useEffect(() => {
    if (role === "staff" && section !== "orders" && section !== "messages" && section !== "manual") setSection("orders");
    if (role && !hasFullAccess(role) && section === "access") setSection("overview");
  }, [role, section]);

  useEffect(() => {
    writeAdminSection(section);
  }, [section]);

  if (status.isLoading) {
    return <AdminLoading />;
  }

  if (status.isError) {
    return (
      <div className="grid min-h-screen place-items-center bg-ink px-4 text-fg">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="font-display text-2xl font-bold text-white">We couldn’t verify admin access</h1>
          <p className="mt-3 text-sm leading-relaxed text-fg-muted">The secure access check did not complete. Check your connection and try again. No changes have been made to your account.</p>
          <button type="button" onClick={() => void status.refetch()} disabled={status.isFetching} className="mt-5 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {status.isFetching ? "Checking…" : "Retry verification"}
          </button>
        </div>
      </div>
    );
  }

  const logoUrl = store.data?.settings.logoUrl ?? "";
  const storeName = store.data?.settings.storeName ?? "NOIZY CHEAT";

  if (!status.data?.signedIn) {
    return <AdminGate logoUrl={logoUrl} storeName={storeName} />;
  }

  if (!status.data.approved || !role) {
    return <AdminNotApproved email={status.data.email} logoUrl={logoUrl} storeName={storeName} />;
  }

  const newOrders = overview.data?.stats.newOrders ?? 0;

  return (
    <AdminShell
      role={role}
      email={status.data.email}
      name={status.data.name}
      section={section}
      onSection={setSection}
      newOrders={newOrders}
      live={!store.data || !storeIsPaused(store.data)}
      logoUrl={logoUrl}
    >
      {role !== "staff" ? (
        <>
          <section hidden={section !== "overview"}><Overview onNavigate={setSection} active={section === "overview"} name={status.data.name || status.data.email} roleLabel={role === "owner" ? "Owner" : role === "developer" ? "Developer" : "Admin"} /></section>
          <section hidden={section !== "products"}><ProductsAdmin active={section === "products"} /></section>
          <section hidden={section !== "prices"}><PriceListAdmin active={section === "prices"} /></section>
          <section hidden={section !== "home"}><HomeAdmin active={section === "home"} /></section>
          <section hidden={section !== "ai"}><AICopyAdmin active={section === "ai"} /></section>
          <section hidden={section !== "reviews"}><ReviewsAdmin active={section === "reviews"} /></section>
          <section hidden={section !== "faq"}><FaqAdmin active={section === "faq"} /></section>
          <section hidden={section !== "orders"}><OrdersAdmin role={role} active={section === "orders"} /></section>
          <section hidden={section !== "messages"}><MessagesAdmin role={role} active={section === "messages"} /></section>
          <section hidden={section !== "freepanels"}><FreePanelsAdmin active={section === "freepanels"} /></section>
          <section hidden={section !== "maintenance"}><MaintenanceAdmin active={section === "maintenance"} /></section>
          <section hidden={section !== "settings"}><SettingsAdmin role={role} active={section === "settings"} /></section>
          <section hidden={section !== "seo"}><SeoAdmin active={section === "seo"} /></section>
          <section hidden={section !== "wallet"}><WalletAdmin active={section === "wallet"} /></section>
          <section hidden={section !== "manual"}><ManualAdmin role={role} /></section>
          <section hidden={section !== "customers"}><CustomersAdmin active={section === "customers"} /></section>
          <section hidden={section !== "security"}><SecurityAdmin active={section === "security"} /></section>
          {hasFullAccess(role) ? <section hidden={section !== "access"}><AccessAdmin active={section === "access"} /></section> : null}
        </>
      ) : (
        <>
          <section hidden={section !== "orders"}><OrdersAdmin role={role} active={section === "orders"} /></section>
          <section hidden={section !== "messages"}><MessagesAdmin role={role} active={section === "messages"} /></section>
          <section hidden={section !== "manual"}><ManualAdmin role={role} /></section>
        </>
      )}
    </AdminShell>
  );
}
