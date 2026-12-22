# 10 — SEO, PWA aur speed

## SEO: Google ko kya dikhta hai

```
 Googlebot / WhatsApp / LinkedIn  --GET /-->  index.html
                                                |
     JS nahi chalate (WhatsApp etc.)            |  JS chalata hai (Google)
            |                                   |        |
            v                                   |        v
   static tags hi padhte hain:                  |   React chalta hai -> HeadContent
   description, og:title, og:image,             |   har page ka apna <title>,
   twitter:card, JSON-LD                        |   canonical, robots
```

### Kya-kya laga hai
| Cheez | Kahan | Kaam |
|---|---|---|
| `<title>`, description | `index.html` + route `head` | title/snippet ke liye; Google apna snippet bhi bana sakta hai |
| Open Graph + Twitter | `index.html` | WhatsApp/LinkedIn pe link ka preview card |
| `og-image.png` (1200x630) | `public/` | preview card ki photo (Nimit logo + tagline) |
| JSON-LD | `index.html` | Google ko batata hai: NimitTech = Organization, app = WebApplication |
| Per-page title/description | route `head` + `lib/seo.js` | har page ka title aur, where needed, description |
| canonical | homepage route `head` | "asli URL yahi hai" — duplicate se bachao; shell me global canonical nahi, kyunki har SPA path wahi HTML leta hai |
| noindex | login, signup, 404, poora app | search me na aaye |
| `robots.txt` | build pe banta | pages crawlable; API paths excluded |
| `sitemap.xml` | build pe banta | sirf `/` — canonical aur indexable page |
| `llms.txt` | build pe banta | AI agents ke liye: app kya hai, kaun sa page public hai |
| `.well-known/ai-catalog.json` | build pe banta | wahi baat machine-readable (ARD specVersion 1.0) |

**Dhyan:** ye chaaron ab **dev server pe bhi milte hain** (`vite.config.js` ka `configureServer`).
Pehle sirf build me bante the, to `npm run dev` pe `/robots.txt` SPA fallback se **index.html** return
karta tha — Lighthouse usi HTML ko robots.txt samajh kar 147 error deta tha. Agent/SEO audit hamesha
**`npm run build && npm run preview`** pe chalao, dev pe nahi: dev ka JS minify nahi hota (Lighthouse ne
15 MB payload dekha, jabki asli build ka entry 132 KiB gzip hai).

**Example `robots.txt`:**
```
User-agent: *
Allow: /
Disallow: /api/
Sitemap: https://<site>/sitemap.xml
```
Private app pages have `noindex` in their route metadata and require sign-in. Keep them crawlable: if `robots.txt` blocks a page, Google cannot read its `noindex` directive and may still list the URL. `/api/` is excluded because API responses are not search pages.

The sitemap lists only canonical pages intended for search results. It omits `lastmod` because a build timestamp is not the same as a verified content update.

### Do `<title>` wala jugaad
`index.html` ka static title (JS-less crawlers ke liye) + React ka route title = do titles → browser pehla dikhata. Isliye `main.jsx` start hote hi `title[data-static]` hata deta hai.

### SITE_URL
Absolute links (`og:image`, sitemap) ke liye domain chahiye. `vite.config.js`:
`SITE_URL` env → nahi to Vercel ka `VERCEL_PROJECT_PRODUCTION_URL` → nahi to `localhost`. Custom domain lagao to `SITE_URL` set karna.

---

## PWA: app ko "install" karne layak

```
 manifest.webmanifest   naam, icons (192, 512, maskable), start_url /dashboard,
                        shortcuts: New request, My requests
 sw.js (service worker) browser ke andar chhota proxy, network requests beech me pakadta hai
```

### Service worker ki strategy

```
                       fetch aaya
                           |
          +----------------+----------------+-----------------+
          |                |                |                 |
       /api/*          page (HTML)      /assets/*          baaki (icons)
          |                |                |                 |
     CHHONA BHI       NETWORK FIRST     CACHE FIRST      STALE-WHILE-
     NAHI (live)      offline? cached   (hash wali files  REVALIDATE
                      index.html        kabhi badalti     (cache do, peeche
                                        nahi)             se update)
```

- Sirf **production** me register hota hai — dev me kabhi cache ka confusion nahi
- Har build ka apna `BUILD_ID` → naya deploy = naya shell cache, purana delete
- `/assets` cache deploy ke baad bhi rehta hai (max 150 files) → purana khula tab bhi chalta rahe
- Vercel pe `sw.js` = `no-cache` header → update jaldi pahunche

**Example:** train me network gaya → app refresh → shell cache se khulta hai, data wale hisse me "Can't reach the server" (kyunki API kabhi cache nahi hoti — galat purana data dikhane se behtar).

---

## Speed: kya fix kiya

```
 PEHLE                                   AB
 kit chunk 148 KB  (30 brand logos       kit chunk 61 KB  (logos alag files,
   inline data-URL ban ke JS me)           sirf zarurat pe)
 homepage: grid ka code aane tak         hero turant, grid baad me (lazy),
   hero ruka                               jagah pehle se reserved (no jump)
 fonts late aate                         Poppins 400 + 600 preload
 avatars                                 width/height + loading="lazy"
 devtools import                         sirf dev me, alag chunk
```

**Main bundle ~125 KB gzip** — mostly React khud. Isse kam karna ho to framework badalna padega, worth nahi.

**Dev slow lagta hai?** Normal hai. Dev me StrictMode double-render, no minify, har file alag. Asli speed: `npm run build && npm run preview`.

**Check kaise karein:** Chrome DevTools → Lighthouse → SEO + Performance + PWA.

> **Jargon — LCP (Largest Contentful Paint):** sabse badi cheez (hero heading) kitni
> jaldi dikhi. Font preload + lazy grid isi ko better karte hain.

> **Jargon — CLS (Cumulative Layout Shift):** load hote waqt cheezein kitna khiski.
> Grid ki reserved height aur avatar ke width/height isi ke liye.

Aage → [11 — Local dev aur deploy](11-local-dev-aur-deploy.md)
