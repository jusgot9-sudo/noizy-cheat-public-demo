import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { SEO_LIMITS, EMPTY_PRODUCT_SEO, resolveProductSeo, type ProductSeo, type SeoSettings } from "@shared/seo";
import { ImageUploader } from "./ImageUploader";
import { AdminSectionHeader, Field, Switch, btnPrimary, cardClass, inputClass, textareaClass } from "./ui";

type PanelRow = { id: string; slug: string; name: string; description: string; compatibility: string; imageUrl: string; hidden: boolean };

function Counter({ value, max }: { value: string; max: number }) {
  const over = value.length > max;
  return <span className={`font-mono text-[11px] ${over ? "text-brand-soft" : "text-fg-muted"}`}>{value.length}/{max}</span>;
}

function Snippet({ title, description, url }: { title: string; description: string; url: string }) {
  return (
    <div className="rounded-lg border border-line bg-raised p-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">Google preview</p>
      <p className="mt-1 truncate text-xs text-fg-muted">{url}</p>
      <p className="truncate text-base font-medium text-[#8ab4f8]">{title || "Untitled"}</p>
      <p className="line-clamp-2 text-sm text-fg-muted">{description || "No description."}</p>
    </div>
  );
}

function ProductSeoEditor({ panel, value, seo, onSave, saving }: {
  panel: PanelRow;
  value: ProductSeo;
  seo: SeoSettings;
  onSave: (next: ProductSeo) => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState<ProductSeo>(value);
  const valueKey = JSON.stringify(value);
  useEffect(() => setDraft(value), [valueKey]);
  const resolved = resolveProductSeo(panel, { ...seo, products: { [panel.id]: draft } });
  const dirty = JSON.stringify(draft) !== JSON.stringify(value);
  return (
    <div className="mt-3 grid gap-4 border-t border-line pt-4 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-3">
        <Field label={`SEO title (blank = automatic)`}>
          <input className={inputClass} value={draft.title} maxLength={SEO_LIMITS.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder={panel.name} />
          <div className="mt-1 text-right"><Counter value={draft.title} max={SEO_LIMITS.title} /></div>
        </Field>
        <Field label="SEO description (blank = automatic)">
          <textarea className={textareaClass} value={draft.description} maxLength={SEO_LIMITS.description} onChange={e => setDraft({ ...draft, description: e.target.value })} />
          <div className="mt-1 text-right"><Counter value={draft.description} max={SEO_LIMITS.description} /></div>
        </Field>
        <Field label="Social image (blank = panel photo)" hint="Shown when the link is shared on WhatsApp, Facebook, etc.">
          <ImageUploader value={draft.image} onChange={image => setDraft({ ...draft, image })} label="Social image" help="1200×630 works best." />
        </Field>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-line bg-raised px-3 py-2.5 text-sm text-white">
          Hide this panel from Google
          <Switch checked={draft.noindex} onChange={noindex => setDraft({ ...draft, noindex })} label="Hide from Google" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} disabled={!dirty || saving} onClick={() => onSave(draft)}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save this panel
          </button>
          <button type="button" className="inline-flex min-h-10 items-center rounded-md border border-line px-4 text-sm text-fg-muted hover:text-white" onClick={() => setDraft({ ...EMPTY_PRODUCT_SEO })}>
            Use automatic values
          </button>
        </div>
      </div>
      <Snippet title={resolved.title} description={resolved.description} url={`${typeof window === "undefined" ? "your-site" : window.location.host}/product/${panel.slug}`} />
    </div>
  );
}

export function SeoAdmin({ active }: { active: boolean }) {
  const utils = trpc.useUtils();
  const query = trpc.admin.seo.get.useQuery(undefined, { enabled: active });
  const saveGlobal = trpc.admin.seo.saveGlobal.useMutation();
  const saveProduct = trpc.admin.seo.saveProduct.useMutation();
  const [global, setGlobal] = useState<SeoSettings | null>(null);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (query.data) setGlobal(query.data.seo);
  }, [query.data]);

  const panels = (query.data?.products ?? []) as PanelRow[];
  const filtered = useMemo(
    () => panels.filter(p => !search.trim() || p.name.toLowerCase().includes(search.trim().toLowerCase())),
    [panels, search],
  );

  async function refresh() {
    await utils.admin.seo.get.invalidate();
    await utils.store.get.invalidate();
  }

  async function onSaveGlobal() {
    if (!global) return;
    setSavingGlobal(true);
    try {
      await saveGlobal.mutateAsync({
        titleTemplate: global.titleTemplate,
        homeTitle: global.homeTitle,
        defaultDescription: global.defaultDescription,
        ogImageUrl: global.ogImageUrl,
        noindexSite: global.noindexSite,
        googleVerification: global.googleVerification,
        analyticsId: global.analyticsId,
      });
      toast.success("SEO settings saved");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save SEO settings");
    } finally {
      setSavingGlobal(false);
    }
  }

  async function onSaveProduct(productId: string, seo: ProductSeo) {
    setSavingId(productId);
    try {
      await saveProduct.mutateAsync({ productId, seo });
      toast.success("Panel SEO saved");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save panel SEO");
    } finally {
      setSavingId(null);
    }
  }

  if (query.isLoading || !global || !query.data) {
    return <div className="flex items-center gap-2 py-10 text-fg-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading SEO…</div>;
  }

  const issues = query.data.issues;
  const errors = issues.filter(i => i.level === "error");
  const warns = issues.filter(i => i.level === "warn");

  return (
    <div className="space-y-6">
      <AdminSectionHeader title="SEO" description="Search and social settings for the storefront. Changes go live on the next page load." />

      {global.noindexSite ? (
        <div className="flex items-start gap-3 rounded-xl border border-brand/50 bg-brand/10 p-4 text-sm text-brand-soft">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          The whole site is set to hidden from Google. Turn this off when you want search engines to index the store again.
        </div>
      ) : null}

      <section className={`${cardClass} space-y-4 p-5`}>
        <h2 className="font-display text-lg font-bold text-white">Site-wide</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Title template" hint={`Use {name} for the panel or page name. Keep titles under ${SEO_LIMITS.title} characters.`}>
            <input className={inputClass} value={global.titleTemplate} maxLength={SEO_LIMITS.templateMax} onChange={e => setGlobal({ ...global, titleTemplate: e.target.value })} />
          </Field>
          <Field label="Home page title" hint={`Up to ${SEO_LIMITS.title} characters.`}>
            <input className={inputClass} value={global.homeTitle} maxLength={SEO_LIMITS.title} onChange={e => setGlobal({ ...global, homeTitle: e.target.value })} />
          </Field>
          <Field label="Google Analytics ID (optional)" hint="Leave empty to load no analytics.">
            <input className={inputClass} value={global.analyticsId} maxLength={SEO_LIMITS.analyticsMax} placeholder="G-XXXXXXX" onChange={e => setGlobal({ ...global, analyticsId: e.target.value.trim() })} />
          </Field>
        </div>
        <Field label="Home page description" hint="Shown in search results for the home page.">
          <textarea className={textareaClass} value={global.defaultDescription} maxLength={SEO_LIMITS.description} onChange={e => setGlobal({ ...global, defaultDescription: e.target.value })} />
          <div className="mt-1 text-right"><Counter value={global.defaultDescription} max={SEO_LIMITS.description} /></div>
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Default social image" hint="Used when a page has no image of its own. Empty = built-in card.">
            <ImageUploader value={global.ogImageUrl} onChange={ogImageUrl => setGlobal({ ...global, ogImageUrl })} label="Social image" help="1200×630 works best." />
          </Field>
          <Field label="Google Search Console code (optional)" hint="Paste only the content value of the verification meta tag.">
            <input className={inputClass} value={global.googleVerification} maxLength={SEO_LIMITS.verificationMax} onChange={e => setGlobal({ ...global, googleVerification: e.target.value.trim() })} />
          </Field>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-line bg-raised px-3 py-2.5 text-sm text-white">
          Hide the whole site from Google (noindex)
          <Switch checked={global.noindexSite} onChange={noindexSite => setGlobal({ ...global, noindexSite })} label="Hide whole site" />
        </label>
        <div className="flex justify-end">
          <button type="button" className={btnPrimary} disabled={savingGlobal} onClick={onSaveGlobal}>
            {savingGlobal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save site SEO
          </button>
        </div>
      </section>

      <section className={`${cardClass} p-5`}>
        <h2 className="font-display text-lg font-bold text-white">SEO health</h2>
        {issues.length === 0 ? (
          <p className="mt-2 text-sm text-fg-muted">Everything looks good.</p>
        ) : (
          <ul className="mt-3 space-y-1.5 text-sm">
            {[...errors, ...warns].map((issue, index) => (
              <li key={index} className={issue.level === "error" ? "text-brand-soft" : "text-fg-muted"}>
                <strong className="text-white">{issue.subject}:</strong> {issue.message}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-lg font-bold text-white">Panel pages</h2>
          <label className="relative block w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
            <input className={`${inputClass} pl-9`} placeholder="Find a panel" value={search} onChange={e => setSearch(e.target.value)} />
          </label>
        </div>
        {filtered.map(panel => {
          const current: ProductSeo = { ...EMPTY_PRODUCT_SEO, ...(global.products[panel.id] || {}) };
          return (
            <details key={panel.id} className={`${cardClass} p-4`}>
              <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm text-white">
                <span className="font-semibold">{panel.name}{panel.hidden ? <span className="ml-2 font-mono text-[10px] text-fg-muted">HIDDEN</span> : null}</span>
                <span className="truncate text-xs text-fg-muted">{resolveProductSeo(panel, { ...global, products: { [panel.id]: current } }).title}</span>
              </summary>
              <ProductSeoEditor
                panel={panel}
                value={current}
                seo={global}
                saving={savingId === panel.id}
                onSave={next => onSaveProduct(panel.id, next)}
              />
            </details>
          );
        })}
        {!filtered.length ? <p className="text-sm text-fg-muted">No panels match.</p> : null}
      </section>
    </div>
  );
}
