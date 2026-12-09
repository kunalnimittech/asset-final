import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// Public pages search engines may list (everything else is behind sign-in).
const SITEMAP = ["/", "/signup"];
// The signed-in app: kept out of search results (robots.txt + noindex).
const PRIVATE = [
  "/dashboard",
  "/requests",
  "/approvals",
  "/complaints",
  "/procurements",
  // NOT "/assets": that prefix is also Vite's /assets/ folder (all JS and CSS).
  // Blocking it would stop Google rendering the site. The Assets page is
  // behind sign-in and marked noindex instead.
  "/inventory",
  "/work-orders",
  "/maintenance",
  "/technicians",
  "/developer",
  "/docs",
  "/setup",
  "/preferences",
  "/profile",
  "/settings",
  "/api/",
];

/**
 * SEO + PWA, done at build time:
 *  - %SITE_URL% in index.html becomes the real site address (absolute URLs
 *    are required for og:image, og:url, canonical links and the sitemap);
 *  - robots.txt and sitemap.xml are written from the lists above;
 *  - pwa/sw.js is emitted as /sw.js with this build's id and app shell;
 *  - the two main Poppins files are preloaded so text paints in its real font sooner.
 */
function seoAndPwa(siteUrl) {
  return {
    name: "nimittech-seo-pwa",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const out = html.replaceAll("%SITE_URL%", siteUrl);
        if (!ctx.bundle) return out;
        // Body text (400) and headings (600), latin only.
        const fonts = Object.keys(ctx.bundle).filter((f) => /poppins-latin-(400|600)-normal.*\.woff2$/.test(f));
        return {
          html: out,
          tags: fonts.map((f) => ({
            tag: "link",
            attrs: { rel: "preload", as: "font", type: "font/woff2", href: `/${f}`, crossorigin: "" },
            injectTo: "head",
          })),
        };
      },
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).sort();
      const buildId = createHash("sha256").update(files.join("|")).digest("hex").slice(0, 12);

      // App shell for offline: the page, its entry script and styles, and the icons.
      const entry = Object.values(bundle).find((c) => c.type === "chunk" && c.isEntry);
      const css = [...(entry?.viteMetadata?.importedCss ?? [])];
      const shell = ["/index.html", "/manifest.webmanifest", "/favicon.ico", "/icon-192.png", "/icon-512.png"];
      if (entry) shell.push(`/${entry.fileName}`, ...css.map((c) => `/${c}`));

      const sw = readFileSync(new URL("./pwa/sw.js", import.meta.url), "utf8")
        .replaceAll("__BUILD_ID__", buildId)
        .replaceAll("__PRECACHE__", JSON.stringify(shell));
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });

      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: ["User-agent: *", "Allow: /", ...PRIVATE.map((p) => `Disallow: ${p}`), "", `Sitemap: ${siteUrl}/sitemap.xml`, ""].join(
          "\n",
        ),
      });

      const today = new Date().toISOString().slice(0, 10);
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...SITEMAP.map((p) => `  <url><loc>${siteUrl}${p === "/" ? "/" : p}</loc><lastmod>${today}</lastmod></url>`),
          "</urlset>",
          "",
        ].join("\n"),
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Read .env / .env.[mode] (and the real environment). BACKEND_URL has no VITE_
  // prefix on purpose: it is only used here and in api/proxy.js, never shipped to
  // the browser bundle.
  const env = loadEnv(mode, process.cwd(), "");
  const backend = (env.BACKEND_URL || "http://localhost:3000").replace(/\/+$/, "");

  // The public address for SEO links. SITE_URL wins (set it once you have a
  // custom domain); on Vercel the production domain is known at build time.
  const siteUrl = (
    env.SITE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:5173")
  ).replace(/\/+$/, "");

  return {
    plugins: [
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
      }),
      react(),
      seoAndPwa(siteUrl),
    ],
    define: {
      // Route heads use it for canonical links.
      "import.meta.env.SITE_URL": JSON.stringify(siteUrl),
    },
    build: {
      // Vite inlines small files into the JavaScript as data URLs. The
      // illustration kit references ~30 brand logos, so inlining put ~90 KB of
      // SVG into the homepage bundle even though none are shown. Keep them as
      // separate files: each downloads only if a page actually uses it.
      assetsInlineLimit: (file) => (/[\\/]kit[\\/]brands[\\/]/.test(file) ? false : undefined),
    },
    server: {
      // In dev, /api/* is forwarded to the Express backend (no CORS needed).
      proxy: {
        "/api": backend,
      },
    },
  };
});
