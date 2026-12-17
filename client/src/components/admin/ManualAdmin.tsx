import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, ChevronDown, ClipboardList, Gift, House, LayoutDashboard, Lightbulb, MessageSquare, Package, Power, Search, Settings, ShieldCheck, Sparkles, Star, HelpCircle, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AdminRole } from "@shared/store";
import { AdminSectionHeader, EmptyState, StatusBadge, cardClass, inputClass } from "./ui";

type Topic = {
  id: string;
  icon: LucideIcon;
  title: string;
  summary: string;
  roles: AdminRole[];
  steps: string[];
  tips?: string[];
  warning?: string;
};

const ALL: AdminRole[] = ["owner", "developer", "admin", "staff"];
const MANAGERS: AdminRole[] = ["owner", "developer", "admin"];

const TOPICS: Topic[] = [
  {
    id: "start", icon: ShieldCheck, title: "Signing in & roles", roles: ALL,
    summary: "How to open the private admin panel and what each role can do.",
    steps: [
      "Open the private admin address (/admin2010). It is never linked on the public site.",
      "Sign in with the account the owner approved under Account / Access.",
      "Owner: everything, including accounts and backup restore. Admin: everything except accounts and restore. Staff: Orders and Messages only (view/reply).",
      "Use the side menu to move between sections. On a phone, tap the menu button at the top.",
    ],
    tips: ["Roles are enforced by the server — hiding a button is never the only protection."],
  },
  {
    id: "overview", icon: LayoutDashboard, title: "Overview & store controls", roles: MANAGERS,
    summary: "Live statistics and instant on/off switches for storefront sections.",
    steps: [
      "Top cards show total panels, live panels, hidden panels and new orders.",
      "Every switch saves the moment you tap it and shows a toast when the server confirms.",
      "If a save fails, the switch returns to the real saved value and an error message explains why.",
      "Switches control: Storefront live/paused, announcement bar, wallet notice, catalog, hero, hero stats, ticker, benefits, reviews, FAQ, contact, floating WhatsApp, snow, Santa and loader.",
    ],
    tips: ["Each switch changes only its own setting, so two admins can work at the same time without overwriting each other."],
  },
  {
    id: "panels", icon: Package, title: "Panels (products)", roles: MANAGERS,
    summary: "Create, edit, reorder, hide and delete the panels you sell.",
    steps: [
      "Tap Add panel. Enter name, tag, short description, compatible devices and detail text.",
      "Add a cover photo and an optional gallery (images are resized automatically).",
      "Add one or more packages — a duration label and a price in LKR.",
      "Set Availability: Online (can be bought), Maintenance (visible, buying paused) or Offline.",
      "Use Hidden to remove a panel from the public site without deleting it. Use the arrows to change order.",
      "Tap Save. The public catalog updates within seconds.",
    ],
    warning: "Delete is permanent. Prefer Hidden or Offline if you may sell the panel again.",
  },
  {
    id: "prices", icon: ClipboardList, title: "Price list", roles: MANAGERS,
    summary: "A quick table of every panel and package price.",
    steps: ["Open Price list to review all prices in one place.", "Use Panels to change a price — the list updates automatically."],
  },
  {
    id: "home", icon: House, title: "Home page", roles: MANAGERS,
    summary: "Hero text, announcement bar, logo, sounds and the “Why us” cards.",
    steps: [
      "Edit the headline, tagline and hero text. Upload or replace the logo.",
      "Type an announcement and turn the announcement switch on to show it under the ticker.",
      "Edit, add, reorder or remove benefit cards (maximum 12).",
      "Tap Save changes. Tap Discard to go back to the last saved version.",
    ],
    tips: ["Your unsaved edits are never forced onto the live site until you tap Save."],
  },
  {
    id: "free", icon: Gift, title: "Free panels (downloads)", roles: MANAGERS,
    summary: "Offer free panel downloads on the storefront.",
    steps: [
      "Open Free panels and tap Add free panel.",
      "Fill name, version, platform, size, description and the download link (must start with https://).",
      "Optionally upload a cover image. Use the arrows to reorder and the eye button to hide one.",
      "Tap Save. A “Free panels” section with Download buttons appears on the website.",
      "Use the section switch at the top to show or hide the whole section instantly.",
    ],
    tips: ["Use a direct link from Google Drive, MediaFire, Mega or GitHub Releases. Test the link before saving."],
  },
  {
    id: "reviews", icon: Star, title: "Reviews & FAQ", roles: MANAGERS,
    summary: "Customer reviews and frequently asked questions.",
    steps: ["Add a review with name, panel, stars and text, or add a FAQ with question and answer.", "Use Hidden to take an item off the site, the arrows to reorder, and Delete to remove it."],
  },
  {
    id: "orders", icon: ClipboardList, title: "Orders", roles: ALL,
    summary: "Track WhatsApp order taps through New → Contacted → Done.",
    steps: ["Open Orders to see recent order taps.", "Change a status after you contact the buyer and again when it is done.", "Use the filter to find orders by status. Owners and admins can delete old entries."],
  },
  {
    id: "messages", icon: MessageSquare, title: "Messages & support", roles: ALL,
    summary: "Customer tickets and replies.",
    steps: ["Open a conversation to read the full history.", "Type a reply and send. Close a ticket when solved; reopen it if the customer writes again."],
  },
  {
    id: "maintenance", icon: Power, title: "Maintenance mode & timer", roles: MANAGERS,
    summary: "Pause the whole store with an automatic reopen timer.",
    steps: [
      "Open Maintenance. The big status shows LIVE or UNDER MAINTENANCE.",
      "Edit the message visitors will see.",
      "Tap a preset (1, 5, 15, 30, 60 minutes, 3 hours, 24 hours) or type ANY number of minutes and tap Start timer.",
      "The countdown runs on the server. When it reaches zero the store reopens by itself — even if nobody has the page open.",
      "Tap “Turn maintenance OFF now” to reopen immediately, or “Turn ON without a timer” to stay paused until you decide.",
    ],
    tips: ["The admin panel stays reachable while the public site is paused.", "Maintenance is separate from a single panel’s Online / Maintenance / Offline status."],
  },
  {
    id: "settings", icon: Settings, title: "Settings & backups", roles: MANAGERS,
    summary: "Contact details, section texts, sounds, seasonal modes and backups.",
    steps: [
      "Update WhatsApp (digits only, e.g. 94767327969), Telegram, footer and support note.",
      "Edit the headings of each storefront section.",
      "Seasonal mode and sounds: set start/end times and upload audio if needed.",
      "Backup: tap Export to download a JSON file of all store content. Keep it somewhere safe.",
      "Restore (owner only) replaces panels, home content, reviews and FAQ with the file you choose.",
    ],
    warning: "Restoring a backup overwrites current content. Export a fresh backup first.",
  },
  {
    id: "ai", icon: Sparkles, title: "AI copy desk", roles: MANAGERS,
    summary: "Generate product descriptions in English, Sinhala or Tamil.",
    steps: ["Pick a panel, language and tone, add an optional brief, then Generate.", "Review the text, edit it, and copy it into the panel. Always check prices and facts yourself."],
  },
  {
    id: "access", icon: Users, title: "Account / Access (owner)", roles: ["owner"],
    summary: "Approve, change or disable admin accounts.",
    steps: ["Enter the email of the person to approve and choose a role.", "Change a role or disable an account at any time.", "The primary owner cannot be removed."],
    warning: "Only give Owner or Admin to people you fully trust.",
  },
  {
    id: "search", icon: Search, title: "Search (magnifier icon)", roles: ALL,
    summary: "Find any admin section, panel or order quickly.",
    steps: [
      "Tap the magnifier icon at the top right of the admin header (or press Ctrl+K on a computer).",
      "Type a word, for example: price, backup, orders, a panel name.",
      "Results are grouped as Sections, Panels and Orders. Tap a result to jump straight to that page.",
      "Press Esc or tap outside the box to close it.",
    ],
    tips: ["Staff accounts only see Orders, Messages and the manual in search results."],
  },
  {
    id: "passwords", icon: ShieldCheck, title: "Customer passwords & reset links", roles: MANAGERS,
    summary: "How customer password rules and the reset-link page work.",
    steps: [
      "Customers need at least 10 characters. A live meter shows Low, Balanced or Good.",
      "Low passwords (too short, very common, like 123456 or password) are blocked. Balanced and Good are accepted.",
      "The reset email link opens a separate Choose a new password screen — the Sign in / Create account tabs are hidden there.",
      "The link works for 10 minutes. After saving, the customer signs in again with the new password.",
    ],
    warning: "Customers who signed up with Google must recover their password through Google, not through this reset link.",
  },
  {
    id: "faq", icon: HelpCircle, title: "Troubleshooting", roles: ALL,
    summary: "What to do when something looks wrong.",
    steps: [
      "A switch snapped back? The server rejected the change — read the red message, fix it and try again.",
      "Don’t see a change on the public site? Reload once. The site re-checks the server every few seconds.",
      "Can’t open a section? Your role may not include it. Ask the owner.",
      "Error saving? Check your internet connection and try again. Nothing is shown as saved unless the server confirms.",
    ],
  },
];

