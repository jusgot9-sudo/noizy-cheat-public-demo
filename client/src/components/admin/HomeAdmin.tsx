import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  HelpCircle,
  LayoutTemplate,
  Loader2,
  Megaphone,
  MessageCircle,
  Package,
  Plus,
  Radio,
  Save,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { diffSettings } from "@/lib/settingsDiff";
import type { Benefit, StoreSettings } from "@shared/store";
import { ImageUploader } from "./ImageUploader";
import {
  AdminSectionHeader,
  ControlRow,
  EmptyState,
  Field,
  btnGhost,
  btnPrimary,
  cardClass,
  inputClass,
  textareaClass,
} from "./ui";

function newBenefit(): Benefit {
  return { id: `benefit-${Math.random().toString(36).slice(2, 8)}`, title: "", body: "", sort: 99 };
}

export function HomeAdmin({ active = true }: { active?: boolean }) {
  const query = trpc.admin.settings.get.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const save = trpc.admin.settings.patch.useMutation();
  const [draft, setDraft] = useState<StoreSettings | null>(null);
  const dirtyRef = useRef(false);

  // Server data is the source of truth. A fresh server copy replaces the form unless the
  // admin has unsaved edits, so no stale browser copy can overwrite saved switches.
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
    return <EmptyState title="Could not load the home page settings" body="Check your connection and retry the section." />;
  }
  if (query.isLoading || !draft) {
    return <p className="text-sm text-fg-muted">Loading home page settings…</p>;
  }

  function patch(value: Partial<StoreSettings>) {
    setDraft(current => (current ? { ...current, ...value } : current));
  }

  function patchBenefit(index: number, value: Partial<Benefit>) {
    if (!draft) return;
    patch({
      benefits: draft.benefits.map((benefit, i) => (i === index ? { ...benefit, ...value } : benefit)),
    });
  }

  function moveBenefit(index: number, direction: -1 | 1) {
    if (!draft) return;
    const target = index + direction;
    if (target < 0 || target >= draft.benefits.length) return;
    const benefits = [...draft.benefits];
    [benefits[index], benefits[target]] = [benefits[target], benefits[index]];
    patch({ benefits: benefits.map((b, i) => ({ ...b, sort: i + 1 })) });
  }

  async function saveAll() {
    if (!draft || !query.data) return;
    try {
      await save.mutateAsync(diffSettings(query.data, draft) as Record<string, unknown>);
      toast.success("Home page saved");
      utils.admin.settings.get.invalidate();
      utils.store.get.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the home page");
    }
  }

  return (
    <div className="pb-24">
      <AdminSectionHeader
        title="Home page"
        description="Edit the hero, announcement bar, logo and the three “Why us” cards buyers see first."
        action={
          <button type="button" onClick={saveAll} disabled={!dirty || save.isPending} className={btnPrimary}>
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save changes
          </button>
        }
      />

      <section className={`${cardClass} p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Hero</h2>
        <p className="mt-1 text-xs text-fg-muted">The big red-and-white text at the top of the storefront.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Small line (kicker)" hint="Shown above the big title.">
            <input value={draft.heroKicker} onChange={e => patch({ heroKicker: e.target.value })} className={inputClass} maxLength={120} />
          </Field>
          <Field label="Main title" hint="First word white, the rest red.">
            <input value={draft.heroTitle} onChange={e => patch({ heroTitle: e.target.value })} className={inputClass} maxLength={80} />
          </Field>
          <Field label="Brand line" className="sm:col-span-2">
            <input value={draft.heroAccent} onChange={e => patch({ heroAccent: e.target.value })} className={inputClass} maxLength={120} />
          </Field>
          <Field label="Intro text" className="sm:col-span-2">
            <textarea value={draft.heroBody} onChange={e => patch({ heroBody: e.target.value })} className={textareaClass} maxLength={1000} />
          </Field>
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Page sections</h2>
            <p className="mt-1 text-xs text-fg-muted">Turn any block of the home page on or off. Save changes to apply.</p>
          </div>
          <span className="rounded-full border border-brand/30 bg-brand/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-brand-soft">
            On / off
          </span>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <ControlRow
            icon={Megaphone}
            title="Announcement"
            description="Red strip above the header"
            checked={draft.announcementOn}
            onChange={value => patch({ announcementOn: value })}
            compact
          />
          <ControlRow
            icon={Radio}
            title="Brand ticker"
            description="Scrolling top strip"
            checked={draft.showTicker}
            onChange={value => patch({ showTicker: value })}
            compact
          />
          <ControlRow
            icon={LayoutTemplate}
            title="Hero section"
            description="Headline and terminal card"
            checked={draft.showHero}
            onChange={value => patch({ showHero: value })}
            compact
          />
          <ControlRow
            icon={BarChart3}
            title="Hero stats"
            description="Live panels and platforms"
            checked={draft.showHeroStats}
            onChange={value => patch({ showHeroStats: value })}
            compact
          />
          <ControlRow
            icon={Package}
            title="Panel catalog"
            description="Product grid and filters"
            checked={draft.showCatalog}
            onChange={value => patch({ showCatalog: value })}
            compact
          />
          <ControlRow
            icon={Sparkles}
            title="Why us cards"
            description="Trust benefits section"
            checked={draft.showBenefits}
            onChange={value => patch({ showBenefits: value })}
            compact
          />
          <ControlRow
            icon={Star}
            title="Buyer reviews"
            description="Star reviews section"
            checked={draft.showReviews}
            onChange={value => patch({ showReviews: value })}
            compact
          />
          <ControlRow
            icon={HelpCircle}
            title="FAQ section"
            description="Questions and answers"
            checked={draft.showFaq}
            onChange={value => patch({ showFaq: value })}
            compact
          />
          <ControlRow
            icon={MessageCircle}
            title="Contact section"
            description="WhatsApp and Telegram"
            checked={draft.showContact}
            onChange={value => patch({ showContact: value })}
            compact
          />
          <ControlRow
            icon={MessageCircle}
            title="WhatsApp bubble"
            description="Floating mobile button"
            checked={draft.showFloatWhatsApp}
            onChange={value => patch({ showFloatWhatsApp: value })}
            compact
          />
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Announcement bar</h2>
            <p className="mt-1 text-xs text-fg-muted">Use the Announcement switch above to show or hide this strip. Leave the text empty to keep it hidden.</p>
          </div>
        </div>
        <div className="mt-4">
          <Field label="Announcement text">
            <input
              value={draft.announcement}
              onChange={e => patch({ announcement: e.target.value })}
              className={inputClass}
              maxLength={300}
              placeholder="Fresh stock just landed…"
            />
          </Field>
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <h2 className="font-display text-lg font-semibold text-white">Logo</h2>
        <p className="mt-1 text-xs text-fg-muted">Used in the header, hero terminal and admin sign-in screen.</p>
        <div className="mt-4 max-w-xl">
          <ImageUploader value={draft.logoUrl} onChange={url => patch({ logoUrl: url })} label="Store logo" />
        </div>
      </section>

      <section className={`${cardClass} mt-4 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Why NOIZY cards</h2>
            <p className="mt-1 text-xs text-fg-muted">Shown in the “Built for Sri Lankan gamers” section.</p>
          </div>
          <button
            type="button"
            onClick={() => patch({ benefits: [...draft.benefits, newBenefit()] })}
            className={btnGhost}
          >
            <Plus className="h-4 w-4" /> Add card
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {draft.benefits.map((benefit, index) => (
            <div key={benefit.id} className="rounded-lg border border-line bg-black/30 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-brand">
                  Card {String(index + 1).padStart(2, "0")}
                </span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => moveBenefit(index, -1)} disabled={index === 0} className="grid h-8 w-8 place-items-center rounded border border-line text-fg-muted hover:text-white disabled:opacity-30" aria-label="Move up">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => moveBenefit(index, 1)} disabled={index === draft.benefits.length - 1} className="grid h-8 w-8 place-items-center rounded border border-line text-fg-muted hover:text-white disabled:opacity-30" aria-label="Move down">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => patch({ benefits: draft.benefits.filter((_, i) => i !== index) })} className="grid h-8 w-8 place-items-center rounded border border-brand/30 text-brand-soft hover:bg-brand/10" aria-label="Delete card">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Title">
                  <input value={benefit.title} onChange={e => patchBenefit(index, { title: e.target.value })} className={inputClass} maxLength={140} />
                </Field>
                <Field label="Description">
                  <textarea value={benefit.body} onChange={e => patchBenefit(index, { body: e.target.value })} className={textareaClass} maxLength={1000} />
                </Field>
              </div>
            </div>
          ))}
          {!draft.benefits.length ? (
            <p className="rounded-lg border border-dashed border-line px-4 py-8 text-center text-sm text-fg-muted">
              No cards yet. Add one to fill the trust section.
            </p>
          ) : null}
        </div>
      </section>

      {dirty ? (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-brand/50 bg-deep/95 px-4 py-3 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-brand-soft">Unsaved changes</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setDraft(query.data ?? null); }} className={btnGhost}>
                Discard
              </button>
              <button type="button" onClick={saveAll} disabled={save.isPending} className={btnPrimary}>
                {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save home page
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
