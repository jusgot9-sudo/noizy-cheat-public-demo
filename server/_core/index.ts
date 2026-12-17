import "dotenv/config";
import express from "express";
import { sql } from "drizzle-orm";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { ensureSeed, getAllProducts } from "../store";
import { getPublicOrigin } from "../publicOrigin";
import { getDb } from "../db";
import { ipBanMiddleware } from "../bans";
import { banFeedHandler } from "../securityFeed";
import { startVisitPruning, visitLogMiddleware, visitorCheckHandler } from "../visitLog";
import { getSettings } from "../store";
import { buildRobotsTxt, buildSitemap, breadcrumbJsonLd, homeJsonLd, jsonLdScript, productJsonLd } from "../seo";
import { applySeoHead } from "../seoHead";
import { normalizeSeo, resolveHomeSeo, resolveProductSeo } from "../../shared/seo";

const PUBLIC_ORIGIN = getPublicOrigin();

function escapeMarkup(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  // Trust only the explicitly configured number of reverse-proxy hops. This
  // keeps IP-based abuse limits useful behind Cloudflare without trusting
  // arbitrary client-supplied X-Forwarded-For values by default.
  const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS || "0");
  if (Number.isInteger(trustedProxyHops) && trustedProxyHops >= 0 && trustedProxyHops <= 5) {
    app.set("trust proxy", trustedProxyHops);
  }
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), geolocation=(), payment=()");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
    }
    next();
  });
  app.use(ipBanMiddleware);
  app.use(visitLogMiddleware);
  // 36 MiB accommodates Base64-encoded 24 MiB review videos and support files.
  app.use(express.json({ limit: "36mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: true }));
  // Liveness must not depend on the database; readiness reports dependency health.
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/ready", async (_req, res) => {
    try {
      const database = await getDb();
      if (!database) return res.status(503).json({ status: "not_ready", database: "unavailable" });
      await database.execute(sql`select 1`);
      return res.json({ status: "ready", database: "ok" });
    } catch {
      return res.status(503).json({ status: "not_ready", database: "unavailable" });
    }
  });
  app.get("/api/visitor-check", visitorCheckHandler);
  app.get("/api/security/ban-feed", banFeedHandler("json"));
  app.get("/api/security/ban-feed.txt", banFeedHandler("text"));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.get("/robots.txt", async (_req, res) => {
    try {
      const settings = normalizeSeo((await getSettings() as any).seo);
      res.type("text/plain").send(buildRobotsTxt(settings.noindexSite, `${PUBLIC_ORIGIN}/sitemap.xml`));
    } catch (error) {
      console.error("Could not load SEO settings for robots.txt:", error);
      res.type("text/plain").send(buildRobotsTxt(false, `${PUBLIC_ORIGIN}/sitemap.xml`));
    }
  });
  app.get("/sitemap.xml", async (_req, res) => {
    try {
      const [products, rawSettings] = await Promise.all([getAllProducts(), getSettings()]);
      const seo = normalizeSeo((rawSettings as any).seo);
      res.type("application/xml").send(seo.noindexSite ? '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>' : buildSitemap(products.filter(product => !normalizeSeo((rawSettings as any).seo).products[product.id]?.noindex), PUBLIC_ORIGIN));
    } catch (error) {
      console.error("Could not build sitemap:", error);
      res.status(503).type("text/plain").send("Sitemap temporarily unavailable");
    }
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    app.get("/product/:slug", async (req, res, next) => {
      try {
        const [products, rawSettings] = await Promise.all([getAllProducts(), getSettings()]);
        const product = products.find(item => !item.hidden && item.slug === req.params.slug);
        const shellPath = path.resolve(import.meta.dirname, "public", "index.html");
        if (!product) {
          const html = await readFile(shellPath, "utf8");
          return res.status(404).type("html").send(html.replace("</head>", '<meta name="robots" content="noindex" /></head>'));
        }
        const seo = normalizeSeo((rawSettings as any).seo);
        let html = await readFile(shellPath, "utf8");
        const pageSeo = resolveProductSeo(product, seo);
        html = applySeoHead(html, { title: pageSeo.title, description: pageSeo.description, canonicalPath: `/product/${encodeURIComponent(product.slug)}`, image: pageSeo.image || seo.ogImageUrl || "/og-image.png", ogType: "product", noindex: pageSeo.noindex }, seo, PUBLIC_ORIGIN);
        html = html.replace("</head>", `${jsonLdScript(productJsonLd(product, PUBLIC_ORIGIN))}${jsonLdScript(breadcrumbJsonLd(product, PUBLIC_ORIGIN))}</head>`);
        const crawlerContent = `<noscript><article><h1>${escapeMarkup(product.name)}</h1><p>${escapeMarkup(product.description)}</p><p>${escapeMarkup(product.compatibility)}</p></article></noscript>`;
        html = html.replace('<div id="root"></div>', `<div id="root"></div>${crawlerContent}`);
        res.set("Cache-Control", "public, max-age=60").type("html").send(html);
      } catch (error) {
        next(error);
      }
    });
    app.get("/", async (_req, res, next) => {
      try {
        const [products, rawSettings] = await Promise.all([getAllProducts(), getSettings()]);
        const seo = normalizeSeo((rawSettings as any).seo);
        const pageSeo = resolveHomeSeo(seo);
        let html = await readFile(path.resolve(import.meta.dirname, "public", "index.html"), "utf8");
        html = applySeoHead(html, { title: pageSeo.title, description: pageSeo.description, canonicalPath: "/", image: pageSeo.image || "/og-image.png", ogType: "website", noindex: pageSeo.noindex }, seo, PUBLIC_ORIGIN);
        html = html.replace("</head>", `${homeJsonLd(products, PUBLIC_ORIGIN).map(jsonLdScript).join("")}</head>`);
        res.set("Cache-Control", "public, max-age=60").type("html").send(html);
      } catch (error) { next(error); }
    });
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on port ${port}`);
    startVisitPruning();
    ensureSeed()
      .then(() => console.log("[Seed] Store data ready"))
      .catch(error => console.error("[Seed] Failed:", error));
  });
}

startServer().catch(error => { console.error(error); process.exit(1); });