export function ManualAdmin({ role }: { role: AdminRole }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>("start");

  const topics = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return TOPICS.filter(t => t.roles.includes(role)).filter(
      t => !needle || [t.title, t.summary, ...t.steps, ...(t.tips ?? [])].join(" ").toLowerCase().includes(needle),
    );
  }, [q, role]);

  return (
    <div>
      <AdminSectionHeader title="User manual" description="Step-by-step guide to every admin option. Search or tap a topic to expand it." />
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-fg-muted" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search the manual (e.g. timer, backup, price)…" className={`${inputClass} pl-9`} />
      </div>
      {topics.length === 0 ? (
        <EmptyState title="No topics match your search" body="Try a different word." />
      ) : (
        <div className="grid gap-3">
          {topics.map((t, index) => {
            const isOpen = open === t.id || Boolean(q.trim());
            const Icon = t.icon;
            return (
              <article key={t.id} className={`${cardClass} overflow-hidden`}>
                <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={isOpen}>
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-lg border border-brand/40 bg-brand/10 text-brand"><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-fg-muted">{String(index + 1).padStart(2, "0")}</span>
                      <span className="font-display text-base font-semibold text-white">{t.title}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-fg-muted">{t.summary}</span>
                  </span>
                  <ChevronDown className={`h-4 w-4 flex-none text-fg-muted transition ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen ? (
                  <div className="border-t border-line bg-black/20 p-4 sm:p-5">
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {t.roles.map(r => <StatusBadge key={r} tone="muted">{r}</StatusBadge>)}
                    </div>
                    <ol className="grid gap-2.5">
                      {t.steps.map((step, i) => (
                        <li key={i} className="flex gap-3 text-sm leading-relaxed text-fg">
                          <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-brand text-[11px] font-bold text-white">{i + 1}</span>
                          <span className="pt-0.5">{step}</span>
                        </li>
                      ))}
                    </ol>
                    {t.tips?.map(tip => (
                      <div key={tip} className="mt-3 flex gap-2.5 rounded-lg border border-ok/30 bg-ok/[0.06] p-3 text-xs text-fg">
                        <Lightbulb className="mt-0.5 h-4 w-4 flex-none text-ok" /><span>{tip}</span>
                      </div>
                    ))}
                    {t.warning ? (
                      <div className="mt-3 flex gap-2.5 rounded-lg border border-brand/40 bg-brand/10 p-3 text-xs text-fg">
                        <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-brand" /><span>{t.warning}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
      <p className="mt-6 flex items-center gap-2 text-[11px] text-fg-muted"><BookOpen className="h-3.5 w-3.5" /> Need help? Contact the store owner.</p>
    </div>
  );
}
