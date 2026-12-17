import { ProductImage } from "@/components/store/ProductImage";
import { platformOf, PLATFORM_LABEL } from "@shared/platform";
import { useEffect, useLayoutEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, MessageCircle, PlayCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { productAvailability } from "@shared/store";
import { PackagePicker } from "@/components/store/PackagePicker";
import { lkr, orderMessage, safeSrc, waLink } from "@/lib/format";
import { ReviewVideo } from "@/components/store/ReviewVideo";
import { SeasonalOverlay } from "@/components/store/Seasonal";
import NotFound from "./NotFound";

export default function ProductPage() {
  const params = useParams<{ slug: string }>();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [params.slug]);
  const query = trpc.store.get.useQuery(undefined, { staleTime: 60_000, refetchOnWindowFocus: true });
  // Fetched separately from the catalog: this keeps working even while the store is paused for
  // maintenance, so a direct product link stays reachable even though Home/the catalog are hidden.
  const productQuery = trpc.store.product.useQuery({ slug: params.slug }, { enabled: Boolean(params.slug) });
  const order = trpc.store.order.useMutation();
  const [packageId, setPackageId] = useState("");
  const [photoIndex, setPhotoIndex] = useState(0);

  const store = query.data;
  const product = productQuery.data ?? undefined;
  const selected = product?.packages.find(item => item.id === packageId) || product?.packages[0];
  const availability = product ? productAvailability(product) : "offline";
  const availableForOrder = availability === "online";
  const photos = product ? [product.imageUrl, ...product.gallery].map(safeSrc).filter(Boolean) : [];

  useEffect(() => {
    if (!product) return;
    const previousTitle = document.title;
    const publicUrl = `https://noizycheat.store/product/${encodeURIComponent(product.slug)}`;
    const description = `${product.description} ${product.compatibility || ""}`.trim().slice(0, 155);
    const image = product.imageUrl.startsWith("https://")
      ? product.imageUrl
      : `https://noizycheat.store${product.imageUrl.startsWith("/") ? product.imageUrl : `/${product.imageUrl}`}`;
    const metaValues: Array<[string, string, string]> = [
      ["name", "description", description],
      ["property", "og:type", "product"],
      ["property", "og:title", `${product.name} — NOIZY CHEAT`],
      ["property", "og:description", description],
      ["property", "og:url", publicUrl],
      ["property", "og:image", image],
      ["name", "twitter:title", `${product.name} — NOIZY CHEAT`],
      ["name", "twitter:description", description],
      ["name", "twitter:image", image],
    ];
    const original = metaValues.map(([attribute, key]) => {
      const selector = `meta[${attribute}="${key}"]`;
      const existing = document.head.querySelector<HTMLMetaElement>(selector);
      return { selector, content: existing?.content, existing };
    });
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const previousCanonical = canonical?.href;
    const canonicalLink = canonical || document.createElement("link");
    canonicalLink.rel = "canonical";
    canonicalLink.href = publicUrl;
    if (!canonical) document.head.appendChild(canonicalLink);
    for (const [attribute, key, content] of metaValues) {
      const selector = `meta[${attribute}="${key}"]`;
      const meta = document.head.querySelector<HTMLMetaElement>(selector) || document.createElement("meta");
      meta.setAttribute(attribute, key);
      meta.content = content;
      if (!meta.isConnected) document.head.appendChild(meta);
    }
    document.title = `${product.name} — NOIZY CHEAT`;
    return () => {
      document.title = previousTitle;
      for (const item of original) {
        if (item.existing && item.content !== undefined) item.existing.content = item.content;
        else document.head.querySelector(item.selector)?.remove();
      }
      if (previousCanonical) canonicalLink.href = previousCanonical;
      else canonicalLink.remove();
    };
  }, [product?.id, product?.name]);

  useEffect(() => {
    setPackageId(product?.packages[0]?.id || "");
    setPhotoIndex(0);
  }, [product?.id]);

  if (query.isLoading || productQuery.isLoading) {
    return <div className="grid min-h-screen place-items-center bg-ink text-sm text-fg-muted">Loading product…</div>;
  }
  if (query.isError || !store) return <NotFound />;
  // A product page stays open during maintenance (it's fetched separately from the catalog above);
  // only a missing/removed product falls through to NotFound.
  if (productQuery.isError || !product) return <NotFound />;

  const message = selected
    ? orderMessage(store.settings.storeName, product.name, selected.label, selected.price)
    : `Hello ${store.settings.storeName}, is ${product.name} available?`;

  return (
    <div className="scanlines relative isolate min-h-screen overflow-hidden bg-ink text-foreground">
      <SeasonalOverlay settings={store.settings} fullPage snowOnly />
      <main className="relative z-[1] mx-auto w-full max-w-6xl px-4 pb-36 pt-5 sm:px-6 sm:pb-14 sm:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line px-3 text-sm text-white transition hover:border-brand/50">
            <ArrowLeft className="h-4 w-4" /> Back to store
          </Link>
          <Link href="/" className="font-display text-xs font-bold uppercase tracking-[0.2em] text-brand-soft">NOIZY CHEAT</Link>
        </div>

        <article className="mt-6 grid gap-7 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
          <div>
            {photos.length ? (
              <>
                {/* Whole picture, never cropped: product images are square, so show them square. */}
                <div className="overflow-hidden rounded-xl border border-line bg-black">
                  <ProductImage src={photos[Math.min(photoIndex, photos.length - 1)]} alt={product.name} loading="eager" platform={PLATFORM_LABEL[platformOf(product)]} className="aspect-square max-h-[78svh] w-full object-contain" />
                </div>
                {photos.length > 1 ? (
                  <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Product photos">
                    {photos.map((photo, index) => (
                      <button
                        key={`${photo}-${index}`}
                        type="button"
                        onClick={() => setPhotoIndex(index)}
                        aria-label={`Show photo ${index + 1}`}
                        aria-pressed={index === photoIndex}
                        className={`h-16 w-16 flex-none touch-manipulation overflow-hidden rounded-md border-2 bg-black transition sm:h-20 sm:w-20 ${index === photoIndex ? "border-brand" : "border-line opacity-80"}`}
                      >
                        <ProductImage src={photo} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="grid aspect-square place-items-center rounded-xl border border-line bg-surface font-display text-7xl font-bold text-brand/70">{product.name.slice(0, 1)}</div>
            )}
          </div>

          <div className="space-y-5">
            <div>
              <div className="kicker">{product.tag} · {availability === "online" ? "Online" : availability === "maintenance" ? "Maintenance" : "Offline"}</div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <h1 className="min-w-0 flex-1 break-words font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{product.name}</h1>
                <a href={waLink(store.settings.whatsapp, message)} target="_blank" rel="noopener noreferrer"
                  onClick={() => availableForOrder && selected && order.mutate({ productId: product.id, packageId: selected.id })}
                  className="hidden min-h-11 flex-none items-center justify-center gap-2 rounded-md bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-soft sm:inline-flex">
                  <MessageCircle className="h-4 w-4" /> {availableForOrder ? "Continue on WhatsApp" : "Ask about this panel"}
                </a>
              </div>
            <p className="mt-2 text-sm text-fg-muted">{product.compatibility || "Compatibility details haven’t been added yet. Message us to check your device."}</p>
            </div>

            {/* Prices first: on a phone nobody should have to scroll past the video to find them. */}
            <section>
              <h2 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-fg-muted">Choose a plan · prices in LKR</h2>
              <PackagePicker packages={product.packages} selectedId={selected?.id} onSelect={setPackageId} />
            </section>

            <p className="whitespace-pre-line text-[15px] leading-relaxed text-white/90 sm:text-sm">{product.description}</p>
            {product.detail ? (
              <section className="rounded-lg border border-line bg-surface/80 p-4">
                <h2 className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand-soft">Panel details</h2>
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-fg-muted sm:text-sm">{product.detail}</p>
              </section>
            ) : null}

            {product.reviewVideoUrl ? (
              <section aria-label={`${product.name} customer review video`}>
                <h2 className="mb-2 flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand-soft">
                  <PlayCircle className="h-4 w-4" /> Product review
                </h2>
                <ReviewVideo url={product.reviewVideoUrl} title={`${product.name} review`} />
              </section>
            ) : null}
          </div>
        </article>
      </main>

      {/* Phone only: the chosen option, its price and the buy button stay on screen while scrolling. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-brand/30 bg-black/90 px-4 pt-3 backdrop-blur sm:hidden" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}>
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-fg-muted">{selected?.label || product.name}</p>
            <p className="font-mono text-lg font-bold leading-tight text-white">{selected ? lkr(selected.price) : "—"}</p>
          </div>
          <a href={waLink(store.settings.whatsapp, message)} target="_blank" rel="noopener noreferrer"
            onClick={() => availableForOrder && selected && order.mutate({ productId: product.id, packageId: selected.id })}
            className="inline-flex min-h-12 flex-none touch-manipulation items-center justify-center gap-2 rounded-md bg-brand px-5 text-sm font-semibold text-white active:bg-brand-soft">
            <MessageCircle className="h-4 w-4" /> {availableForOrder ? "Continue on WhatsApp" : "Ask about this panel"}
          </a>
        </div>
      </div>
    </div>
  );
}
