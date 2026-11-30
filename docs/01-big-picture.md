# 01 — Big picture: app hai kya?

**NimitTech Assets** = company ke laptops, phones, monitors waghera ka hisaab-kitaab.
Kaun maang raha hai, kisko mila, kab approve hua — sab ek jagah.

Abhi (iteration 1) me main cheez bani hai: **Employee electronics request karta hai**, admin users manage karta hai.

---

## Poora system ek diagram me

```
                         INTERNET
                            |
                            v
   +---------------------------------------------------+
   |   BROWSER  (Chrome / phone)                        |
   |   React app — jo tu screen pe dekhta hai           |
   +---------------------------------------------------+
                            |
                 https://<frontend>/api/...
                            |
                            v
   +---------------------------------------------------+
   |   FRONTEND project (Vercel)                         |
   |   - static files: HTML, JS, CSS, icons             |
   |   - api/proxy.js  --> /api ko backend pe bhejta hai |
   +---------------------------------------------------+
                            |
                  ${BACKEND_URL}/api/...
                            |
                            v
   +---------------------------------------------------+
   |   BACKEND project (Vercel) — Express server         |
   |   - better-auth  (login, session)                   |
   |   - routes: users, roles, products, requests        |
   |   - middleware: requireAuth, requireRole            |
   +---------------------------------------------------+
            |                                   |
            | Prisma (SQL)                      | cache (optional)
            v                                   v
   +------------------+               +------------------+
   |   POSTGRES        |               |   REDIS           |
   |   asli data       |               |   fast copy       |
   |  (Prisma Postgres)|               |  (Upstash/Docker) |
   +------------------+               +------------------+
```

Simple bhasha me:
- **Browser** = dukaan ka counter (jo customer dekhta hai)
- **Proxy** = darwaaza (sab /api wali cheezein yahin se andar jaati hain)
- **Express backend** = dukaan ka manager (rules check karta hai, kaam karta hai)
- **Postgres** = godown/register (asli data, permanent)
- **Redis** = counter pe rakhi chhoti diary (jaldi dekhne ke liye copy — kho jaaye to bhi godown me sab hai)

---

## Folder map

```
asset-final/
 |
 +-- frontend/               <- React app (Vite)
 |    +-- index.html         <- pehla page, SEO tags yahin
 |    +-- vite.config.js     <- build settings, SEO/PWA plugin
 |    +-- api/proxy.js       <- Vercel pe /api forward karne wala function
 |    +-- pwa/sw.js          <- service worker (offline/install)
 |    +-- public/            <- icons, manifest, og-image
 |    +-- src/
 |         +-- main.jsx      <- app yahan se start hota hai
 |         +-- routes/       <- har file = ek page (TanStack Router)
 |         +-- features/     <- bade UI tukde (app shell, requests, auth, bento)
 |         +-- components/   <- chhote reusable (avatar, account menu)
 |         +-- lib/          <- helpers (access/roles, api, format, seo, theme)
 |         +-- queries/      <- React Query ke "data kaise laana hai"
 |         +-- kit/          <- homepage illustrations wala UI kit
 |
 +-- backend/                <- Express API
 |    +-- prisma/schema.prisma   <- DB ka naksha (tables)
 |    +-- prisma/migrations/     <- DB me changes ka history (SQL)
 |    +-- generated/prisma/      <- Prisma ka bana hua client (auto, git me nahi)
 |    +-- scripts/               <- dev.mjs, compile, create-admin
 |    +-- src/
 |         +-- server.js     <- local pe server start
 |         +-- app.js        <- Express app: middleware + routes
 |         +-- config/env.js <- .env padhna
 |         +-- lib/          <- auth.js, prisma-client.js, cache.js
 |         +-- middleware/   <- requireAuth, requireRole, errors
 |         +-- modules/      <- users, roles, products, requests, health
 |         +-- constants/    <- roles list
 |
 +-- docs/                   <- tu yahan hai :)
 +-- DEPLOY.md               <- Vercel deploy steps
```

---

## Tech stack (aur har ek ka kaam)

| Cheez | Kya hai | Yahan kya karta hai |
|---|---|---|
| **React 19** | UI library | screens banata hai |
| **Vite** | build tool | dev server + production bundle |
| **TanStack Router** | routing | URL → page, guards, page titles |
| **TanStack Query** (React Query) | data fetching + cache | API se data laana, yaad rakhna |
| **Express 5** | Node web server | API routes |
| **better-auth** | auth library | login, signup, session, Google/MS/Zoho |
| **Prisma 7** | ORM | JS se DB queries (`prisma.user.findMany()`) |
| **Postgres** | database | asli data |
| **Redis** | in-memory store | read cache |
| **Vercel** | hosting | frontend + backend deploy |

> **Jargon — ORM:** "Object Relational Mapper". SQL likhne ki jagah JS likho:
> `prisma.product.findMany()` → andar se `SELECT * FROM product` ban jaata hai.

> **Jargon — SPA:** "Single Page Application". Server sirf ek `index.html` deta hai,
> fir saare pages browser me JS se bante hain. Isliye page change pe white flash nahi hota.

Aage chalo → [02 — Request ka safar](02-request-ka-safar.md)
