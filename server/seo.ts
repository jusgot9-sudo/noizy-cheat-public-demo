import type { ProductRecord } from "../shared/store";

export function absoluteUrl(origin: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Keep crawler access limited to the public data needed to render the storefront. */
export function buildRobotsTxt(noindexSite: boolean, sitemapUrl: string): string {
  const lines = ["User-agent: *"];
  if (noindexSite) {
    lines.push("Disallow: /");
  } else {
    lines.push(
      "Allow: /",
      "Allow: /api/platform/config.js",
      "Allow: /api/trpc/store.get",
      "Disallow: /api/",
      "Disallow: /admin2010",
    );
  }
  lines.push(`Sitemap: ${sitemapUrl}`);
  return `${lines.join("\n")}\n`;
}

function priceRange(product: ProductRecord) {
  const prices = product.packages.map(p => p.price).filter(n => Number.isFinite(n) && n > 0);
  if (!prices.length) return null;
  return { low: Math.min(...prices), high: Math.max(...prices), count: prices.length };
}

/** schema.org Product so Google can show the product photo, name and LKR price in results. */
export function productJsonLd(product: ProductRecord, origin: string) {
  const url = `${origin}/product/${encodeURIComponent(product.slug)}`;
  const images = [product.imageUrl, ...(product.gallery || [])].filter(Boolean).map(src => absoluteUrl(origin, src)).slice(0, 6);
  const range = priceRange(product);
  const inStock = product.inStock && product.availability !== "offline";
  const availability = inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  const base: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: `${product.description} ${product.compatibility || ""}`.trim().slice(0, 500),
    image: images,
    url,
    sku: product.slug,
    ...(product.tag ? { category: product.tag } : {}),
    brand: { "@type": "Brand", name: "NOIZY CHEAT" },
  };
  if (range) {
    base.offers =
      range.count > 1
        ? { "@type": "AggregateOffer", priceCurrency: "LKR", lowPrice: range.low, highPrice: range.high, offerCount: range.count, availability, url, seller: { "@type": "Organization", name: "NOIZY CHEAT" } }
        : { "@type": "Offer", priceCurrency: "LKR", price: range.low, availability, url, seller: { "@type": "Organization", name: "NOIZY CHEAT" } };
  }
  return base;
}

export function homeJsonLd(products: ProductRecord[], origin: string, storeName = "NOIZY CHEAT", logoUrl = "", sameAs: string[] = []) {
  const visible = products.filter(p => !p.hidden);
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: storeName,
      url: origin,
      ...(logoUrl ? { logo: absoluteUrl(origin, logoUrl) } : {}),
      areaServed: "LK",
      ...(sameAs.length ? { sameAs } : {}),
    },
    { "@context": "https://schema.org", "@type": "WebSite", name: storeName, url: origin, inLanguage: "en" },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: visible.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${origin}/product/${encodeURIComponent(p.slug)}`,
        name: p.name,
        image: absoluteUrl(origin, p.imageUrl),
      })),
    },
  ];
}

/** JSON inside <script> must not be able to close the tag. */
export function jsonLdScript(data: unknown): string {
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")}</script>`;
}

const xml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Sitemap with <image:image> entries so product photos can appear in Google Images. */
export function buildSitemap(products: ProductRecord[], origin: string): string {
  const visible = products.filter(p => !p.hidden);
  const home = `<url><loc>${xml(origin)}/</loc>${visible
    .slice(0, 50)
    .map(p => `<image:image><image:loc>${xml(absoluteUrl(origin, p.imageUrl))}</image:loc><image:title>${xml(p.name)}</image:title></image:image>`)
    .join("")}</url>`;
  const items = visible
    .map(p => {
      const imgs = [p.imageUrl, ...(p.gallery || [])].filter(Boolean).slice(0, 5);
      return `<url><loc>${xml(`${origin}/product/${encodeURIComponent(p.slug)}`)}</loc>${imgs
        .map(src => `<image:image><image:loc>${xml(absoluteUrl(origin, src))}</image:loc><image:title>${xml(p.name)}</image:title></image:image>`)
        .join("")}</url>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${home}${items}</urlset>`;
}

/** BreadcrumbList so Google shows Home › Product in results. */
export function breadcrumbJsonLd(product: ProductRecord, origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
      { "@type": "ListItem", position: 2, name: product.name, item: `${origin}/product/${encodeURIComponent(product.slug)}` },
    ],
  };
}
