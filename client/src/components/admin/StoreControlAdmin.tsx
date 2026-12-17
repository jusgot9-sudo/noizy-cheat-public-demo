import { useState } from "react";
import { Eye, Gauge, Plus, Sparkles, Trash2, ArrowDown, ArrowUp } from "lucide-react";
import type { ActiveSeason, FooterLink, HomeSectionKey, StoreSettings } from "@shared/store";
import { DEFAULT_BRAND, isHexColor } from "@shared/color";
import { isYmd, resolveActiveSeason } from "@shared/siteTime";
import { AudioUploader } from "./AudioUploader";
import { ControlRow, Field, btnGhost, cardClass, inputClass, selectClass } from "./ui";

type Props = { draft: StoreSettings; patch: (value: Partial<StoreSettings>) => void };

export const SEASON_LABEL: Record<ActiveSeason, string> = { winter: "Winter", rain: "Rainy", autumn: "Autumn", summer: "Summer", spring: "Spring" };
const SEASONS: ActiveSeason[] = ["winter", "rain", "autumn", "summer", "spring"];

const SECTION_LABEL: Record<HomeSectionKey, string> = {
  hero: "Hero (headline)",
  catalog: "Panel catalog",
  freePanels: "Free panels",
  benefits: "Why NOIZY",
  reviews: "Buyer reviews",
  faq: "FAQ",
  contact: "Contact",
};

