/**
 * SEO settings shared by the server (page <head>, sitemap, robots) and the admin SEO tab.
 * Stored inside the single store_settings JSON document, so backups and restores include it.
 */

export const SEO_LIMITS = {
  title: 70,
  description: 160,
  templateMax: 120,
  verificationMax: 120,
  analyticsMax: 40,
} as const;

export type ProductSeo = {
  /** Empty = use the auto title built from the product name and the title template. */
  title: string;
  /** Empty = use the product description. */
  description: string;
  /** Empty = use the product photo. Absolute https URL or a /path uploaded by the admin. */
  image: string;
  /** Hide this one panel from Google (noindex + left out of the sitemap). */
  noindex: boolean;
};

export type SeoSettings = {
  /** Use {name} for the product or page name, e.g. "{name} — NOIZY CHEAT". */
  titleTemplate: string;
  /** Full title of the home page. */
  homeTitle: string;
  defaultDescription: string;
  /** Default social image (1200x630 recommended). Empty = built-in og-image.png. */
  ogImageUrl: string;
  /** Tell search engines to ignore the whole site. Off by default. */
  noindexSite: boolean;
  /** Google Search Console HTML-tag verification token (content value only). */
  googleVerification: string;
  /** Optional Google Analytics measurement ID (G-XXXXXXX). Empty = not loaded. */
  analyticsId: string;
  /** Per-product overrides keyed by product id. */
  products: Record<string, ProductSeo>;
};

export const EMPTY_PRODUCT_SEO: ProductSeo = { title: "", description: "", image: "", noindex: false };

export const DEFAULT_SEO: SeoSettings = {
  titleTemplate: "{name} — NOIZY CHEAT",
  homeTitle: "NOIZY CHEAT — Sri Lanka Mobile Panel Store",
  defaultDescription:
    "Browse iOS, Android and external mobile panels in Sri Lanka, compare LKR prices, and contact the team through WhatsApp.",
  ogImageUrl: "",
  noindexSite: false,
  googleVerification: "",
  analyticsId: "",
  products: {},
};

/** Fill any missing piece of a stored SEO document with defaults (old backups have none). */
export function normalizeSeo(input: Partial<SeoSettings> | null | undefined): SeoSettings {
  return {
    ...DEFAULT_SEO,
    ...(input || {}),
    products: { ...(input?.products || {}) },
  };
}

export function buildTitle(template: string, name: string): string {
  const base = (template || DEFAULT_SEO.titleTemplate).replace(/\{name\}/g, name).trim();
  return base || name;
}

export function clampText(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export type ResolvedProductSeo = {
  title: string;
  description: string;
  image: string;
  noindex: boolean;
};

/** Effective SEO values for one product: per-product override first, then the automatic value. */
export function resolveProductSeo(
  product: { name: string; description: string; compatibility?: string; imageUrl: string; id: string },
  seoInput: SeoSettings | null | undefined,
): ResolvedProductSeo {
  const seo = normalizeSeo(seoInput);
  const override = { ...EMPTY_PRODUCT_SEO, ...(seo.products[product.id] || {}) };
  const autoDescription = `${product.description} ${product.compatibility || ""}`.trim();
  const title = clampText(override.title || buildTitle(seo.titleTemplate, product.name), SEO_LIMITS.title);
  const description = clampText(override.description || autoDescription, SEO_LIMITS.description);
  return {
    title,
    description,
    image: override.image || product.imageUrl,
    noindex: seo.noindexSite || override.noindex,
  };
}

export function resolveHomeSeo(seoInput: SeoSettings | null | undefined) {
  const seo = normalizeSeo(seoInput);
  return {
    title: clampText(seo.homeTitle || DEFAULT_SEO.homeTitle, SEO_LIMITS.title),
    description: clampText(seo.defaultDescription || DEFAULT_SEO.defaultDescription, SEO_LIMITS.description),
    image: seo.ogImageUrl,
    noindex: seo.noindexSite,
  };
}

export type SeoIssue = { level: "error" | "warn"; subject: string; message: string };

/** Checklist shown in the admin SEO tab. Pure function so it can be unit tested. */
export function seoHealth(
  products: { id: string; name: string; description: string; imageUrl: string; hidden: boolean }[],
  seoInput: SeoSettings | null | undefined,
): SeoIssue[] {
  const seo = normalizeSeo(seoInput);
  const issues: SeoIssue[] = [];
  if (seo.noindexSite) issues.push({ level: "error", subject: "Whole site", message: "Search engines are told to ignore the whole site." });
  if (!seo.defaultDescription.trim()) issues.push({ level: "error", subject: "Home page", message: "Default description is empty." });
  const seen = new Map<string, string>();
  for (const product of products.filter(item => !item.hidden)) {
    const resolved = resolveProductSeo(product, seo);
    if (!product.description.trim() && !(seo.products[product.id]?.description || "").trim()) {
      issues.push({ level: "warn", subject: product.name, message: "No description." });
    }
    if (resolved.title.length > SEO_LIMITS.title - 10) {
      issues.push({ level: "warn", subject: product.name, message: `Title is long (${resolved.title.length} characters).` });
    }
    if (resolved.description.length > SEO_LIMITS.description) {
      issues.push({ level: "warn", subject: product.name, message: "Description is too long." });
    }
    const previous = seen.get(resolved.title.toLowerCase());
    if (previous) issues.push({ level: "warn", subject: product.name, message: `Same title as "${previous}".` });
    else seen.set(resolved.title.toLowerCase(), product.name);
  }
  return issues;
}

/** Keep only overrides that still point at a product; drop empty overrides. */
export function pruneProductSeo(seoInput: SeoSettings, productIds: string[]): Record<string, ProductSeo> {
  const alive = new Set(productIds);
  const out: Record<string, ProductSeo> = {};
  for (const [id, value] of Object.entries(seoInput.products)) {
    if (!alive.has(id)) continue;
    const filled = value.title || value.description || value.image || value.noindex;
    if (filled) out[id] = value;
  }
  return out;
}
