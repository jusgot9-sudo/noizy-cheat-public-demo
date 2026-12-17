import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Download, Gift, Gauge, Loader2, MessageSquareText, PanelTop, PawPrint, Power, Save, Snowflake, Sparkles, Upload, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import type { AdminRole, StoreSettings } from "@shared/store";
import {
  AdminSectionHeader,
  EmptyState,
  Field,
  ControlRow,
  btnGhost,
  btnPrimary,
  cardClass,
  inputClass,
  textareaClass,
} from "./ui";
import { ReviewVideoUploader } from "./ReviewVideoUploader";
import { AudioUploader } from "./AudioUploader";
import { ImageUploader } from "./ImageUploader";
import { diffSettings } from "@/lib/settingsDiff";
import { SeasonScheduleAdmin, SeasonSoundsAdmin, NewYearAdmin, StorefrontLookAdmin } from "./StoreControlAdmin";

function localDateTimeValue(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toIsoDateTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export function SettingsAdmin({ role, active = true }: { role: AdminRole; active?: boolean }) {
  const query = trpc.admin.settings.get.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const save = trpc.admin.settings.patch.useMutation();
  const importBackup = trpc.admin.backup.import.useMutation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<StoreSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!query.data) return;
    setDraft(current => (current && dirtyRef.current ? current : query.data));
  }, [query.data]);

  const dirty = useMemo(() => {
    if (!draft || !query.data) return false;
    return JSON.stringify(draft) !== JSON.stringify(query.data);
  }, [draft, query.data]);
  dirtyRef.current = dirty;

  if (query.isError) {
    return <EmptyState title="Could not load settings" body="Reload and try again." />;
  }
  if (query.isLoading || !draft) {
    return <p className="text-sm text-fg-muted">Loading settings…</p>;
  }

  function patch(value: Partial<StoreSettings>) {
    setDraft(current => (current ? { ...current, ...value } : current));
  }

  async function saveAll() {
    if (!draft || !query.data) return;
    try {
      await save.mutateAsync(diffSettings(query.data, draft) as Record<string, unknown>);
      toast.success("Settings saved");
      utils.admin.settings.get.invalidate();
      utils.store.get.invalidate();
      utils.admin.overview.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings");
    }
  }

  async function exportBackup() {
    setBusy(true);
    try {
      const data = await utils.admin.backup.export.fetch();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `noizycheat-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Backup downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the backup");
    } finally {
      setBusy(false);
    }
  }

  async function handleImport(file: File | undefined) {
    if (!file) return;
    if (!window.confirm("Restoring a backup replaces the current panels, home page content, reviews and FAQ. Continue?")) {
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed?.store?.settings) {
        throw new Error("This is not a NOIZY CHEAT backup file.");
      }
      await importBackup.mutateAsync(parsed);
      toast.success("Backup restored");
      await utils.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not restore the backup");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="pb-24">
      <AdminSectionHeader
        title="Settings"
        description="Contact details, storefront content and full-store backups."
        action={
          <button type="button" onClick={saveAll} disabled={!dirty || save.isPending} className={btnPrimary}>
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save settings
          </button>
        }
      />

      <section className={`${cardClass} p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Store & contact</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Store name">
            <input value={draft.storeName} onChange={e => patch({ storeName: e.target.value })} className={inputClass} maxLength={80} />
          </Field>
          <Field label="Tagline">
            <input value={draft.tagline} onChange={e => patch({ tagline: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="WhatsApp number" hint="Digits only with country code, e.g. 94767327969.">
            <input value={draft.whatsapp} onChange={e => patch({ whatsapp: e.target.value.replace(/\D/g, "") })} className={inputClass} inputMode="tel" maxLength={15} />
          </Field>
          <Field label="Telegram username">
            <input value={draft.telegram} onChange={e => patch({ telegram: e.target.value.replace(/^@/, "") })} className={inputClass} maxLength={64} />
          </Field>
          <Field label="Footer note" className="sm:col-span-2">
            <input value={draft.footerNote} onChange={e => patch({ footerNote: e.target.value })} className={inputClass} maxLength={200} />
          </Field>
          <Field label="Support note" className="sm:col-span-2" hint="Shown in the contact section before payment.">
            <textarea value={draft.supportNote} onChange={e => patch({ supportNote: e.target.value })} className={textareaClass} maxLength={500} />
          </Field>
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Holiday & motion controls</h2>
        <p className="mt-1 text-xs text-fg-muted">Every effect below has its own ON/OFF switch. Press “Save settings” after changing them.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <ControlRow
            icon={Snowflake}
            title="Season effects"
            description="Master switch: snow / rain / leaves / sun / petals"
            checked={draft.showSnow}
            onChange={showSnow => patch({ showSnow })}
            compact
          />
          <ControlRow
            icon={PawPrint}
            title="Santa's friends"
            description="Snowman + penguin run with Santa"
            checked={draft.showSantaFriends}
            onChange={showSantaFriends => patch({ showSantaFriends })}
            compact
          />
          <ControlRow
            icon={MessageSquareText}
            title="Merry Christmas headline"
            description="Big greeting text at the top of the hero"
            checked={draft.showSeasonalMessage}
            onChange={showSeasonalMessage => patch({ showSeasonalMessage })}
            compact
          />
          <ControlRow
            icon={PanelTop}
            title="Scrolling ribbon"
            description="The moving red strip (position below)"
            checked={draft.showTicker}
            onChange={showTicker => patch({ showTicker })}
            compact
          />
          <ControlRow
            icon={Sparkles}
            title="Logo loader"
            description="Logo splash on entry"
            checked={draft.showLoader}
            onChange={showLoader => patch({ showLoader })}
            compact
          />
          <ControlRow
            icon={Volume2}
            title="Touch sounds"
            description="Play a quiet click sound when buttons are tapped"
            checked={draft.touchSoundEnabled}
            onChange={touchSoundEnabled => patch({ touchSoundEnabled })}
            compact
          />
        </div>
        <div className="mt-4 rounded-lg border border-line bg-black/25 p-4">
          <p className="text-sm font-medium text-white">Ribbon position</p>
          <p className="mt-1 text-xs text-fg-muted">Drop the scrolling ribbon wherever you like.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {([
              ["top", "Very top"],
              ["belowHeader", "Under header"],
              ["belowHero", "Under hero"],
              ["aboveFooter", "Above footer"],
              ["bottom", "Very bottom"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={draft.tickerPosition === value}
                onClick={() => patch({ tickerPosition: value })}
                className={`rounded-md border px-3 py-2 text-xs font-semibold transition ${draft.tickerPosition === value ? "border-brand bg-brand/20 text-white" : "border-line bg-black/30 text-fg-muted hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-line bg-black/25 p-4">
          <ImageUploader
            value={draft.santaImageUrl}
            onChange={santaImageUrl => patch({ santaImageUrl })}
            label="Realistic Santa picture (optional)"
            help="Upload a transparent PNG/WebP of a real-looking Santa. It replaces the drawn Santa and runs across the page. Clear it to go back to the drawing."
            keepTransparency
          />
        </div>
<div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Background ambience" hint="Optional looping sound; visitors can still mute or adjust volume.">
            <AudioUploader value={draft.ambientSoundUrl} onChange={ambientSoundUrl => patch({ ambientSoundUrl })} label="background sound" />
          </Field>
          <Field label="Button click sound" hint="If empty, the built-in soft click sound is used.">
            <AudioUploader value={draft.clickSoundUrl} onChange={clickSoundUrl => patch({ clickSoundUrl })} label="click sound" />
          </Field>
        </div>
        <div className="mt-4 rounded-lg border border-line bg-black/25 p-4">
          <label htmlFor="assistant-notes" className="text-sm font-medium text-white">NOIZY AI — owner notes</label>
          <p className="mt-1 text-xs text-fg-muted">
            Extra facts and rules the AI bot must follow (offers, payment steps, support hours, tone). It already reads your products, prices and FAQ automatically.
            Max 2000 characters. Never put passwords or keys here.
          </p>
          <textarea
            id="assistant-notes"
            value={draft.assistantNotes}
            onChange={event => patch({ assistantNotes: event.target.value.slice(0, 2000) })}
            rows={6}
            maxLength={2000}
            className={`${inputClass} mt-3 min-h-32`}
            placeholder={"Example:\n- Support is online 9am–11pm Sri Lanka time.\n- Payments: bank transfer or Ez Cash, always confirm on WhatsApp first.\n- Be friendly and short."}
          />
          <p className="mt-1 text-right font-mono text-[10px] text-fg-muted">{draft.assistantNotes.length}/2000</p>
        </div>
        <div className="mt-4 rounded-lg border border-line bg-black/25 p-4">
          <p className="text-sm font-medium text-white">Built-in sounds — download</p>
          <p className="mt-1 text-xs text-fg-muted">Save the default jingle-bell ambience and touch sound to your device (edit them, or re-upload above).</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="/audio/noizy-winter-ambient.mp3" download="noizy-jingle-bell-ambient.mp3" className={btnGhost}>Jingle bell ambience (MP3)</a>
            <a href="/audio/noizy-touch-sfx.mp3" download="noizy-touch-sound.mp3" className={btnGhost}>Touch sound (MP3)</a>
            {draft.ambientSoundUrl ? <a href={draft.ambientSoundUrl} download className={btnGhost}>Current custom ambience</a> : null}
            {draft.clickSoundUrl ? <a href={draft.clickSoundUrl} download className={btnGhost}>Current custom click</a> : null}
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-line bg-black/25 p-4">
          <p className="text-sm font-medium text-white">Season (5 seasons)</p>
          <p className="mt-1 text-xs text-fg-muted">Auto follows the calendar. Tap a season to switch it on by hand — it turns the season effects ON automatically.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([
              ["auto", "Auto (by month)"],
              ["winter", "❄ Winter — snow"],
              ["rain", "🌧 Rainy — rain & ripples"],
              ["autumn", "🍂 Autumn — leaves"],
              ["summer", "☀ Summer — sun rays"],
              ["spring", "🌸 Spring — petals"],
              ["off", "Off"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={draft.seasonMode === value}
                onClick={() => patch(value === "off" ? { seasonMode: value } : { seasonMode: value, showSnow: true })}
                className={`rounded-md border px-3 py-2 text-xs font-semibold transition ${draft.seasonMode === value ? "border-brand bg-brand/20 text-white" : "border-line bg-black/30 text-fg-muted hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-line bg-black/25 p-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="animation-speed" className="flex items-center gap-2 text-sm font-medium text-white">
              <Gauge className="h-4 w-4 text-brand" /> Motion speed
            </label>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-brand-soft">
              {draft.animationSpeed <= 0.65 ? "Calm" : draft.animationSpeed >= 1.15 ? "Fast" : "Balanced"}
            </span>
          </div>
          <input
            id="animation-speed"
            type="range"
            min="0.35"
            max="1.5"
            step="0.05"
            value={draft.animationSpeed}
            onChange={event => patch({ animationSpeed: Number(event.target.value) })}
            className="mt-4 w-full accent-brand"
          />
          <div className="mt-1 flex justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-fg-muted">
            <span>Slower</span>
            <span>Faster</span>
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Seasonal message">
            <input value={draft.seasonalMessage} onChange={e => patch({ seasonalMessage: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="Loading message">
            <input value={draft.loadingMessage} onChange={e => patch({ loadingMessage: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="Ticker text" className="sm:col-span-2">
            <input value={draft.tickerText} onChange={e => patch({ tickerText: e.target.value })} className={inputClass} maxLength={180} />
          </Field>
        </div>
      </section>

      <SeasonScheduleAdmin draft={draft} patch={patch} />
      <SeasonSoundsAdmin draft={draft} patch={patch} />
      <NewYearAdmin draft={draft} patch={patch} />
      <StorefrontLookAdmin draft={draft} patch={patch} />

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Storefront copy</h2>
        <p className="mt-1 text-xs text-fg-muted">Edit the main headings and messages shown on the home page without touching code.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Catalog kicker">
            <input value={draft.catalogKicker} onChange={e => patch({ catalogKicker: e.target.value })} className={inputClass} maxLength={120} />
          </Field>
          <Field label="Catalog title">
            <input value={draft.catalogTitle} onChange={e => patch({ catalogTitle: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="Catalog description" className="sm:col-span-2">
            <textarea value={draft.catalogBody} onChange={e => patch({ catalogBody: e.target.value })} className={textareaClass} maxLength={500} />
          </Field>
          <Field label="Benefits kicker">
            <input value={draft.benefitsKicker} onChange={e => patch({ benefitsKicker: e.target.value })} className={inputClass} maxLength={120} />
          </Field>
          <Field label="Benefits title">
            <input value={draft.benefitsTitle} onChange={e => patch({ benefitsTitle: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="Benefits description" className="sm:col-span-2">
            <textarea value={draft.benefitsBody} onChange={e => patch({ benefitsBody: e.target.value })} className={textareaClass} maxLength={500} />
          </Field>
          <Field label="Reviews kicker">
            <input value={draft.reviewsKicker} onChange={e => patch({ reviewsKicker: e.target.value })} className={inputClass} maxLength={120} />
          </Field>
          <Field label="Reviews title">
            <input value={draft.reviewsTitle} onChange={e => patch({ reviewsTitle: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="Home review video URL" className="sm:col-span-2" hint="HTTPS YouTube link or direct MP4/WebM URL. Use a real, approved customer review; leave blank to hide the video.">
            <input value={draft.reviewVideoUrl} onChange={e => patch({ reviewVideoUrl: e.target.value.trim() })} className={inputClass} type="text" inputMode="url" placeholder="https://youtu.be/... or https://.../review.mp4" maxLength={2048} />
            <ReviewVideoUploader value={draft.reviewVideoUrl} onChange={url => patch({ reviewVideoUrl: url })} />
          </Field>
          <Field label="FAQ kicker">
            <input value={draft.faqKicker} onChange={e => patch({ faqKicker: e.target.value })} className={inputClass} maxLength={120} />
          </Field>
          <Field label="FAQ title">
            <input value={draft.faqTitle} onChange={e => patch({ faqTitle: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="FAQ description" className="sm:col-span-2">
            <textarea value={draft.faqBody} onChange={e => patch({ faqBody: e.target.value })} className={textareaClass} maxLength={500} />
          </Field>
          <Field label="Contact kicker">
            <input value={draft.contactKicker} onChange={e => patch({ contactKicker: e.target.value })} className={inputClass} maxLength={120} />
          </Field>
          <Field label="Contact title">
            <input value={draft.contactTitle} onChange={e => patch({ contactTitle: e.target.value })} className={inputClass} maxLength={140} />
          </Field>
          <Field label="Contact description" className="sm:col-span-2">
            <textarea value={draft.contactBody} onChange={e => patch({ contactBody: e.target.value })} className={textareaClass} maxLength={500} />
          </Field>
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Backup & restore</h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-fg-muted">
          Download all store text, panels, prices, reviews and FAQ as one JSON file. Photos stay in storage and are
          linked by URL, so keep the same storage when restoring on another site.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={exportBackup} disabled={busy} className={btnGhost}>
            <Download className="h-4 w-4" />
            Download backup
          </button>
          {role === "owner" || role === "developer" ? (
            <>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className={btnGhost}>
                <Upload className="h-4 w-4" />
                Restore backup
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={event => handleImport(event.target.files?.[0])}
              />
            </>
          ) : null}
        </div>
        {role !== "owner" ? (
          <p className="mt-2 text-[11px] text-fg-muted">Only the owner can restore a backup.</p>
        ) : null}
      </section>

      {dirty ? (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-brand/50 bg-deep/95 px-4 py-3 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-brand-soft">Unsaved changes</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setDraft(query.data ?? null); }} className={btnGhost}>Discard</button>
              <button type="button" onClick={saveAll} disabled={save.isPending} className={btnPrimary}>
                {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save settings
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
