# 01 — Big picture: app hai kya?

**NimitTech Assets** = company ke laptops, phones, monitors **aur software licences** ka hisaab-kitaab.
Kaun maang raha hai, kisko mila, kab mila, kiske paas pehle tha — sab ek jagah.

Abhi kya chal raha hai:
- **Request workflow:** employee maangta hai → admin manager chunta hai → manager stock se deta hai ya asset manager se maangta hai → asset manager stock laake deta hai (file 06)
- **Hardware + Software:** har laptop ek `asset` (serial, barcode, history); har software ek `license` jiske seats log lete hain (file 14)
- **Scan:** har asset pe QR label, scan karo to poori kahani (file 14)
- **Admin Setup:** users, roles, manager, deactivate (file 07)

---

## Poora system ek diagram me

```
                               INTERNET
                                  |
                                  v
   +-------------------------------------------------------+
   |   BROWSER  (Chrome / phone / installed PWA)            |
   |   React app — jo tu screen pe dekhta hai               |
   |   React Query = server data ki local copy              |
   +-------------------------------------------------------+
                                  |
                     https://<frontend>/api/...
                                  |
                                  v
   +-------------------------------------------------------+
   |   FRONTEND project (Vercel)                            |
   |   - static files: HTML, JS, CSS, icons, sw.js          |
   |   - api/proxy.js  --> har /api ko backend pe bhejta hai |
   +-------------------------------------------------------+
                                  |
                       ${BACKEND_URL}/api/...
                                  |
                                  v
   +-------------------------------------------------------+       +-------------------+
   |   BACKEND project (Vercel) — Express server (1 function)|<----->| Google / MS / Zoho|
   |   - better-auth  (login, session, SSO, rate limit)      | OAuth | (SSO, optional)   |
   |   - routes: users, roles, products, requests, assets    |       +-------------------+
   |   - middleware: requireAuth, requireRole                |
   +-------------------------------------------------------+
            |                                     |
            | Prisma (SQL)                        | cache + sessions (optional)
            v                                     v
   +--------------------+               +----------------------+
   |   POSTGRES          |               |   REDIS               |
   |   asli data (sach)  |               |   lists/details copy  |
   |   db.prisma.io      |               |   login sessions      |
   |   (local: Docker)   |               |   rate-limit counters |
   +--------------------+               |   Upstash / Docker    |
                                         +----------------------+
```

Simple bhasha me:
- **Browser** = dukaan ka counter (jo customer dekhta hai)
- **Proxy** = darwaaza (sab /api wali cheezein yahin se andar jaati hain — cookie isi se first-party rehti hai)
- **Express backend** = dukaan ka manager (rules check karta hai, kaam karta hai)
- **Postgres** = godown/register (asli data, permanent) — **ye gaya to sab band** (file 16)
- **Redis** = counter pe rakhi diary (jaldi dekhne ke liye copy + kaun login hai — kho jaaye to bhi godown me sab hai)

Har flow ka step-by-step diagram → [15](15-flows-stick-diagrams.md). Kahan toot sakta hai → [16](16-bottlenecks-aur-spof.md).

---

## Folder map

