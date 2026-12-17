import { describe, expect, it } from "vitest";
import { breadcrumbJsonLd, buildSitemap, homeJsonLd, jsonLdScript, productJsonLd } from "./seo";
import type { ProductRecord } from "../shared/store";

const product = {
  id: "1", slug: "ios-panel", name: "iOS Panel", tag: "", description: "Works on iPhone", compatibility: "iOS 17",
  detail: "", imageUrl: "/manus-storage/public/p.jpg", gallery: [], featured: false, hidden: false, inStock: true, sort: 1,
  packages: [{ id: "a", label: "1 hour", price: 200 }, { id: "b", label: "1 day", price: 500 }],
} as unknown as ProductRecord;

describe("seo", () => {
  it("product JSON-LD has absolute image and LKR price range, never changes prices", () => {
    const ld = productJsonLd(product, "https://noizycheat.store") as any;
    expect(ld.image[0]).toBe("https://noizycheat.store/manus-storage/public/p.jpg");
    expect(ld.offers.priceCurrency).toBe("LKR");
    expect(ld.offers.lowPrice).toBe(200);
    expect(ld.offers.highPrice).toBe(500);
  });
  it("JSON-LD cannot break out of the script tag", () => {
    expect(jsonLdScript({ name: "</script><script>alert(1)</script>" })).not.toMatch(/<\/script><script>/);
  });
  it("sitemap lists home, product and images, skips hidden products", () => {
    const xml = buildSitemap([product, { ...product, slug: "secret", hidden: true }], "https://noizycheat.store");
    expect(xml).toContain("<image:loc>https://noizycheat.store/manus-storage/public/p.jpg</image:loc>");
    expect(xml).toContain("/product/ios-panel");
    expect(xml).not.toContain("secret");
  });
  it("breadcrumb JSON-LD points to home and the product URL", () => {
    const ld = breadcrumbJsonLd(product, "https://noizycheat.store") as any;
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement[1].item).toBe("https://noizycheat.store/product/ios-panel");
  });
  it("home JSON-LD lists only visible products with absolute image URLs", () => {
    const blocks = homeJsonLd([product, { ...product, slug: "secret", hidden: true }], "https://noizycheat.store") as any[];
    const list = blocks.find(b => b["@type"] === "ItemList");
    expect(list.itemListElement).toHaveLength(1);
    expect(list.itemListElement[0].image).toBe("https://noizycheat.store/manus-storage/public/p.jpg");
  });
  it("sitemap does not invent lastmod, changefreq or priority", () => {
    const xml = buildSitemap([product], "https://noizycheat.store");
    expect(xml).not.toMatch(/<lastmod>|<changefreq>|<priority>/);
  });
  it("product JSON-LD carries sku and seller", () => {
    const ld = productJsonLd(product, "https://noizycheat.store") as any;
    expect(ld.sku).toBe("ios-panel");
    expect(ld.offers.seller.name).toBe("NOIZY CHEAT");
  });
  it("organization JSON-LD lists sameAs links only when given", () => {
    const withLinks = (homeJsonLd([product], "https://noizycheat.store", "NOIZY CHEAT", "", ["https://t.me/bhnoizy5"]) as any[])[0];
    const without = (homeJsonLd([product], "https://noizycheat.store") as any[])[0];
    expect(withLinks.sameAs).toEqual(["https://t.me/bhnoizy5"]);
    expect(without.sameAs).toBeUndefined();
  });
});
