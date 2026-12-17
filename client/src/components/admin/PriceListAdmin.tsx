import { trpc } from "@/lib/trpc";
import { lkr } from "@/lib/format";
import { AdminSectionHeader, EmptyState, cardClass } from "./ui";

export function PriceListAdmin({ active = true }: { active?: boolean }) {
  const query = trpc.admin.products.list.useQuery(undefined, { enabled: active });
  const products = query.data ?? [];

  return (
    <div>
      <AdminSectionHeader
        title="Price list"
        description="Saved panel options and prices. This view is read-only; existing product prices are not changed here."
      />
      {query.isLoading ? <p className="text-sm text-fg-muted">Loading saved prices…</p> : query.isError ? (
        <div role="alert" className={`${cardClass} p-5`}>
          <p className="text-sm text-brand-soft">Saved prices could not be loaded.</p>
          <button type="button" onClick={() => void query.refetch()} className="mt-3 rounded-md border border-line px-3 py-2 text-xs text-white">Retry</button>
        </div>
      ) : products.length === 0 ? (
        <EmptyState title="No panels yet" body="Saved panel prices will appear here." />
      ) : (
        <div className="space-y-4">
          {products.map(product => (
            <section key={product.id} className={`${cardClass} overflow-hidden`}>
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div>
                  <h2 className="font-semibold text-white">{product.name}</h2>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted">{product.tag}</p>
                </div>
                <span className="text-xs text-fg-muted">{product.packages.length} options</span>
              </header>
              <ul className="divide-y divide-line">
                {product.packages.map(pkg => (
                  <li key={pkg.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="text-sm text-fg">{pkg.label}</span>
                    <span className="flex items-center gap-2 font-mono text-sm">
                      {pkg.compareAtPrice != null && pkg.compareAtPrice > pkg.price ? (
                        <span className="text-xs text-fg-muted line-through">{lkr(pkg.compareAtPrice)}</span>
                      ) : null}
                      <span className="font-semibold text-white">{lkr(pkg.price)}</span>
                      {pkg.compareAtPrice != null && pkg.compareAtPrice > pkg.price ? (
                        <span className="rounded bg-brand/15 px-1.5 py-0.5 text-[10px] text-brand-soft">Discount</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
