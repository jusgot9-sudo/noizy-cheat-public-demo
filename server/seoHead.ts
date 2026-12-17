import type { SeoSettings } from "../shared/seo";

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ESC[character] || character);

export type PageHead = {
  title: string;
  description: string;
  canonicalPath: string;
  /** Absolute URL or path under the site origin. */
  image: string;
  ogType: "website" | "product";
  noindex: boolean;
};

function absolute(origin: string, value: string) {
  if (/^https:\/\//i.test(value)) return value;
  return `${origin}${value.startsWith("/") ? value : `/${value}`}`;
}

/**
 * Writes the page-specific <head> values into the built index.html.
 * Every value is HTML-escaped; analytics and verification are validated by the admin schema first.
 */
export function applySeoHead(html: string, page: PageHead, seo: SeoSettings, origin: string): string {
  const canonical = `${origin}${page.canonicalPath}`;
  const image = absolute(origin, page.image || "/og-image.png");
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);

  const setMeta = (attribute: "name" | "property", key: string, value: string) => {
    const pattern = new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*\\/>`);
    out = out.replace(pattern, `<meta ${attribute}="${key}" content="${escapeHtml(value)}" />`);
  };
  setMeta("name", "description", page.description);
  setMeta("property", "og:type", page.ogType);
  setMeta("property", "og:title", page.title);
  setMeta("property", "og:description", page.description);
  setMeta("property", "og:url", canonical);
  setMeta("property", "og:image", image);
  setMeta("name", "twitter:title", page.title);
  setMeta("name", "twitter:description", page.description);
  setMeta("name", "twitter:image", image);
  out = out.replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${escapeHtml(canonical)}" />`);
  setMeta("name", "robots", page.noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large, max-snippet:-1");

  // The built shell hard-codes 1200x630 for the default social image. A product photo has other
  // dimensions, so a wrong size is worse than none: drop the size tags for any custom image.
  const isDefaultImage = !page.image || page.image === "/og-image.png";
  if (!isDefaultImage) out = out.replace(/\s*<meta property="og:image:(?:width|height)" content="\d+" \/>/g, "");

  const extra: string[] = [`<meta property="og:image:alt" content="${escapeHtml(page.title)}" />`];
  if (seo.googleVerification) extra.push(`<meta name="google-site-verification" content="${escapeHtml(seo.googleVerification)}" />`);
  if (seo.analyticsId && /^G-[A-Z0-9]+$/i.test(seo.analyticsId)) {
    extra.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${seo.analyticsId}"></script>` +
        `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${seo.analyticsId}');</script>`,
    );
  }
  if (extra.length) out = out.replace("</head>", `${extra.join("")}</head>`);
  return out;
}