```
asset-final/
 |
 +-- docker-compose.yml       <- LOCAL only: assets-postgres (:5434) + assets-redis (:6379)
 |
 +-- frontend/                <- React app (Vite)
 |    +-- index.html          <- pehla page, SEO tags, theme script
 |    +-- vite.config.js      <- build, dev proxy, robots/sitemap/sw.js banana
 |    +-- vercel.json         <- /api rewrite -> proxy, headers
 |    +-- api/proxy.js        <- Vercel pe /api forward karne wala function
 |    +-- pwa/sw.js           <- service worker (offline shell)
 |    +-- public/             <- icons, manifest, og-image
 |    +-- src/
 |         +-- main.jsx       <- app yahan se start hota hai
 |         +-- routes/        <- har file = ek page (TanStack Router)  -> file 09
 |         +-- features/      <- app shell, requests, assets (QR label), auth, bento
 |         +-- components/    <- UserAvatar, AccountMenu, ThemeToggle, SiteChrome
 |         +-- lib/           <- access (roles), guard, api, format, seo, theme
 |         +-- queries/       <- React Query: session, requests, assets
 |         +-- kit/           <- homepage illustrations wala UI kit (vendored)
 |
 +-- backend/                 <- Express API
 |    +-- prisma/schema.prisma    <- DB ka naksha (tables)          -> file 05
 |    +-- prisma/migrations/      <- DB changes ki history (9 migrations)
 |    +-- generated/prisma/       <- Prisma client (auto, git me nahi)
 |    +-- scripts/
 |    |    +-- dev.mjs                 npm run dev (server + Prisma compile watcher)
 |    |    +-- compile-prisma-client   .ts -> .js
 |    |    +-- create-admin.js         pehla admin
 |    |    +-- seed-dev.js             LOCAL test accounts + data
 |    |    +-- seed-demo.js            demo licences + hardware
 |    +-- src/
 |         +-- server.js      <- local pe server start
 |         +-- app.js         <- Express app: cors, better-auth, routes
 |         +-- config/env.js  <- .env padhna
 |         +-- lib/           <- auth.js, prisma-client.js, cache.js (Redis)
 |         +-- middleware/    <- requireAuth, requireRole, errors
 |         +-- constants/     <- roles.js (kaun kya kar sakta hai ki lists)
 |         +-- modules/
 |              +-- users/      Setup (admin)
 |              +-- roles/      role list
 |              +-- products/   catalog (hardware + software)
 |              +-- requests/   poora request workflow
 |              +-- assets/     hardware, licences, stock.js (hand-out), scan
 |              +-- health/     /api/health (+ Redis status)
 |
 +-- docs/                    <- tu yahan hai :)
```

---

## Tech stack (aur har ek ka kaam)

| Cheez | Kya hai | Yahan kya karta hai |
|---|---|---|
| **React 19** | UI library | screens banata hai |
| **Vite** | build tool | dev server + production bundle + dev proxy |
| **TanStack Router** | routing | URL → page, guards, page titles |
| **TanStack Query** (React Query) | data fetching + cache | API se data laana, yaad rakhna |
| **Express 5** | Node web server | API routes |
| **better-auth** | auth library | login, signup, session, Google/MS/Zoho, rate limit |
| **Prisma 7** | ORM | JS se DB queries (`prisma.user.findMany()`) |
| **Postgres** | database | asli data |
| **Redis** | in-memory store | read cache (tags) + sessions + rate limit |
| **qrcode** | library | asset labels ka QR |
| **Vercel** | hosting | frontend + backend deploy (2 projects) |

## 7 roles, ek line me

```
 admin ......... sab kuch, Setup, Approvals (manager chunna)
 employee ...... apni requests, apne assets
 manager ....... jo requests admin ne bheji, unhe stock se dena / asset manager se maangna
 procurer ...... sab requests dekhna + banana, assets manage, inventory view
 technician .... assets + inventory sirf dekhna
 asset_manager . stock laana (restock), assets manage, inventory
 vendor ........ abhi sirf dashboard
```
Poori table → file 04.

> **Jargon — ORM:** "Object Relational Mapper". SQL likhne ki jagah JS likho:
> `prisma.product.findMany()` → andar se `SELECT * FROM product` ban jaata hai.

> **Jargon — SPA:** "Single Page Application". Server sirf ek `index.html` deta hai,
> fir saare pages browser me JS se bante hain. Isliye page change pe white flash nahi hota.

> **Jargon — SPOF:** "Single Point of Failure" — ek cheez jo gayi to sab band. File 16.

Aage chalo → [02 — Request ka safar](02-request-ka-safar.md)