function sectionBlock(title: string, description: string, children: React.ReactNode) {
  return (
    <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
      <h2 className="font-display text-lg font-semibold text-white">{title}</h2>
      <p className="mt-1 text-xs text-fg-muted">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Which season is showing right now and why (manual, auto or schedule). */
export function SeasonStatus({ draft }: { draft: StoreSettings }) {
  const active = resolveActiveSeason(draft);
  const schedule = draft.seasonSchedule;
  const scheduled = schedule.enabled && isYmd(schedule.startDate);
  const reason = scheduled
    ? "Schedule"
    : draft.seasonMode === "auto"
      ? "Auto (calendar month)"
      : draft.seasonMode === "off"
        ? "Off"
        : `Manual: ${SEASON_LABEL[draft.seasonMode as ActiveSeason]}`;
  return (
    <p className="rounded-lg border border-line bg-black/30 px-3 py-2 text-xs text-fg-muted">
      Showing now: <span className="font-semibold text-white">{active ? SEASON_LABEL[active] : "No season"}</span> · {reason}
    </p>
  );
}

/** Date-only schedule: a season forced on between two dates (Sri Lanka time). */
export function SeasonScheduleAdmin({ draft, patch }: Props) {
  const schedule = draft.seasonSchedule;
  const setSchedule = (value: Partial<StoreSettings["seasonSchedule"]>) => patch({ seasonSchedule: { ...schedule, ...value } });
  return sectionBlock(
    "Season schedule",
    "Pick a season by date. Dates are whole days in Sri Lanka time; no clock time. Leave the end date empty to keep it on from the start date until you turn the schedule off.",
    <div className="space-y-4">
      <SeasonStatus draft={draft} />
      <ControlRow
        icon={Gauge}
        title="Use a date schedule"
        description="While the schedule is active it overrides the manual or auto season"
        checked={schedule.enabled}
        onChange={enabled => setSchedule({ enabled })}
        compact
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Season">
          <select value={schedule.season} onChange={e => setSchedule({ season: e.target.value as ActiveSeason })} className={selectClass}>
            {SEASONS.map(s => <option key={s} value={s}>{SEASON_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field label="Start date">
          <input type="date" value={schedule.startDate} onChange={e => setSchedule({ startDate: e.target.value })} className={inputClass} />
        </Field>
        <Field label="End date (optional)">
          <input type="date" value={schedule.endDate} onChange={e => setSchedule({ endDate: e.target.value })} className={inputClass} />
        </Field>
      </div>
    </div>,
  );
}

/** Manual season picker is in the holiday section; this adds the per-season sounds. */
export function SeasonSoundsAdmin({ draft, patch }: Props) {
  const [previewing, setPreviewing] = useState<string | null>(null);
  const setSound = (season: ActiveSeason, value: Partial<StoreSettings["seasonSounds"][ActiveSeason]>) => {
    patch({ seasonSounds: { ...draft.seasonSounds, [season]: { ...draft.seasonSounds[season], ...value } } });
  };
  const preview = (url: string) => {
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = 0.1;
    setPreviewing(url);
    audio.play().catch(() => undefined).finally(() => window.setTimeout(() => setPreviewing(null), 4000));
  };
  return sectionBlock(
    "Season sounds",
    "Each season can have its own background loop and tap sound. Empty = the built-in default. Files: MP3, WAV or OGG up to 5 MB. The sound changes automatically with the season.",
    <div className="grid gap-4 lg:grid-cols-2">
      {SEASONS.map(season => {
        const sound = draft.seasonSounds[season];
        return (
          <div key={season} className="space-y-3 rounded-lg border border-line bg-black/25 p-4">
            <p className="font-display text-base font-semibold text-white">{SEASON_LABEL[season]}</p>
            <AudioUploader label="Background loop" value={sound.ambientUrl} onChange={ambientUrl => setSound(season, { ambientUrl })} />
            <AudioUploader label="Tap sound" value={sound.touchUrl} onChange={touchUrl => setSound(season, { touchUrl })} />
            <Field label={`Background volume: ${sound.ambientVolume}%`}>
              <input type="range" min={0} max={100} value={sound.ambientVolume} onChange={e => setSound(season, { ambientVolume: Number(e.target.value) })} className="w-full accent-brand" />
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <ControlRow icon={Sparkles} title="Background loop" description="Play it" checked={sound.ambientOn} onChange={ambientOn => setSound(season, { ambientOn })} compact />
              <ControlRow icon={Sparkles} title="Tap sound" description="Play it" checked={sound.touchOn} onChange={touchOn => setSound(season, { touchOn })} compact />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnGhost} disabled={!sound.ambientUrl || previewing === sound.ambientUrl} onClick={() => preview(sound.ambientUrl)}>
                <Eye className="h-4 w-4" /> Preview loop
              </button>
              <button type="button" className={btnGhost} disabled={!sound.touchUrl} onClick={() => setSound(season, { touchUrl: "" })}>
                <Trash2 className="h-4 w-4" /> Remove tap sound
              </button>
              <button type="button" className={btnGhost} disabled={!sound.ambientUrl} onClick={() => setSound(season, { ambientUrl: "" })}>
                <Trash2 className="h-4 w-4" /> Remove loop
              </button>
            </div>
          </div>
        );
      })}
    </div>,
  );
}

export function NewYearAdmin({ draft, patch }: Props) {
  const invalid = draft.newYearModeEnabled && (!isYmd(draft.newYearStartDate) || !isYmd(draft.newYearEndDate));
  return sectionBlock(
    "New Year",
    "Date-only. Start and end are whole days in Sri Lanka time. Before the start date a countdown can show; the New Year theme stays on through the end date and then switches off by itself.",
    <div className="space-y-4">
      <ControlRow icon={Sparkles} title="Enable New Year" description="Turns on the New Year theme during the window below" checked={draft.newYearModeEnabled} onChange={newYearModeEnabled => patch({ newYearModeEnabled })} compact />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Start date">
          <input type="date" value={draft.newYearStartDate} onChange={e => patch({ newYearStartDate: e.target.value })} className={inputClass} />
        </Field>
        <Field label="End date">
          <input type="date" value={draft.newYearEndDate} onChange={e => patch({ newYearEndDate: e.target.value })} className={inputClass} />
        </Field>
        <Field label="Countdown starts (days before)" hint="0 = no countdown. Shows the days left, not the time.">
          <input type="number" min={0} max={60} value={draft.newYearPreDays} onChange={e => patch({ newYearPreDays: Math.max(0, Math.min(60, Math.round(Number(e.target.value) || 0))) })} className={inputClass} />
        </Field>
      </div>
      {invalid ? <p className="text-xs text-brand-soft">Enter both dates before turning New Year on.</p> : null}
      <Field label="New Year message">
        <input value={draft.newYearMessage} onChange={e => patch({ newYearMessage: e.target.value })} className={inputClass} maxLength={300} />
      </Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <ControlRow icon={Sparkles} title="Countdown banner" description="Show days left before the start date" checked={draft.newYearShowCountdown} onChange={newYearShowCountdown => patch({ newYearShowCountdown })} compact />
        <ControlRow icon={Sparkles} title="Fireworks" description="Animated fireworks during the window (off when visitors reduce motion)" checked={draft.newYearFireworks} onChange={newYearFireworks => patch({ newYearFireworks })} compact />
      </div>
      <AudioUploader label="New Year sound (plays once per visit)" value={draft.newYearSoundUrl} onChange={newYearSoundUrl => patch({ newYearSoundUrl })} />
    </div>,
  );
}

export function StorefrontLookAdmin({ draft, patch }: Props) {
  const colour = draft.brandColor;
  const setLinks = (footerLinks: FooterLink[]) => patch({ footerLinks });
  const links = draft.footerLinks;
  const order = draft.sectionOrder;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  // Drag and drop (mouse). The up/down buttons stay for touch screens and keyboards.
  const dropAt = (target: number) => {
    if (dragIndex === null || dragIndex === target) return;
    const next = [...order];
    const [item] = next.splice(dragIndex, 1);
    next.splice(target, 0, item);
    patch({ sectionOrder: next });
  };
  const move = (index: number, dir: -1 | 1) => {
    const next = [...order];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patch({ sectionOrder: next });
  };
  return sectionBlock(
    "Look & links",
    "Brand colour, footer links and the order of home page sections. Drag a section or use the arrows. Press Save settings to publish.",
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-end">
        <Field label="Brand colour">
          <input type="color" value={isHexColor(colour) ? colour : DEFAULT_BRAND} onChange={e => patch({ brandColor: e.target.value })} className="h-11 w-20 cursor-pointer rounded-md border border-line bg-raised p-1" />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <input value={colour} onChange={e => patch({ brandColor: e.target.value.trim() })} className={`${inputClass} max-w-40`} maxLength={7} aria-label="Brand colour hex" />
          <span className="h-8 w-24 rounded-md border border-line" style={{ background: isHexColor(colour) ? colour : DEFAULT_BRAND }} aria-hidden="true" />
          <button type="button" className={btnGhost} onClick={() => patch({ brandColor: DEFAULT_BRAND })}>Reset to default</button>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium text-white">Footer links</p>
        <div className="mt-2 space-y-2">
          {links.map((link, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <input className={inputClass} value={link.label} maxLength={40} placeholder="Label" onChange={e => setLinks(links.map((l, i) => (i === index ? { ...l, label: e.target.value } : l)))} />
              <input className={inputClass} value={link.url} maxLength={300} placeholder="https://… or /page" onChange={e => setLinks(links.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)))} />
              <button type="button" className={btnGhost} onClick={() => setLinks(links.filter((_, i) => i !== index))} aria-label="Remove link"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <button type="button" className={`${btnGhost} mt-2`} disabled={links.length >= 8} onClick={() => setLinks([...links, { label: "", url: "https://" }])}>
          <Plus className="h-4 w-4" /> Add link
        </button>
        <p className="mt-1 text-[11px] text-fg-muted">Up to 8 links. Links must start with https://, mailto:, tel: or /.</p>
      </div>

      <div>
        <p className="text-sm font-medium text-white">Home page section order</p>
        <div className="mt-2 space-y-2">
          {order.map((key, index) => (
            <div
              key={key}
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragOver={event => { event.preventDefault(); setOverIndex(index); }}
              onDrop={event => { event.preventDefault(); dropAt(index); setDragIndex(null); setOverIndex(null); }}
              onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
              className={`flex cursor-grab items-center justify-between gap-2 rounded-md border bg-black/25 px-3 py-2 active:cursor-grabbing ${overIndex === index && dragIndex !== null && dragIndex !== index ? "border-brand" : "border-line"} ${dragIndex === index ? "opacity-50" : ""}`}
            >
              <span className="text-sm text-white"><span aria-hidden="true" className="mr-2 text-fg-muted">⋮⋮</span>{index + 1}. {SECTION_LABEL[key]}</span>
              <span className="flex gap-1">
                <button type="button" className={btnGhost} onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move ${SECTION_LABEL[key]} up`}><ArrowUp className="h-4 w-4" /></button>
                <button type="button" className={btnGhost} onClick={() => move(index, 1)} disabled={index === order.length - 1} aria-label={`Move ${SECTION_LABEL[key]} down`}><ArrowDown className="h-4 w-4" /></button>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>,
  );
}
