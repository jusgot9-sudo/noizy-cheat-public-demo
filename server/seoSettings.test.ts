import { describe, expect, it } from "vitest";
import { DEFAULT_SEO, normalizeSeo, pruneProductSeo, resolveHomeSeo, resolveProductSeo, seoHealth, type SeoSettings } from "../shared/seo";
import { applySeoHead } from "./seoHead";

const shell = `<!doctype html><html><head><title>x</title>
<meta name="description" content="old" />
<meta name="robots" content="index, follow" />
<meta property="og:type" content="website" />
<meta property="og:title" content="old" />
<meta property="og:description" content="old" />
<meta property="og:url" content="old" />
<meta property="og:image" content="old" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:title" content="old" />
<meta name="twitter:description" content="old" />
<meta name="twitter:image" content="old" />
<link rel="canonical" href="https://noizycheat.store/" />
</head><body></body></html>`;

const panel = { id: "p1", slug: "ios-panel", name: "iOS Panel", description: "Works on iPhone", compatibility: "iOS 17", imageUrl: "/assets/products/x.jpg", hidden: false };

describe("resolveProductSeo", () => {
  it("builds the automatic title from the template and falls back to the product description", () => {
    const r = resolveProductSeo(panel, DEFAULT_SEO);
    expect(r.title).toBe("iOS Panel — NOIZY CHEAT");
    expect(r.description).toBe("Works on iPhone iOS 17");
    expect(r.image).toBe("/assets/products/x.jpg");
    expect(r.noindex).toBe(false);
  });
  it("per-product overrides win over automatic values", () => {
    const seo: SeoSettings = { ...DEFAULT_SEO, products: { p1: { title: "Best iOS panel", description: "Custom text", image: "https://cdn.example/a.jpg", noindex: false } } };
    const r = resolveProductSeo(panel, seo);
    expect(r.title).toBe("Best iOS panel");
    expect(r.description).toBe("Custom text");
    expect(r.image).toBe("https://cdn.example/a.jpg");
  });
  it("clamps overlong title and description", () => {
    const seo: SeoSettings = { ...DEFAULT_SEO, products: { p1: { title: "T".repeat(200), description: "D".repeat(400), image: "", noindex: false } } };
    const r = resolveProductSeo(panel, seo);
    expect(r.title.length).toBeLessThanOrEqual(70);
    expect(r.description.length).toBeLessThanOrEqual(160);
  });
  it("site-wide noindex or a per-product noindex both set noindex", () => {
    expect(resolveProductSeo(panel, { ...DEFAULT_SEO, noindexSite: true }).noindex).toBe(true);
    expect(resolveProductSeo(panel, { ...DEFAULT_SEO, products: { p1: { title: "", description: "", image: "", noindex: true } } }).noindex).toBe(true);
  });
});

describe("applySeoHead", () => {
  it("writes unique title, description, canonical and og tags with escaping", () => {
    const html = applySeoHead(
      shell,
      { title: `A & "B" <x>`, description: "<script>bad</script>", canonicalPath: "/product/ios-panel", image: "/a.jpg", ogType: "product", noindex: false },
      DEFAULT_SEO,
      "https://noizycheat.store",
    );
    expect(html).toContain("<title>A &amp; &quot;B&quot; &lt;x&gt;</title>");
    expect(html).toContain('content="&lt;script&gt;bad&lt;/script&gt;"');
    expect(html).toContain('<link rel="canonical" href="https://noizycheat.store/product/ios-panel" />');
    expect(html).toContain('<meta property="og:image" content="https://noizycheat.store/a.jpg" />');
    expect(html).toContain('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />');
  });
  it("drops the 1200x630 size tags for a custom image and keeps them for the default one", () => {
    const page = { title: "t", description: "d", canonicalPath: "/", ogType: "website" as const, noindex: false };
    const custom = applySeoHead(shell, { ...page, image: "/a.jpg" }, DEFAULT_SEO, "https://noizycheat.store");
    const fallback = applySeoHead(shell, { ...page, image: "/og-image.png" }, DEFAULT_SEO, "https://noizycheat.store");
    expect(custom).not.toContain("og:image:width");
    expect(fallback).toContain('og:image:width" content="1200"');
    expect(custom).toContain('<meta property="og:image:alt" content="t" />');
  });
  it("noindex pages get a noindex robots tag", () => {
    const html = applySeoHead(shell, { title: "t", description: "d", canonicalPath: "/", image: "", ogType: "website", noindex: true }, DEFAULT_SEO, "https://noizycheat.store");
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
  });
  it("injects Google verification and a valid GA4 ID only", () => {
    const seo = { ...DEFAULT_SEO, googleVerification: "abc_123", analyticsId: "G-ABC123" };
    const ok = applySeoHead(shell, { title: "t", description: "d", canonicalPath: "/", image: "", ogType: "website", noindex: false }, seo, "https://noizycheat.store");
    expect(ok).toContain('name="google-site-verification" content="abc_123"');
    expect(ok).toContain("gtag('config','G-ABC123')");
    const bad = applySeoHead(shell, { title: "t", description: "d", canonicalPath: "/", image: "", ogType: "website", noindex: false }, { ...seo, analyticsId: "G-x');alert(1);//" }, "https://noizycheat.store");
    expect(bad).not.toContain("alert(1)");
  });
});

describe("seoHealth and helpers", () => {
  it("flags duplicate titles and missing descriptions, ignores hidden panels", () => {
    const issues = seoHealth(
      [panel, { ...panel, id: "p2", slug: "copy", name: "iOS Panel", description: "" }, { ...panel, id: "p3", hidden: true, description: "" }],
      DEFAULT_SEO,
    );
    expect(issues.some(i => i.message.includes("Same title"))).toBe(true);
    expect(issues.filter(i => i.message === "No description.")).toHaveLength(1);
  });
  it("prunes overrides for deleted panels and drops empty ones", () => {
    const seo: SeoSettings = {
      ...DEFAULT_SEO,
      products: {
        p1: { title: "Keep", description: "", image: "", noindex: false },
        gone: { title: "Deleted", description: "", image: "", noindex: false },
        empty: { title: "", description: "", image: "", noindex: false },
      },
    };
    expect(Object.keys(pruneProductSeo(seo, ["p1", "empty"]))).toEqual(["p1"]);
  });
  it("old backups without SEO fall back to defaults", () => {
    expect(normalizeSeo(undefined)).toEqual(DEFAULT_SEO);
    expect(resolveHomeSeo(undefined).title).toBe("NOIZY CHEAT — Sri Lanka Mobile Panel Store");
  });
});
