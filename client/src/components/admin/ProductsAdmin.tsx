import { ProductImage } from "@/components/store/ProductImage";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Power,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { readBrowserStorage, removeBrowserStorage, writeBrowserStorage } from "@/lib/safeStorage";
import { lkr, safeSrc, slugify } from "@/lib/format";
import { productAvailability, type PackageOption, type ProductAvailability, type ProductRecord } from "@shared/store";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GalleryUploader, ImageUploader } from "./ImageUploader";
import { ReviewVideoUploader } from "./ReviewVideoUploader";
import { platformOf } from "@shared/platform";
import {
  AdminSectionHeader,
  ControlRow,
  EmptyState,
  Field,
  StatusBadge,
  btnDanger,
  btnGhost,
  btnPrimary,
  cardClass,
  inputClass,
  selectClass,
  textareaClass,
} from "./ui";

const TAGS = ["VPN PANEL", "MENU IPA", "EXTERNAL IPA", "G BOX / ESIGN", "SOCIAL SERVICE", "SERVICE"];
const PRODUCT_EDITOR_KEY = "noizy-admin-product-editor-v1";

function readProductEditor(): { open: boolean; product: ProductRecord } | null {
  try {
    const value = readBrowserStorage(PRODUCT_EDITOR_KEY);
    const saved = value ? JSON.parse(value) as { open?: boolean; product?: ProductRecord } : null;
    return saved?.open && saved.product && Array.isArray(saved.product.packages)
      ? { open: true, product: saved.product }
      : null;
  } catch {
    return null;
  }
}

function newPackage(): PackageOption {
  return { id: `pkg-${Math.random().toString(36).slice(2, 8)}`, label: "1 Day", price: 0 };
}

function emptyProduct(sort: number): ProductRecord {
  return {
    id: "",
    slug: "",
    name: "",
    tag: "VPN PANEL",
    description: "",
    compatibility: "iOS • Android",
    detail: "",
    reviewVideoUrl: "",
    imageUrl: "",
    gallery: [],
    packages: [newPackage()],
    featured: false,
    hidden: false,
    inStock: true,
    availability: "online",
    sort,
  };
}

