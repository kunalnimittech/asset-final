import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";


const SITEMAP = ["/"];


function seoAndPwa(siteUrl) {
  return {
    name: "nimittech-seo-pwa",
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

      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        
        
        source: ["User-agent: *", "Allow: /", "Disallow: /api/", "", `Sitemap: ${siteUrl}/sitemap.xml`, ""].join("\n"),
      });

      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...SITEMAP.map((p) => `  <url><loc>${siteUrl}${p}</loc></url>`),
          "</urlset>",
          "",
        ].join("\n"),
      });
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
    },
    server: {
      
      proxy: {
        "/api": backend,
      },
    },
  };
});
