import { useMemo, useState } from "react";
import { Check, Clipboard, Copy, Loader2, Sparkles, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { lkr } from "@/lib/format";
import {
  AdminSectionHeader,
  EmptyState,
  Field,
  btnGhost,
  btnPrimary,
  cardClass,
  inputClass,
  selectClass,
  textareaClass,
} from "./ui";

const languageOptions = [
  ["english", "English"],
  ["sinhala", "සිංහල"],
  ["tamil", "தமிழ்"],
  ["mixed", "Simple English + Sinhala-friendly"],
] as const;

const toneOptions = [
  ["clean", "Clean and direct"],
  ["bold", "Bold seller style"],
  ["friendly", "Friendly and helpful"],
] as const;

type CopyFieldProps = {
  label: string;
  value: string;
  onCopy: () => void;
  copied: boolean;
  multiline?: boolean;
};

function CopyField({ label, value, onCopy, copied, multiline = false }: CopyFieldProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">{label}</span>
        <button type="button" onClick={onCopy} className="inline-flex items-center gap-1 text-[11px] text-brand-soft transition hover:text-white">
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {multiline ? (
        <textarea readOnly value={value} className={`${textareaClass} min-h-28`} />
      ) : (
        <input readOnly value={value} className={inputClass} />
      )}
    </div>
  );
}

export function AICopyAdmin({ active = true }: { active?: boolean }) {
  const productsQuery = trpc.admin.products.list.useQuery(undefined, { enabled: active });
  const generate = trpc.admin.ai.generateProductCopy.useMutation();
  const updateProduct = trpc.admin.products.update.useMutation();
  const utils = trpc.useUtils();
  const [productId, setProductId] = useState("");
  const [language, setLanguage] = useState<(typeof languageOptions)[number][0]>("english");
  const [tone, setTone] = useState<(typeof toneOptions)[number][0]>("clean");
  const [brief, setBrief] = useState("");
  const [copied, setCopied] = useState("");

  const products = productsQuery.data ?? [];
  const selectedId = productId || products[0]?.id || "";
  const selected = useMemo(() => products.find(product => product.id === selectedId), [products, selectedId]);
  const result = generate.data;
  const resultProduct = result ? products.find(product => product.id === result.productId) : selected;

  async function generateCopy(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId) {
      toast.error("Choose a panel first.");
      return;
    }
    try {
      await generate.mutateAsync({ productId: selectedId, language, tone, brief: brief.trim() });
      setCopied("");
      toast.success("Fresh storefront copy is ready");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not generate copy");
    }
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(current => (current === key ? "" : current)), 1500);
    } catch {
      toast.error("Clipboard access is unavailable. Select and copy the text manually.");
    }
  }

  async function applyToPanel() {
    if (!result || !resultProduct) return;
    try {
      await updateProduct.mutateAsync({
        ...resultProduct,
        description: result.shortDescription,
        detail: result.detail,
      });
      await Promise.all([utils.admin.products.list.invalidate(), utils.store.get.invalidate()]);
      toast.success(`${resultProduct.name} copy applied to the storefront`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not apply the copy");
    }
  }

  return (
    <div className="pb-24">
      <AdminSectionHeader
        title="Manus AI copy desk"
        description="Generate accurate panel descriptions, details and a WhatsApp starter without exposing an API key to the browser."
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-brand-soft">
            <Sparkles className="h-3.5 w-3.5" /> Server-side AI
          </span>
        }
      />

      {productsQuery.isLoading ? <p className="text-sm text-fg-muted">Loading panels…</p> : null}
      {productsQuery.isError ? <EmptyState title="Could not load panels" body="Reload the admin panel and try again." /> : null}
      {!productsQuery.isLoading && !productsQuery.isError && !products.length ? (
        <EmptyState title="Add a panel first" body="The AI copy desk uses your saved panel facts so it does not invent prices or features." />
      ) : null}

      {products.length ? (
        <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
          <form onSubmit={generateCopy} className={`${cardClass} p-5 sm:p-6`}>
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-lg border border-brand/35 bg-brand/10 text-brand">
                <WandSparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Create product copy</h2>
                <p className="mt-1 text-xs leading-relaxed text-fg-muted">Only saved panel facts are sent to Manus AI. Nothing is published until you apply or save it.</p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <Field label="Panel">
                <select value={selectedId} onChange={event => { setProductId(event.target.value); generate.reset(); }} className={selectClass}>
                  {products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.tag}</option>)}
                </select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Language">
                  <select value={language} onChange={event => setLanguage(event.target.value as typeof language)} className={selectClass}>
                    {languageOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Field>
                <Field label="Tone">
                  <select value={tone} onChange={event => setTone(event.target.value as typeof tone)} className={selectClass}>
                    {toneOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Extra direction" hint="Optional: mention a real selling angle, audience or wording preference.">
                <textarea value={brief} onChange={event => setBrief(event.target.value)} className={textareaClass} maxLength={500} placeholder="Example: Keep it short and highlight clear LKR durations." />
              </Field>
              {selected ? (
                <div className="rounded-lg border border-line bg-black/30 p-3">
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-fg-muted">Facts used</p>
                  <p className="mt-2 text-xs text-white">{selected.compatibility || "Compatibility not set"}</p>
                  <p className="mt-1 text-[11px] text-fg-muted">{selected.packages.map(pkg => `${pkg.label} · ${lkr(pkg.price)}`).join("  /  ")}</p>
                </div>
              ) : null}
              <button type="submit" disabled={generate.isPending || !selectedId} className={`${btnPrimary} w-full`}>
                {generate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {generate.isPending ? "Writing copy…" : "Generate with Manus AI"}
              </button>
              <p className="text-[11px] leading-relaxed text-fg-muted">AI output is a draft. Check it before saving, especially availability wording and language.</p>
            </div>
          </form>

          <section className={`${cardClass} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Generated copy</h2>
                <p className="mt-1 text-xs text-fg-muted">Copy each block or apply the description and details to the selected panel.</p>
              </div>
              {result ? (
                <button type="button" onClick={applyToPanel} disabled={updateProduct.isPending} className={btnGhost}>
                  {updateProduct.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clipboard className="h-4 w-4" />}
                  Apply to panel
                </button>
              ) : null}
            </div>

            {result ? (
              <div className="mt-5 space-y-4">
                <CopyField label="Short description" value={result.shortDescription} onCopy={() => copyValue("short", result.shortDescription)} copied={copied === "short"} multiline />
                <CopyField label="Details" value={result.detail} onCopy={() => copyValue("detail", result.detail)} copied={copied === "detail"} multiline />
                <CopyField label="WhatsApp starter" value={result.whatsappMessage} onCopy={() => copyValue("whatsapp", result.whatsappMessage)} copied={copied === "whatsapp"} multiline />
              </div>
            ) : (
              <div className="mt-5 grid min-h-72 place-items-center rounded-lg border border-dashed border-line bg-black/20 px-6 text-center">
                <div>
                  <Sparkles className="mx-auto h-8 w-8 text-brand/60" />
                  <p className="mt-3 text-sm font-medium text-white">Your copy will appear here</p>
                  <p className="mt-1 text-xs text-fg-muted">Pick a panel, choose a language, then generate a draft.</p>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
