import { describe, expect, it } from "vitest";
import { buildRobotsTxt } from "./seo";

describe("robots.txt", () => {
  it("allows only the public configuration and storefront data needed by crawlers", () => {
    const robots = buildRobotsTxt(false, "https://noizycheat.store/sitemap.xml");

    expect(robots).toContain("Allow: /api/platform/config.js\n");
    expect(robots).toContain("Allow: /api/trpc/store.get\n");
    expect(robots).toContain("Disallow: /api/\n");
    expect(robots).toContain("Disallow: /admin2010\n");
    expect(robots).toContain("Sitemap: https://noizycheat.store/sitemap.xml\n");
    expect(robots).not.toContain("Allow: /api/\n");
  });

  it("keeps every route disallowed when the site-wide noindex setting is on", () => {
    const robots = buildRobotsTxt(true, "https://noizycheat.store/sitemap.xml");

    expect(robots).toContain("Disallow: /\n");
    expect(robots).not.toContain("Allow: /");
    expect(robots).not.toContain("Allow: /api/");
  });
});
