import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";


const SITEMAP = ["/"];


/* The files that describe this site to crawlers and to AI agents. They are built
   from one place so the dev server and the bundle can never drift apart — the
   old setup only emitted them at build time, so in dev every one of these paths
   fell through to index.html and was served as HTML with a 200. */
function agentFiles(siteUrl) {
  
  const host = (() => {
    try {
      return new URL(siteUrl).hostname;
    } catch {
      return "localhost";
    }
  })();
  const catalog = "/.well-known/ai-catalog.json";

  const robots = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "",
    `Sitemap: ${siteUrl}/sitemap.xml`,
    `# AI catalog: ${siteUrl}${catalog}`,
    "",
  ].join("\n");

  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...SITEMAP.map(
      (path) => `  <url><loc>${siteUrl}${path}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><changefreq>monthly</changefreq></url>`,
    ),
    "</urlset>",
    "",
  ].join("\n");

  /* Honest on purpose: this is a private tool. An agent that knows the whole app
     is behind a sign-in wastes no time crawling for pages that will never load. */
  const llms = [
    "# NimitTech Assets",
    "",
    "> Asset management software for tracking company laptops, software licences and equipment",
    "> from purchase to retirement. It covers requests and approvals, who holds what, stock levels,",
    "> fault reports, repair jobs, supplier bills, purchase orders and goods receipts.",
    "",
    "NimitTech Assets is a private, sign-in-only web application used by one company's staff.",
    "Only the product page below is public. Every other page, and the whole JSON API under `/api/`,",
    "requires an authenticated session and the right permission, so an agent cannot read company",
    "data without being given an account. There is no public demo, catalogue or pricing feed.",
    "",
    "## Public pages",
    "",
    `- [Product overview](${siteUrl}/): what the app tracks and who it is for.`,
    `- [Sign in](${siteUrl}/login): for people who already have an account.`,
    `- [Create an account](${siteUrl}/signup): the first admin signs up here; everyone else is added by an admin.`,
    "",
    "## What the app does",
    "",
    "- **Requests**: someone asks for a laptop, monitor or software; their manager reviews it, and an admin routes it.",
    "- **Assets and licences**: hardware carries a serial number, barcode, cost and warranty; software is counted in seats.",
    "- **Inventory**: what is in stock, what is running low, and who is waiting.",
    "- **Complaints and work orders**: a fault is reported, a job is raised, and someone in-house or outside fixes it.",
    "- **Bills**: what an outside repair cost, with the invoice copy attached and an admin's approval before payment.",
    "- **Purchasing**: a buy list, purchase orders against a budget, vendor dispatches, and goods counted into stock.",
    "",
    "## Site files",
    "",
    `- [Sitemap](${siteUrl}/sitemap.xml): every public URL.`,
    `- [Robots](${siteUrl}/robots.txt): what crawlers may fetch.`,
    `- [Agent catalogue](${siteUrl}${catalog}): the machine-readable version of this file.`,
    "",
    "## Notes for agents",
    "",
    "- Do not try to sign in, create an account, or submit any form on this site on a person's behalf.",
    "- The API under `/api/` is documented only to signed-in administrators and is not a public interface.",
    "- Nothing here is a product catalogue: the equipment listed inside the app belongs to one company and is not for sale.",
    "",
  ].join("\n");

  const aiCatalog = JSON.stringify(
    {
      specVersion: "1.0",
      entries: [
        {
          identifier: `urn:air:${host}:docs:llms-txt`,
          displayName: "NimitTech Assets — site guide for agents",
          description: "What the app is for, which pages are public, and why the rest needs a sign-in.",
          type: "text/markdown",
          url: `${siteUrl}/llms.txt`,
          representativeQueries: [
            "What is NimitTech Assets?",
            "Which pages of this site can I read without signing in?",
            "Does this site have a public API?",
          ],
        },
        {
          identifier: `urn:air:${host}:docs:overview`,
          displayName: "NimitTech Assets — product overview",
          description: "The public product page: what the software tracks and who uses it.",
          type: "text/html",
          url: `${siteUrl}/`,
          representativeQueries: [
            "What does this asset management software do?",
            "How does it track laptops and software licences?",
            "Who is this tool built for?",
          ],
        },
      ],
    },
    null,
    2,
  );

  return [
    { fileName: "robots.txt", type: "text/plain; charset=utf-8", source: robots },
    { fileName: "sitemap.xml", type: "application/xml; charset=utf-8", source: sitemap },
    { fileName: "llms.txt", type: "text/markdown; charset=utf-8", source: llms },
    { fileName: ".well-known/ai-catalog.json", type: "application/json; charset=utf-8", source: `${aiCatalog}\n` },
  ];
}


function seoAndPwa(siteUrl) {
  return {
    name: "nimittech-seo-pwa",

    
    
    configureServer(server) {
      const files = new Map(agentFiles(siteUrl).map((f) => [`/${f.fileName}`, f]));
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0];
        const file = files.get(path);
        if (!file) return next();
        res.setHeader("Content-Type", file.type);
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "no-cache");
        res.end(file.source);
      });
    },

    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const out = html.replaceAll("%SITE_URL%", siteUrl);
        if (!ctx.bundle) return out;
        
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

      
      const entry = Object.values(bundle).find((c) => c.type === "chunk" && c.isEntry);
      const css = [...(entry?.viteMetadata?.importedCss ?? [])];
      const shell = ["/index.html", "/manifest.webmanifest", "/favicon.ico", "/icon-192.png", "/icon-512.png"];
      if (entry) shell.push(`/${entry.fileName}`, ...css.map((c) => `/${c}`));

      const sw = readFileSync(new URL("./pwa/sw.js", import.meta.url), "utf8")
        .replaceAll("__BUILD_ID__", buildId)
        .replaceAll("__PRECACHE__", JSON.stringify(shell));
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });

      
      for (const { fileName, source } of agentFiles(siteUrl)) {
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  };
}


export default defineConfig(({ mode }) => {
  
  
  
  const env = loadEnv(mode, process.cwd(), "");
  const backend = (env.BACKEND_URL || "http://localhost:3000").replace(/\/+$/, "");

  
  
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
      
      "import.meta.env.SITE_URL": JSON.stringify(siteUrl),
    },
    build: {
      
      
      
      
      assetsInlineLimit: (file) => (/[\\/]kit[\\/]brands[\\/]/.test(file) ? false : undefined),
      rollupOptions: {
        output: {
          /* Rollup gave every lucide icon a chunk of its own, so the public home
             page opened a dozen connections for ~400 bytes each. Naming any
             chunk here also stops Rollup inlining the rest into the entry, so
             the router and React are grouped too — without them it split
             useRouter, useMatch and nine more back out into sub-1KB files and
             the page ended up with more requests than it started with. */
          manualChunks(id) {
            if (!id.includes("node_modules/")) return undefined;
            if (id.includes("node_modules/lucide-react/")) return "icons";
            if (id.includes("node_modules/@tanstack/")) return "tanstack";
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
            return undefined;
          },
        },
      },
    },
    server: {
      
      proxy: {
        "/api": backend,
      },
    },
  };
});
