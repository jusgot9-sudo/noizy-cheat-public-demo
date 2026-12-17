import { ProductImage } from "./ProductImage";
import { platformOf, PLATFORM_LABEL } from "@shared/platform";
import { useEffect, useState } from "react";
import { MessageCircle, PlayCircle } from "lucide-react";
import type { ProductRecord, StoreSettings } from "@shared/store";
import { productAvailability } from "@shared/store";
import { lkr, orderMessage, safeSrc, waLink } from "@/lib/format";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ReviewVideo } from "./ReviewVideo";
import { PackagePicker } from "./PackagePicker";

export function ProductDetailsDialog({
  product,
  settings,
  open,
  onOpenChange,
  onOrder,
}: {
  product: ProductRecord | null;
  settings: StoreSettings;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOrder: (product: ProductRecord, packageId: string) => void;
}) {
  const [packageId, setPackageId] = useState("");

  useEffect(() => {
    setPackageId(product?.packages[0]?.id || "");
  }, [product?.id]);

  if (!product) return null;
  const selected = product.packages.find(item => item.id === packageId) || product.packages[0];
  const availability = productAvailability(product);
  const availableForOrder = availability === "online";
  const image = safeSrc(product.imageUrl);
  const message = selected
    ? orderMessage(settings.storeName, product.name, selected.label, selected.price)
    : `Hello ${settings.storeName}, is ${product.name} available?`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto border-line bg-surface p-0 sm:w-full">
        {image ? (
          <div className="relative aspect-[16/8] overflow-hidden bg-raised">
            <ProductImage src={image} alt={product.name} loading="eager" className="h-full w-full object-cover" platform={PLATFORM_LABEL[platformOf(product)]} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
            <span className="absolute bottom-3 left-4 rounded-full border border-brand/40 bg-black/80 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-brand-soft">
              {product.tag}
            </span>
          </div>
        ) : null}
        {product.gallery?.length ? (
          <div className="grid grid-cols-3 gap-2 px-4 pt-4 sm:grid-cols-4 sm:px-6">
            {product.gallery.map((src, index) => {
              const galleryImage = safeSrc(src);
              return galleryImage ? (
                <ProductImage
                  key={`${src}-${index}`}
                  src={galleryImage}
                  alt={`${product.name} gallery image ${index + 1}`}
                  className="aspect-square w-full rounded-md border border-line bg-raised object-cover"
                />
              ) : null;
            })}
          </div>
        ) : null}

        <div className="space-y-5 p-4 sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-2xl font-bold text-white sm:text-3xl">{product.name}</DialogTitle>
            <DialogDescription className="text-xs uppercase tracking-[0.12em] text-fg-muted">
              {product.compatibility || "Device compatibility not specified"} · {availability === "online" ? "Online" : availability === "maintenance" ? "Maintenance" : "Offline"}
            </DialogDescription>
          </DialogHeader>

          <p className="text-sm leading-relaxed text-white/85">{product.description}</p>
          {product.detail ? (
            <div className="rounded-lg border border-line bg-black/30 p-4">
              <h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand-soft">Panel details</h3>
              <p className="whitespace-pre-line text-sm leading-relaxed text-fg-muted">{product.detail}</p>
            </div>
          ) : null}

          {product.reviewVideoUrl ? (
            <section aria-label={`${product.name} customer review video`}>
              <h3 className="mb-2 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand-soft">
                <PlayCircle className="h-4 w-4" /> Product review
              </h3>
              <ReviewVideo url={product.reviewVideoUrl} title={`${product.name} review`} />
            </section>
          ) : null}

          <section>
            <h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-fg-muted">Available options · LKR</h3>
            <PackagePicker packages={product.packages} selectedId={selected?.id} onSelect={setPackageId} />
          </section>

          <a
            href={waLink(settings.whatsapp, message)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => selected && availableForOrder && onOrder(product, selected.id)}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand-soft"
          >
            <MessageCircle className="h-4 w-4" />
            {availableForOrder ? "Continue on WhatsApp" : "Ask about this panel"}
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
