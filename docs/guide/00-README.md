# NimitTech Assets — Docs (padhne ka order yahi hai)

Bhai, ye folder poore app ka "andar kya chal raha hai" wala guide hai.
Files number se hain — **01 se shuru karo, 16 tak jao**. Har file pichli wali pe build karti hai.

> Last updated: **1 Dec 2026** (code ke saath mila ke). Code badle to yahan bhi badlo.

**Jaldi me ho? Ye teen padho:**

| Kya | Kahan |
| --- | --- |
| Poore project ka overview — modules, unka aapas ka rishta, aur **kahan abhi tootta hai** | [OVERVIEW.md](../reference/OVERVIEW.md) |
| Kaun kya kar sakta hai, step by step | [USER-ROLE-LIFECYCLE.md](../reference/USER-ROLE-LIFECYCLE.md) |
| API ki poori list, har endpoint plain English me + har module ka diagram | server chalao, phir **`/api/docs`** (machine ke liye `/api/openapi.json`) |

```
   START
     |
     v
 [01] Big picture ............ app hai kya, pieces kaun se, folder map
     |
 [02] Request ka safar ........ ek click browser se DB tak kaise jaata hai
     |
 [03] Login + session ......... cookie, better-auth, Redis sessions, SSO, deactivate
     |
 [04] Roles (RBAC) ............ 7 roles, kaun kya dekh sakta hai, aur kyun
     |
 [05] Database ................ saari tables, rishte, migrations, .js wala jugaad
     |
 [06] Request workflow ........ employee -> admin -> manager -> asset manager
     |
 [07] Admin setup ............. user banana, role/manager badalna, deactivate
     |
 [08] Redis cache ............. tags, HIT/MISS, sessions, rate limit
     |
 [09] Frontend andar se ....... TanStack Router, React Query, saare pages
     |
 [10] SEO + PWA + speed ....... Google, install, lazy load
     |
 [11] Local dev + deploy ...... Docker, npm run dev, test accounts, Vercel
     |
 [12] Jab kuch toote .......... common errors aur unka ilaaj
     |
 [13] Aage kya ................ kya bana, kya baaki
     |
 [14] Hardware vs Software .... laptops (assets), licences (seats), QR scan
     |
 [15] Saare flows ............. stick diagrams: har flow start se end tak
     |
 [16] Bottlenecks + SPOF ...... kahan atkega, kahan tootega, kya pehle theek karein
     |
     v
   DONE  (ab tu expert hai)
```

| # | File | Ek line me |
|---|---|---|
| 01 | [01-big-picture.md](01-big-picture.md) | Poora system ek nazar me |
| 02 | [02-request-ka-safar.md](02-request-ka-safar.md) | Browser → proxy → Express → Redis/Prisma → Postgres |
| 03 | [03-login-aur-session.md](03-login-aur-session.md) | Sign in, cookie, Redis session, SSO, deactivated user |
| 04 | [04-roles-rbac.md](04-roles-rbac.md) | 7 roles, menu, guards, backend checks |
| 05 | [05-database.md](05-database.md) | Saari tables aur unke rishte |
| 06 | [06-employee-request-flow.md](06-employee-request-flow.md) | Request ka poora workflow |
| 07 | [07-admin-setup.md](07-admin-setup.md) | Users manage karna |
| 08 | [08-redis-cache.md](08-redis-cache.md) | Cache + sessions kaise kaam karte hain |
| 09 | [09-frontend-andar-se.md](09-frontend-andar-se.md) | React app ka structure, saare routes |
| 10 | [10-seo-pwa-speed.md](10-seo-pwa-speed.md) | SEO, PWA, performance |
| 11 | [11-local-dev-aur-deploy.md](11-local-dev-aur-deploy.md) | Chalana aur deploy karna |
| 12 | [12-jab-kuch-toote.md](12-jab-kuch-toote.md) | Debugging guide |
| 13 | [13-aage-kya.md](13-aage-kya.md) | Roadmap |
| 14 | [14-hardware-software.md](14-hardware-software.md) | Assets, licences, seats, barcode/QR |
| 15 | [15-flows-stick-diagrams.md](15-flows-stick-diagrams.md) | **Saare flows ke diagrams** |
| 16 | [16-bottlenecks-aur-spof.md](16-bottlenecks-aur-spof.md) | **Bottlenecks, SPOF, priority list** |
| 17 | [17-checklist.md](17-checklist.md) | Ab tak kya kiya — list ab [PROGRESS.md](../../PROGRESS.md) mein hai |
| — | [DEPLOY.md](../reference/DEPLOY.md) | Vercel deploy steps (English) |

**PDFs (approval ke liye bane the — ab purane hain):**
- `procurement.pdf` — **asset kharidne ka pura plan (17 Dec). Ab bana hua hai** (buy list, PO, budget, vendor, dispatch, receive → stock, vendor dashboard). Plan me likhi do cheezein abhi baaki hain: accountant ki purchase copy aur vendor ka tax invoice, aur teen-taraf ka milaan (PO ↔ maal ↔ bill). Source: `procurement.html`.
- `overview.pdf` — iteration 1 ki snapshot (30 Nov). **Outdated:** usme "Requested / Waiting for Approval" wala purana flow hai, sessions Redis me nahi likha hai, Manager role nahi hai. Aaj ka flow → file 06 + 15.
- `permissions.pdf` — permission-based access ka plan, **abhi bana nahi, approval pending**. Dhyan: isme 6 roles hain (Manager column nahi); "Manager alag role?" wala sawaal ab decide ho chuka hai — haan, alag role hai (migration `20261204090000_manager_role`).

> Tip: diagrams me `-->` matlab "data/call is taraf jaata hai", `[ ]` matlab ek cheez (server, file, table), `( )` matlab koi action, `!!` matlab yahan toot sakta hai (file 16).
