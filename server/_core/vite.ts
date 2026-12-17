import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";
import { readFile } from "node:fs/promises";
import { getAllProducts, getSettings } from "../store";
import { getPublicOrigin } from "../publicOrigin";
import { breadcrumbJsonLd, homeJsonLd, jsonLdScript, productJsonLd } from "../seo";
import { applySeoHead } from "../seoHead";
import { normalizeSeo, resolveHomeSeo, resolveProductSeo } from "../../shared/seo";

const escapeMarkup = (value: string) => value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    // Keep the file-serving limits of vite.config.ts; only the options above differ here.
    server: { ...viteConfig.server, ...serverOptions },
    appType: "custom",
  });

  const origin = getPublicOrigin();
  app.get(["/", "/product/:slug"], async (req, res, next) => {
    try {
      const [products, rawSettings] = await Promise.all([getAllProducts(), getSettings()]);
      const seo = normalizeSeo((rawSettings as any).seo);
      const isProduct = req.path.startsWith("/product/");
      const product = isProduct ? products.find(item => !item.hidden && item.slug === req.params.slug) : undefined;
      if (isProduct && !product) return next();
      const clientTemplate = path.resolve(import.meta.dirname, "../..", "client", "index.html");
      let template = await readFile(clientTemplate, "utf8");
      template = template.replace(`src="/src/main.tsx"`, `src="/src/main.tsx?v=${nanoid()}"`);
      const pageSeo = product ? resolveProductSeo(product, seo) : resolveHomeSeo(seo);
      template = applySeoHead(template, {
        title: pageSeo.title, description: pageSeo.description,
        canonicalPath: product ? `/product/${encodeURIComponent(product.slug)}` : "/",
        image: pageSeo.image || seo.ogImageUrl || "/og-image.png",
        ogType: product ? "product" : "website", noindex: pageSeo.noindex,
      }, seo, origin);
      const jsonLd = product ? [productJsonLd(product, origin), breadcrumbJsonLd(product, origin)] : homeJsonLd(products, origin);
      const crawlable = product ? `<noscript><article><h1>${escapeMarkup(product.name)}</h1><p>${escapeMarkup(product.description)}</p><p>${escapeMarkup(product.compatibility)}</p></article></noscript>` : "";
      template = template.replace("</head>", `${jsonLd.map(jsonLdScript).join("")}</head>`).replace('<div id="root"></div>', `<div id="root"></div>${crawlable}`);
      const pageHtml = await vite.transformIndexHtml(req.originalUrl, template);
      res.status(200).set({ "Content-Type": "text/html", "Cache-Control": "public, max-age=60" }).end(pageHtml);
    } catch (error) { vite.ssrFixStacktrace(error as Error); next(error); }
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(express.static(distPath));

  // the app's not-found page keeps a real 404 status for crawlers
  app.get("/404", (_req, res) => {
    res.status(404).sendFile(path.resolve(distPath, "index.html"));
  });

  // fall through to index.html if the file doesn't exist
  app.use("*", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
