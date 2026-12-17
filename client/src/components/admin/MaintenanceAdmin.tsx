import { useEffect, useState } from "react";
import { CalendarClock, Loader2, Power, Timer, Wrench } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { MAX_MAINTENANCE_MINUTES } from "@shared/store";
import { AdminSectionHeader, EmptyState, Field, StatusBadge, btnGhost, btnPrimary, btnDanger, cardClass, inputClass, textareaClass } from "./ui";

const PRESETS = [
  { label: "1 min", minutes: 1 },
  { label: "5 min", minutes: 5 },
  { label: "15 min", minutes: 15 },
  { label: "30 min", minutes: 30 },
  { label: "60 min", minutes: 60 },
  { label: "3 hours", minutes: 180 },
  { label: "24 hours", minutes: 1440 },
];

function fmt(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${d ? `${d}d ` : ""}${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

export function MaintenanceAdmin({ active = true, canEdit = true }: { active?: boolean; canEdit?: boolean }) {
  const query = trpc.admin.maintenance.get.useQuery(undefined, { enabled: active, refetchInterval: active ? 10_000 : false });
  const utils = trpc.useUtils();
  const setMaintenance = trpc.admin.maintenance.set.useMutation();
  const [message, setMessage] = useState("");
  const [customMinutes, setCustomMinutes] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [messageTouched, setMessageTouched] = useState(false);

  // Offset between the server clock and this device, so the countdown follows the SERVER.
  const offset = query.data ? query.data.serverNow - Date.now() : 0;

  useEffect(() => {
    if (query.data && !messageTouched) setMessage(query.data.message);
  }, [query.data, messageTouched]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  if (query.isError) return <EmptyState title="Could not load maintenance status" body="Check your connection and reload. Nothing was changed." />;
  if (query.isLoading || !query.data) return <p className="text-sm text-fg-muted">Loading maintenance status…</p>;

  const enabled = query.data.enabled;
  const until = query.data.until ? Date.parse(query.data.until) : null;
  const remaining = until ? until - (now + offset) : null;

  async function run(input: { enabled: boolean; minutes?: number }, success: string) {
    try {
      await setMaintenance.mutateAsync({ ...input, message: message.trim() || undefined });
      setMessageTouched(false);
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change maintenance mode");
    } finally {
      await Promise.all([utils.admin.maintenance.get.invalidate(), utils.store.get.invalidate(), utils.admin.overview.invalidate(), utils.admin.settings.get.invalidate()]);
    }
  }

  function startCustom() {
    const minutes = Math.floor(Number(customMinutes));
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > MAX_MAINTENANCE_MINUTES) {
      toast.error(`Enter a number of minutes between 1 and ${MAX_MAINTENANCE_MINUTES.toLocaleString()}`);
      return;
    }
    void run({ enabled: true, minutes }, `Maintenance ON for ${minutes} minute${minutes === 1 ? "" : "s"}`);
  }

  const busy = setMaintenance.isPending || !canEdit;

  return (
    <div>
      <AdminSectionHeader
        title="Maintenance"
        description="Pause the whole storefront with one tap. Pick how long it stays paused — the server reopens the site automatically."
      />

      <section className={`${cardClass} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className={`grid h-12 w-12 place-items-center rounded-lg border ${enabled ? "border-brand/50 bg-brand/15 text-brand" : "border-ok/40 bg-ok/10 text-ok"}`}>
              {enabled ? <Wrench className="h-6 w-6" /> : <Power className="h-6 w-6" />}
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">Site status</p>
              <p className={`font-display text-2xl font-bold ${enabled ? "text-brand-soft" : "text-ok"}`}>{enabled ? "UNDER MAINTENANCE" : "LIVE"}</p>
            </div>
          </div>
          <StatusBadge tone={enabled ? "brand" : "ok"}>{enabled ? "Visitors see the maintenance page" : "Store is open"}</StatusBadge>
        </div>

        {enabled ? (
          <div className="mt-5 rounded-lg border border-brand/30 bg-brand/10 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-white"><Timer className="h-4 w-4 text-brand" /> {remaining !== null ? "Reopens automatically in" : "No timer — stays paused until you turn it off"}</div>
            {remaining !== null ? (
              <>
                <p className="mt-1 font-display text-3xl font-bold tabular-nums text-white">{fmt(remaining)}</p>
                <p className="mt-1 text-[11px] text-fg-muted">Reopens at {new Date(until!).toLocaleString()} (your device time)</p>
              </>
            ) : null}
            <button type="button" disabled={busy} onClick={() => run({ enabled: false }, "Maintenance OFF — store is live")} className={`${btnPrimary} mt-4 w-full sm:w-auto`}>
              {setMaintenance.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />} Turn maintenance OFF now
            </button>
          </div>
        ) : null}
        {!canEdit ? <p className="mt-3 text-xs text-fg-muted">Your account has view-only access.</p> : null}
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <div className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-brand" /><h2 className="font-display text-lg font-semibold text-white">{enabled ? "Change the timer" : "Start maintenance"}</h2></div>
        <p className="mt-1 text-xs text-fg-muted">Choose a duration. The countdown starts the moment you tap and runs on the server clock.</p>

        <div className="mt-4">
          <Field label="Message shown to visitors">
            <textarea value={message} onChange={e => { setMessage(e.target.value); setMessageTouched(true); }} className={textareaClass} maxLength={300} />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map(preset => (
            <button key={preset.minutes} type="button" disabled={busy} onClick={() => run({ enabled: true, minutes: preset.minutes }, `Maintenance ON for ${preset.label}`)} className={btnGhost}>
              {preset.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Field label="Custom minutes" className="min-w-[160px] flex-1" hint="Any number, e.g. 45 or 600">
            <input inputMode="numeric" value={customMinutes} onChange={e => setCustomMinutes(e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 90" className={inputClass} />
          </Field>
          <button type="button" disabled={busy || !customMinutes} onClick={startCustom} className={`${btnPrimary} mb-5`}>Start timer</button>
        </div>

        {!enabled ? (
          <button type="button" disabled={busy} onClick={() => run({ enabled: true }, "Maintenance ON (no timer)")} className={`${btnDanger} mt-2`}>
            Turn ON without a timer
          </button>
        ) : (
          <button type="button" disabled={busy || !messageTouched} onClick={() => run({ enabled: true, minutes: remaining ? Math.max(1, Math.ceil(remaining / 60000)) : undefined }, "Message updated")} className={`${btnGhost} mt-2`}>
            Save message only
          </button>
        )}
        <p className="mt-4 text-[11px] leading-relaxed text-fg-muted">
          The admin panel (/admin2010) always stays reachable during maintenance. Maintenance is separate from each panel’s own Online / Maintenance / Offline status.
        </p>
      </section>
    </div>
  );
}