export function ProductsAdmin({ active = true }: { active?: boolean }) {
  const [restoredEditor] = useState(readProductEditor);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<ProductRecord | null>(restoredEditor?.product ?? null);
  const [open, setOpen] = useState(restoredEditor?.open ?? false);
  const list = trpc.admin.products.list.useQuery(undefined, { enabled: active });
  const utils = trpc.useUtils();
  const update = trpc.admin.products.update.useMutation();
  const remove = trpc.admin.products.remove.useMutation();
  const reorder = trpc.admin.products.reorder.useMutation();

  useEffect(() => {
    try {
      if (open && editing) writeBrowserStorage(PRODUCT_EDITOR_KEY, JSON.stringify({ open: true, product: editing }));
      else removeBrowserStorage(PRODUCT_EDITOR_KEY);
    } catch { /* editor still works without browser storage */ }
  }, [editing, open]);

  function refresh() {
    utils.admin.products.list.invalidate();
    utils.admin.overview.invalidate();
    utils.store.get.invalidate();
  }

  const products = list.data ?? [];
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(p => !q || [p.name, p.tag, p.compatibility].join(" ").toLowerCase().includes(q));
  }, [products, query]);

  function startNew() {
    setEditing(emptyProduct(products.length + 1));
    setOpen(true);
  }

  async function toggleHidden(product: ProductRecord) {
    try {
      await update.mutateAsync({ ...product, hidden: !product.hidden });
      toast.success(product.hidden ? "Panel is now live" : "Panel hidden from the store");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the panel");
    }
  }

  async function toggleFeatured(product: ProductRecord) {
    try {
      await update.mutateAsync({ ...product, featured: !product.featured });
      toast.success(product.featured ? "Highlight removed" : "Panel highlighted as HOT");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the highlight");
    }
  }

  async function toggleStock(product: ProductRecord) {
    try {
      const nextAvailability = productAvailability(product) === "online" ? "offline" : "online";
      await update.mutateAsync({ ...product, availability: nextAvailability, inStock: nextAvailability === "online" });
      toast.success(nextAvailability === "online" ? "Panel marked online" : "Panel marked offline");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update panel status");
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= products.length) return;
    const ids = products.map(p => p.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await reorder.mutateAsync({ ids });
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reorder panels");
    }
  }

  async function deletePanel(product: ProductRecord) {
    if (!window.confirm(`Delete “${product.name}”? This cannot be undone.`)) return;
    try {
      await remove.mutateAsync({ id: product.id });
      toast.success("Panel deleted");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the panel");
    }
  }

  return (
    <div>
      <AdminSectionHeader
        title="Panels"
        description="Create panels, edit prices and photos, reorder the catalog, or hide a panel without deleting it."
        action={
          <button type="button" onClick={startNew} className={btnPrimary}>
            <Plus className="h-4 w-4" />
            New panel
          </button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search panels"
            className={`${inputClass} pl-9`}
            aria-label="Search panels"
          />
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
          {products.length} panels · {products.filter(p => !p.hidden).length} live
        </p>
      </div>

      {list.isLoading ? (
        <p className="text-sm text-fg-muted">Loading panels…</p>
      ) : list.isError ? (
        <div role="alert" className={`${cardClass} p-5`}>
          <p className="text-sm text-brand-soft">Panels could not be loaded.</p>
          <button type="button" onClick={() => void list.refetch()} className={`${btnGhost} mt-3`}>Retry</button>
        </div>
      ) : visible.length ? (
        <div className={`${cardClass} overflow-hidden`}>
          <ul className="divide-y divide-line">
            {visible.map(product => {
              const index = products.findIndex(p => p.id === product.id);
              const image = safeSrc(product.imageUrl);
              const min = product.packages.length
                ? Math.min(...product.packages.map(p => p.price))
                : 0;
              return (
                <li key={product.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                  <div className="h-12 w-12 flex-none overflow-hidden rounded-md border border-line bg-raised">
                    {image ? (
                      <ProductImage src={image} alt={product.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full w-full place-items-center font-display text-sm font-bold text-brand/70">
                        {product.name.slice(0, 1)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-white">{product.name}</p>
                      {product.featured ? <StatusBadge tone="brand">Hot</StatusBadge> : null}
                      {product.hidden ? <StatusBadge tone="muted">Hidden</StatusBadge> : <StatusBadge tone="ok">Live</StatusBadge>}
                      <StatusBadge tone={productAvailability(product) === "online" ? "ok" : productAvailability(product) === "maintenance" ? "brand" : "muted"}>{productAvailability(product) === "online" ? "Online" : productAvailability(product) === "maintenance" ? "Maintenance" : "Offline"}</StatusBadge>
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-fg-muted">
                      {product.tag} · {product.packages.length} options · from {lkr(min)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index <= 0}
                      className="grid h-8 w-8 place-items-center rounded-md border border-line text-fg-muted transition hover:text-white disabled:opacity-30"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index >= products.length - 1}
                      className="grid h-8 w-8 place-items-center rounded-md border border-line text-fg-muted transition hover:text-white disabled:opacity-30"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFeatured(product)}
                      className={`grid h-8 w-8 place-items-center rounded-md border transition ${
                        product.featured
                          ? "border-brand/50 bg-brand/10 text-brand shadow-[0_0_14px_rgb(var(--brand-rgb)/0.18)]"
                          : "border-line text-fg-muted hover:text-white"
                      }`}
                      aria-label={product.featured ? "Remove highlight" : "Highlight panel"}
                      aria-pressed={product.featured}
                      title={product.featured ? "Remove HOT highlight" : "Highlight as HOT"}
                    >
                      <Star className={`h-3.5 w-3.5 ${product.featured ? "fill-brand" : ""}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHidden(product)}
                      className={`grid h-8 w-8 place-items-center rounded-md border transition ${
                        product.hidden
                          ? "border-line bg-raised text-fg-muted"
                          : "border-ok/35 bg-ok/[0.06] text-ok"
                      }`}
                      aria-label={product.hidden ? "Show panel" : "Hide panel"}
                      aria-pressed={!product.hidden}
                      title={product.hidden ? "Show in store" : "Hide from store"}
                    >
                      {product.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStock(product)}
                      className={`grid h-8 w-8 place-items-center rounded-md border transition ${
                        productAvailability(product) === "online"
                          ? "border-ok/35 bg-ok/[0.06] text-ok"
                          : "border-line bg-raised text-fg-muted hover:text-white"
                      }`}
                      aria-label={productAvailability(product) === "online" ? "Mark panel offline" : "Mark panel online"}
                      aria-pressed={productAvailability(product) === "online"}
                      title={productAvailability(product) === "online" ? "Mark offline" : "Mark online"}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(product);
                        setOpen(true);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs text-white transition hover:border-brand/60"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePanel(product)}
                      className="grid h-8 w-8 place-items-center rounded-md border border-brand/30 text-brand-soft transition hover:bg-brand/10"
                      aria-label="Delete panel"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <EmptyState
          title="No panels found"
          body={query ? "Try a different search." : "Add your first panel to start selling."}
          action={
            <button type="button" onClick={startNew} className={btnPrimary}>
              <Plus className="h-4 w-4" /> New panel
            </button>
          }
        />
      )}

      {open ? (
        <ProductEditor
          key={editing?.id || "new"}
          product={editing}
          open={open && active}
          onOpenChange={setOpen}
          onDraftChange={setEditing}
          onSaved={() => {
            refresh();
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function ProductEditor({
  product,
  open,
  onOpenChange,
  onDraftChange,
  onSaved,
}: {
  product: ProductRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDraftChange: (draft: ProductRecord) => void;
  onSaved: () => void;
}) {
  const isNew = !product?.id;
  const [draft, setDraft] = useState<ProductRecord>(product ?? emptyProduct(1));
  const [busy, setBusy] = useState(false);
  const create = trpc.admin.products.create.useMutation();
  const update = trpc.admin.products.update.useMutation();

  useEffect(() => {
    if (product) setDraft(product);
  }, [product]);

  function patch(patchValue: Partial<ProductRecord>) {
    const next = { ...draft, ...patchValue };
    setDraft(next);
    onDraftChange(next);
  }

  function patchPackage(index: number, patchValue: Partial<PackageOption>) {
    const next = {
      ...draft,
      packages: draft.packages.map((pkg, i) => (i === index ? { ...pkg, ...patchValue } : pkg)),
    };
    setDraft(next);
    onDraftChange(next);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const name = draft.name.trim();
    const description = draft.description.trim();
    if (!name || !description) {
      toast.error("Name and short description are required.");
      return;
    }
    if (!draft.packages.length || draft.packages.some(p => !p.label.trim())) {
      toast.error("Add at least one option with a label.");
      return;
    }
    if (draft.packages.some(p => p.compareAtPrice != null && Math.round(Number(p.compareAtPrice)) <= Math.round(Number(p.price)))) {
      toast.error("Each original price must be greater than its current price.");
      return;
    }
    const payload: ProductRecord = {
      ...draft,
      name,
      description,
      slug: slugify(draft.slug || name),
      tag: draft.tag.trim() || "PANEL",
      packages: draft.packages.map(p => {
        const price = Math.max(0, Math.round(Number(p.price) || 0));
        const compareAtPrice = p.compareAtPrice == null ? undefined : Math.max(0, Math.round(Number(p.compareAtPrice) || 0));
        return {
          ...p,
          label: p.label.trim(),
          price,
          ...(compareAtPrice !== undefined ? { compareAtPrice } : {}),
        };
      }),
    };
    setBusy(true);
    try {
      if (isNew) {
        await create.mutateAsync({ ...payload, id: undefined });
        toast.success("Panel created");
      } else {
        await update.mutateAsync({ ...payload, id: payload.id });
        toast.success("Panel saved");
      }
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the panel");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto border-line bg-surface p-0 sm:w-full">
        <form onSubmit={save}>
          <DialogHeader className="border-b border-line px-5 py-4 text-left sm:px-6">
            <DialogTitle className="font-display text-xl font-bold text-white">
              {isNew ? "New panel" : `Edit ${draft.name || "panel"}`}
            </DialogTitle>
            <DialogDescription className="text-xs text-fg-muted">
              Changes appear on the storefront immediately after saving.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 px-5 py-5 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Panel name">
                <input value={draft.name} onChange={e => patch({ name: e.target.value })} className={inputClass} placeholder="X reg" maxLength={140} required />
              </Field>
              <Field label="Category">
                <input
                  value={draft.tag}
                  onChange={e => patch({ tag: e.target.value })}
                  className={inputClass}
                  list="panel-tags"
                  maxLength={60}
                  required
                />
                <datalist id="panel-tags">
                  {TAGS.map(tag => (
                    <option key={tag} value={tag} />
                  ))}
                </datalist>
              </Field>
              <Field label="Platform badge" hint="Choose what appears on the product card. Keep version or device notes below if needed.">
                <select
                  value={platformOf(draft)}
                  onChange={e => {
                    const compatibility = e.target.value === "ios" ? "iOS" : e.target.value === "android" ? "Android" : e.target.value === "both" ? "iOS • Android" : "External";
                    patch({ compatibility });
                  }}
                  className={selectClass}
                  aria-label="Platform badge"
                >
                  <option value="ios">iOS</option>
                  <option value="android">Android</option>
                  <option value="both">iOS + Android</option>
                  <option value="external">External / other</option>
                </select>
              </Field>
              <Field label="Device / compatibility details">
                <input value={draft.compatibility} onChange={e => patch({ compatibility: e.target.value })} className={inputClass} placeholder="e.g. iOS 17 • Android 13" maxLength={140} />
              </Field>
              <Field label="Slug (URL name)">
                <input value={draft.slug} onChange={e => patch({ slug: e.target.value })} className={inputClass} placeholder="auto from name" maxLength={140} />
              </Field>
              <Field label="Short description" className="sm:col-span-2" hint="Shown on the panel card (two lines).">
                <textarea value={draft.description} onChange={e => patch({ description: e.target.value })} className={textareaClass} maxLength={2000} required />
              </Field>
              <Field label="Details" className="sm:col-span-2" hint="Shown on this panel's dedicated product page.">
                <textarea value={draft.detail} onChange={e => patch({ detail: e.target.value })} className={textareaClass} maxLength={4000} />
              </Field>
              <Field label="Product review video URL" className="sm:col-span-2" hint="HTTPS YouTube link or direct MP4/WebM URL. It plays on the product page; leave blank to omit it.">
                <input value={draft.reviewVideoUrl ?? ""} onChange={e => patch({ reviewVideoUrl: e.target.value.trim() })} className={inputClass} type="text" inputMode="url" placeholder="https://youtu.be/... or https://.../review.mp4" maxLength={2048} />
                <ReviewVideoUploader value={draft.reviewVideoUrl ?? ""} onChange={url => patch({ reviewVideoUrl: url })} />
              </Field>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <ImageUploader value={draft.imageUrl} onChange={url => patch({ imageUrl: url })} label="Main photo" />
              <GalleryUploader value={draft.gallery} onChange={urls => patch({ gallery: urls })} />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
                  Options, prices & discounts ({draft.packages.length})
                </span>
                <button
                  type="button"
                  onClick={() => patch({ packages: [...draft.packages, newPackage()] })}
                  className="inline-flex items-center gap-1 text-xs text-brand-soft transition hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add option
                </button>
              </div>
              <p className="mb-3 text-xs text-fg-muted">Set the current customer price. Add an original price only when offering a discount.</p>
              <div className="space-y-3">
                {draft.packages.map((pkg, index) => (
                  <div key={pkg.id} className="grid grid-cols-2 gap-2 rounded-md border border-line bg-black/20 p-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem]">
                    <input
                      value={pkg.label}
                      onChange={e => patchPackage(index, { label: e.target.value })}
                      className={`${inputClass} col-span-2 sm:col-span-1`}
                      placeholder="1 Day / 200 Likes"
                      maxLength={40}
                      aria-label={`Option ${index + 1} label`}
                    />
                    <div className="relative min-w-0">
                      <label className="mb-1 block font-mono text-[9px] uppercase tracking-wider text-fg-muted">Current price</label>
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[10px] text-fg-muted">Rs.</span>
                      <input
                        type="number"
                        min={0}
                        value={pkg.price}
                        onChange={e => patchPackage(index, { price: Number(e.target.value) })}
                        className={`${inputClass} mt-0 pl-9`}
                        aria-label={`Option ${index + 1} current price`}
                      />
                    </div>
                    <div className="relative min-w-0">
                      <label className="mb-1 block font-mono text-[9px] uppercase tracking-wider text-fg-muted">Original price</label>
                      <span className="pointer-events-none absolute left-3 top-[calc(50%+0.35rem)] -translate-y-1/2 font-mono text-[10px] text-fg-muted">Rs.</span>
                      <input
                        type="number"
                        min={0}
                        value={pkg.compareAtPrice ?? ""}
                        onChange={e => patchPackage(index, { compareAtPrice: e.target.value === "" ? undefined : Number(e.target.value) })}
                        className={`${inputClass} mt-0 pl-9`}
                        aria-label={`Option ${index + 1} original price`}
                        placeholder="Optional"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => patch({ packages: draft.packages.filter((_, i) => i !== index) })}
                      disabled={draft.packages.length <= 1}
                      className="col-span-2 grid h-10 w-10 place-self-end place-items-center rounded-md border border-line text-fg-muted transition hover:text-brand disabled:opacity-30 sm:col-span-1 sm:self-end"
                      aria-label="Remove option"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Sort order" hint="Lower numbers appear first.">
                <input
                  type="number"
                  min={0}
                  value={draft.sort}
                  onChange={e => patch({ sort: Number(e.target.value) })}
                  className={inputClass}
                />
              </Field>
              <div className="hidden sm:block" />
            </div>

            <div className="grid gap-2">
              <ControlRow
                icon={Star}
                title="Highlight"
                description="HOT badge + red glow"
                checked={draft.featured}
                onChange={value => patch({ featured: value })}
              />
              <ControlRow
                icon={BadgeCheck}
                title="Online"
                description="Show this panel as available to buyers"
                checked={productAvailability(draft) === "online"}
                onChange={value => {
                  const availability: ProductAvailability = value ? "online" : "offline";
                  patch({ availability, inStock: value });
                }}
              />
              <Field label="Product availability">
                <select
                  value={productAvailability(draft)}
                  onChange={event => {
                    const availability = event.target.value as ProductAvailability;
                    patch({ availability, inStock: availability === "online" });
                  }}
                  className={selectClass}
                >
                  <option value="online">Online</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="offline">Offline</option>
                </select>
              </Field>
              <ControlRow
                icon={EyeOff}
                title="Hidden"
                description="Remove from the store"
                checked={draft.hidden}
                onChange={value => patch({ hidden: value })}
                onLabel="Hidden"
                offLabel="Visible"
              />
            </div>
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-deep/95 px-5 py-3 backdrop-blur sm:px-6">
            <button type="button" onClick={() => onOpenChange(false)} className={btnGhost}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isNew ? "Create panel" : "Save panel"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
