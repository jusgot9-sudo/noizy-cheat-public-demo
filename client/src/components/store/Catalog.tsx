import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useLocation } from "wouter";
import type { ProductRecord, StoreSettings } from "@shared/store";
import { ProductCard } from "./ProductCard";
import { readBrowserStorage, writeBrowserStorage } from "@/lib/safeStorage";

const CATALOG_RETURN_KEY = "noizy-catalog-return";

function savedCatalogValue(key: "query" | "tag", fallback: string) {
  try {
    const value = readBrowserStorage(CATALOG_RETURN_KEY);
    return value ? (JSON.parse(value) as { query?: string; tag?: string })[key] || fallback : fallback;
  } catch {
    return fallback;
  }
}

export function Catalog({
  products,
  settings,
}: {
  products: ProductRecord[];
  settings: StoreSettings;
}) {
  const [query, setQuery] = useState(() => savedCatalogValue("query", ""));
  const [tag, setTag] = useState(() => savedCatalogValue("tag", "ALL"));
  const [, setLocation] = useLocation();

  const tags = useMemo(() => {
    const set = new Set(products.map(p => p.tag).filter(Boolean));
    return ["ALL", ...Array.from(set)];
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter(p => (tag === "ALL" ? true : p.tag === tag))
      .filter(p =>
        q
          ? [p.name, p.tag, p.description, p.compatibility].join(" ").toLowerCase().includes(q)
          : true
      )
      .sort(
        (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.sort - b.sort
      );
  }, [products, query, tag]);

  return (
    <section id="panels" className="scroll-mt-24 border-t border-line py-16 sm:py-20">
      <div className="container">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="kicker">{settings.catalogKicker || "> Live catalog"} · {products.length} panels</div>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {settings.catalogTitle || "Choose your panel"}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-fg-muted">
              {settings.catalogBody || "Compare available plans and prices in Sri Lankan rupees. Select a panel to check compatibility, then send an enquiry on WhatsApp."}
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Search by panel, device or category…"
              aria-label="Search panels"
              className="h-11 w-full rounded-md border border-line bg-surface pl-9 pr-9 text-sm text-white outline-none transition placeholder:text-fg-muted/70 focus:border-brand/70"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-fg-muted hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Panel categories">
          {tags.map(item => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tag === item}
              onClick={() => setTag(item)}
              className={`flex-none rounded-full border px-3.5 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                tag === item
                  ? "border-brand bg-brand text-white"
                  : "border-line bg-surface text-fg-muted hover:border-brand/50 hover:text-white"
              }`}
            >
              {item === "ALL" ? `All panels (${products.length})` : item}
            </button>
          ))}
        </div>

        {visible.length ? (
          <div className="mt-8 grid grid-cols-2 gap-2 sm:gap-4">
            {visible.map(product => (
              <ProductCard
                key={product.id}
                product={product}
                onViewDetails={() => {
                  const identifier = product.slug || product.id;
                  writeBrowserStorage(CATALOG_RETURN_KEY, JSON.stringify({ query, tag, scrollY: window.scrollY }));
                  setLocation(`/product/${encodeURIComponent(identifier)}`);
                }}
              />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-xl border border-dashed border-line bg-surface px-6 py-14 text-center">
            <p className="font-display text-xl font-semibold text-white">No panels match that search</p>
            <p className="mt-2 text-sm text-fg-muted">Try another name or clear the category filter.</p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setTag("ALL");
              }}
              className="mt-5 inline-flex min-h-10 items-center rounded-md border border-line px-4 text-sm text-white transition hover:border-brand/60"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
