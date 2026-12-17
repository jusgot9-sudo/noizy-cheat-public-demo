import { useState } from "react";
import { toast } from "sonner";
import { Activity, AlertTriangle, Ban, Clock3, Eye, Network, RefreshCw, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { AdminSectionHeader, EmptyState, StatusBadge, btnDanger, btnGhost, cardClass, inputClass } from "./ui";

function formatTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

const colombo = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
function sriLankaTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : colombo.format(date);
}
function ago(value: string | null | undefined) {
  if (!value) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86400)} d ago`;
}

const PLATFORMS = [
  { id: "node", label: "Node.js", folder: "security-kits/node", hook: "app.use(guard.middleware)" },
  { id: "nextjs", label: "Next.js", folder: "security-kits/nextjs", hook: "copy middleware.ts to the project root" },
  { id: "php", label: "PHP", folder: "security-kits/php", hook: "require the file, then call noizy_ban_guard([...])" },
  { id: "csharp", label: "C# / ASP.NET Core", folder: "security-kits/csharp", hook: "app.UseMiddleware<NoizyBanGuardMiddleware>(options)" },
  { id: "cpp", label: "C++", folder: "security-kits/cpp", hook: "BanList::load() + fetch_feed() every 30 s" },
] as const;

function EnforcementPanel({ active }: { active: boolean }) {
  const info = trpc.admin.security.enforcement.useQuery(undefined, { enabled: active, refetchInterval: active ? 30_000 : false });
  const data = info.data;
  return (
    <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><Network className="h-4 w-4 text-brand" /><h2 className="font-display text-lg font-semibold text-white">IP ban enforcement on other servers</h2></div>
          <p className="mt-1 text-xs text-fg-muted">Ban an IP once (below) and every connected server blocks it within about 30 seconds. A kit shows as connected after it pulls the feed.</p>
        </div>
        <StatusBadge tone={data?.feedConfigured ? "ok" : "brand"}>{data?.feedConfigured ? "Feed on" : "Feed off"}</StatusBadge>
      </div>
      {info.isError ? <p className="mt-3 text-sm text-brand-soft">Could not load the enforcement status.</p> : (
        <>
          {data && !data.feedConfigured && (
            <p className="mt-3 rounded-lg border border-brand/40 bg-brand/[0.06] p-3 text-xs leading-relaxed text-fg-muted">
              The feed is switched off. Set <span className="font-mono text-white">SECURITY_FEED_TOKEN</span> (32+ random characters, e.g. <span className="font-mono text-white">openssl rand -hex 32</span>) on the store server and restart.
            </p>
          )}
          {data?.feedConfigured && <p className="mt-3 break-all rounded-lg border border-line bg-black/25 p-3 font-mono text-[11px] text-fg-muted">Feed URL: {data.feedUrl}</p>}
          <div className="mt-4 grid gap-2 md:grid-cols-2">
            {PLATFORMS.map(platform => {
              const agent = data?.agents.find(item => item.platform === platform.id);
              const connected = agent ? Date.now() - new Date(agent.lastSeenAt).getTime() < 5 * 60_000 : false;
              return (
                <div key={platform.id} className="rounded-lg border border-line bg-black/25 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium text-white">{platform.label}</p>
                    <StatusBadge tone={connected ? "ok" : agent ? "brand" : "muted"}>{connected ? "connected" : agent ? "stale" : "not connected"}</StatusBadge>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-fg-muted">Kit: <span className="font-mono">{platform.folder}</span> · {platform.hook}</p>
                  {agent && <p className="mt-1 text-[11px] text-fg-muted/80">Last pull {sriLankaTime(agent.lastSeenAt)} ({ago(agent.lastSeenAt)}) · {agent.pulls} pulls{agent.lastIp ? ` · from ${agent.lastIp}` : ""}</p>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function VisitorsPanel({ active }: { active: boolean }) {
  const utils = trpc.useUtils();
  const [hours, setHours] = useState(24);
  const [search, setSearch] = useState("");
  const [includeBots, setIncludeBots] = useState(false);
  const [view, setView] = useState<"ips" | "log">("ips");
  const visitors = trpc.admin.security.visitors.useQuery(
    { hours, search: search.trim() || undefined, includeBots, limit: 200 },
    { enabled: active, refetchInterval: active ? 20_000 : false, placeholderData: previous => previous }
  );
  const ban = trpc.admin.bans.add.useMutation({
    onSuccess: async result => { toast.success(`Banned ${result.value}`); await utils.admin.bans.list.invalidate(); },
    onError: error => toast.error(error.message),
  });
  const data = visitors.data;
  const banIp = (ip: string) => {
    if (window.confirm(`Ban ${ip} from the whole website? You can remove the ban later in the ban list.`)) ban.mutate({ kind: "ip", value: ip, reason: "Banned from visitor log", hours: null });
  };
  return (
    <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><Eye className="h-4 w-4 text-brand" /><h2 className="font-display text-lg font-semibold text-white">Website visitors</h2></div>
          <p className="mt-1 text-xs text-fg-muted">Real page loads with the visitor IP, arrival time (Sri Lanka time), page and country. Kept {data?.retentionDays ?? 90} days. Refreshes every 20 s.</p>
        </div>
        <button type="button" className={btnGhost} onClick={() => void utils.admin.security.visitors.invalidate()}><RefreshCw className={`h-4 w-4 ${visitors.isFetching ? "animate-spin" : ""}`} /> Refresh</button>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-[auto_1fr_auto]">
        <select className="h-11 rounded-md border border-line bg-raised px-3 text-sm text-white" value={hours} onChange={e => setHours(Number(e.target.value))} aria-label="Time range">
          <option value={1}>Last hour</option><option value={24}>Last 24 hours</option><option value={168}>Last 7 days</option><option value={720}>Last 30 days</option><option value={2160}>Last 90 days</option>
        </select>
        <input className={inputClass} placeholder="Search IP (starts with…)" value={search} onChange={e => setSearch(e.target.value)} />
        <label className="flex h-11 items-center gap-2 rounded-md border border-line bg-raised px-3 text-sm text-white"><input type="checkbox" checked={includeBots} onChange={e => setIncludeBots(e.target.checked)} /> Show bots</label>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-black/25 p-3.5"><p className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">Page views</p><p className="mt-1 font-display text-2xl font-bold text-white">{data ? data.totals.visits : "—"}</p></div>
        <div className="rounded-lg border border-line bg-black/25 p-3.5"><p className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">Unique IPs</p><p className="mt-1 font-display text-2xl font-bold text-white">{data ? data.totals.uniqueIps : "—"}</p></div>
      </div>

      <div className="mt-4 flex gap-2">
        <button type="button" className={view === "ips" ? btnDanger : btnGhost} onClick={() => setView("ips")}>By IP</button>
        <button type="button" className={view === "log" ? btnDanger : btnGhost} onClick={() => setView("log")}>Live log</button>
      </div>

      {visitors.isLoading ? <p className="mt-3 text-sm text-fg-muted">Loading visitors…</p> : visitors.isError ? <p className="mt-3 text-sm text-brand-soft">The visitor log could not be loaded: {visitors.error.message}</p> : !data || (view === "ips" ? !data.byIp.length : !data.recent.length) ? (
        <p className="mt-3 text-sm text-fg-muted">No visits recorded for this filter yet.</p>
      ) : view === "ips" ? (
        <ul className="mt-3 divide-y divide-line/60">
          {data.byIp.map(row => (
            <li key={row.ip} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
              <div className="min-w-0">
                <p className="break-all font-mono text-sm text-white">{row.ip}{row.country ? <span className="ml-2 text-fg-muted">{row.country}</span> : null}</p>
                <p className="mt-1 text-fg-muted">{row.visits} visit{row.visits === 1 ? "" : "s"} · first {sriLankaTime(row.firstSeen)} · last {sriLankaTime(row.lastSeen)} ({ago(row.lastSeen)})</p>
              </div>
              <button type="button" className={btnDanger} disabled={ban.isPending} onClick={() => banIp(row.ip)}><Ban className="h-4 w-4" /> Ban</button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mt-3 divide-y divide-line/60">
          {data.recent.map(row => (
            <li key={row.id} className="py-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="break-all font-mono text-sm text-white">{row.ip}{row.country ? <span className="ml-2 text-fg-muted">{row.country}</span> : null}{row.isBot ? <span className="ml-2"><StatusBadge tone="muted">bot</StatusBadge></span> : null}</p>
                <span className="text-fg-muted">{sriLankaTime(row.visitedAt)} · {ago(row.visitedAt)}</span>
              </div>
              <p className="mt-1 break-all text-fg-muted">{row.path}{row.referrer ? ` ← ${row.referrer}` : ""}</p>
              {row.userAgent ? <p className="mt-0.5 break-all text-[11px] text-fg-muted/70">{row.userAgent}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SecurityAdmin({ active }: { active: boolean }) {
  const utils = trpc.useUtils();
  const status = trpc.admin.security.status.useQuery(undefined, {
    enabled: active,
    refetchInterval: active ? 30_000 : false,
    refetchOnWindowFocus: true,
  });
  const bans = trpc.admin.bans.list.useQuery(undefined, {
    enabled: active,
    refetchInterval: active ? 30_000 : false,
  });
  const audit = trpc.admin.customers.audit.useQuery(undefined, {
    enabled: active,
    refetchInterval: active ? 30_000 : false,
  });

  const activeBans = (bans.data ?? []).filter(item => !item.expiresAt || new Date(item.expiresAt).getTime() > Date.now());
  const recentAudit = (audit.data ?? []).slice(0, 12);
  const isRefreshing = status.isFetching || bans.isFetching || audit.isFetching;

  async function refresh() {
    await Promise.all([
      utils.admin.security.status.invalidate(),
      utils.admin.bans.list.invalidate(),
      utils.admin.customers.audit.invalidate(),
    ]);
  }

  if (status.isLoading && !status.data) {
    return <p className="text-sm text-fg-muted">Loading private security status…</p>;
  }
  if (status.isError || !status.data) {
    return <EmptyState title="Security status could not be loaded" body="The protected status request failed. Check admin access and the server connection, then refresh." />;
  }

  const data = status.data;
  const layerTone = (state: string) => state === "active" ? "ok" as const : state === "limited" ? "brand" as const : "muted" as const;

  return (
    <div>
      <AdminSectionHeader
        title="Security center"
        description="Private, read-only status for the protections connected to this website. It does not run or install external security tools."
        action={(
          <button type="button" onClick={() => void refresh()} disabled={isRefreshing} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-medium text-white transition hover:border-brand/50 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} /> Refresh status
          </button>
        )}
      />

      <section className={`${cardClass} border-brand/40 bg-brand/[0.06] p-4 sm:p-5`} aria-label="Monitoring coverage notice">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-none text-brand-soft" />
          <div>
            <h2 className="text-sm font-semibold text-white">Monitoring coverage is limited</h2>
            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
              This page shows configured protections, manual bans and recorded admin actions. The website does not currently keep a persistent log of every suspicious or blocked request, so an empty activity list does not mean that no attacks occurred.
            </p>
          </div>
        </div>
      </section>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <section className={`${cardClass} p-4`}>
          <div className="flex items-center gap-2 text-fg-muted"><ShieldCheck className="h-4 w-4 text-ok" /><span className="font-mono text-[10px] uppercase tracking-wider">Application layers</span></div>
          <p className="mt-2 font-display text-2xl font-bold text-white">{data.protectionLayers.filter(item => item.state === "active").length}<span className="text-sm font-normal text-fg-muted"> active</span></p>
        </section>
        <section className={`${cardClass} p-4`}>
          <div className="flex items-center gap-2 text-fg-muted"><Ban className="h-4 w-4 text-brand" /><span className="font-mono text-[10px] uppercase tracking-wider">Active bans</span></div>
          <p className="mt-2 font-display text-2xl font-bold text-white">{bans.isError ? "—" : activeBans.length}</p>
        </section>
        <section className={`${cardClass} p-4`}>
          <div className="flex items-center gap-2 text-fg-muted"><Activity className="h-4 w-4 text-brand" /><span className="font-mono text-[10px] uppercase tracking-wider">Persisted attack log</span></div>
          <p className="mt-2 font-display text-base font-bold text-brand-soft">Not enabled</p>
        </section>
      </div>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Website protection layers</h2>
            <p className="mt-1 text-xs text-fg-muted">Last status check: {formatTime(data.checkedAt)} · refreshes while this tab is open</p>
          </div>
          <StatusBadge tone="muted">Read only</StatusBadge>
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {data.protectionLayers.map(layer => (
            <div key={layer.id} className="rounded-lg border border-line bg-black/25 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-white">{layer.label}</p>
                <StatusBadge tone={layerTone(layer.state)}>{layer.state.replaceAll("_", " ")}</StatusBadge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-fg-muted">{layer.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Connected security services</h2>
        <p className="mt-1 text-xs text-fg-muted">Only configuration presence is checked; secret values are never returned to the browser.</p>
        <div className="mt-4 grid gap-2 md:grid-cols-3">
          {data.integrations.map(service => (
            <div key={service.id} className="rounded-lg border border-line bg-black/25 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-white">{service.label}</p>
                <StatusBadge tone={service.configured ? "ok" : "brand"}>{service.configured ? "configured" : "missing"}</StatusBadge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-fg-muted">{service.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Security ZIP projects</h2>
            <p className="mt-1 text-xs text-fg-muted">{data.monitoring.archiveProjectsFound} independent projects found in the archive; {data.monitoring.archiveProjectsConnected} are installed or connected to this website.</p>
          </div>
          <StatusBadge tone="brand">Not integrated</StatusBadge>
        </div>
        <p className="mt-3 rounded-lg border border-line bg-black/25 p-3 text-xs leading-relaxed text-fg-muted">
          The archive contains standalone WAFs, scanners, identity services and host/cluster tools. They need separate compatible infrastructure; copying their source folders into this website would not activate them. No archive code is executed or publicly served from this tab.
        </p>
      </section>

      <EnforcementPanel active={active} />

      <VisitorsPanel active={active} />

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <div className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-brand" /><h2 className="font-display text-lg font-semibold text-white">Active manual bans</h2></div>
        {bans.isLoading ? <p className="mt-3 text-sm text-fg-muted">Loading ban list…</p> : bans.isError ? <p className="mt-3 text-sm text-brand-soft">The ban list could not be loaded.</p> : activeBans.length ? (
          <ul className="mt-3 divide-y divide-line/60">
            {activeBans.slice(0, 20).map(item => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-xs">
                <div className="min-w-0"><p className="break-all font-mono text-white">{item.kind}: {item.value}</p><p className="mt-1 text-fg-muted">{item.reason || "No reason saved"} · added by {item.createdBy}</p></div>
                <span className="text-fg-muted">{item.expiresAt ? `Until ${formatTime(item.expiresAt)}` : "Permanent"}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-fg-muted">No active manual bans.</p>}
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Recent admin audit actions</h2>
        <p className="mt-1 text-xs text-fg-muted">These are recorded administrative actions, not failed sign-in attempts or a complete attack log.</p>
        {audit.isLoading ? <p className="mt-3 text-sm text-fg-muted">Loading audit history…</p> : audit.isError ? <p className="mt-3 text-sm text-brand-soft">The admin audit history could not be loaded.</p> : recentAudit.length ? (
          <ul className="mt-3 divide-y divide-line/60">
            {recentAudit.map(item => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-xs">
                <div className="min-w-0"><p className="break-words text-white">{item.action}{item.target ? ` · ${item.target}` : ""}</p><p className="mt-1 text-fg-muted">{item.actorEmail} · {item.actorRole}</p></div>
                <span className="flex-none text-fg-muted">{formatTime(item.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-fg-muted">No recorded admin actions.</p>}
      </section>
    </div>
  );
}
