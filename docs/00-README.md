# NimitTech Assets — Docs (padhne ka order yahi hai)

Bhai, ye folder poore app ka "andar kya chal raha hai" wala guide hai.
Files number se hain — **01 se shuru karo, 14 tak jao**. Har file pichli wali pe build karti hai.

```
   START
     |
     v
 [01] Big picture ............ app hai kya, pieces kaun se
     |
 [02] Request ka safar ........ ek click browser se DB tak kaise jaata hai
     |
 [03] Login + session ......... cookie, better-auth, Google/Zoho, deactivate
     |
 [04] Roles (RBAC) ............ kaun kya dekh sakta hai, aur kyun
     |
 [05] Database ................ tables, Prisma, migrations, wo .js wala jugaad
     |
 [06] Employee request flow ... "New request" button se REQ-00001 tak
     |
 [07] Admin setup ............. user banana, role badalna, deactivate
     |
 [08] Redis cache ............. fast reads, HIT/MISS, invalidation
     |
 [09] Frontend andar se ....... TanStack Router, React Query, folders
     |
 [10] SEO + PWA + speed ....... Google, install, lazy load
     |
 [11] Local dev + deploy ...... npm run dev, .env, Vercel
     |
 [12] Jab kuch toote .......... common errors aur unka ilaaj
     |
 [13] Aage kya ................ kya bana, kya baaki
     |
 [14] Hardware vs Software .... laptops (assets) aur licences (seats)
     |
     v
   DONE  (ab tu expert hai)
```

| # | File | Ek line me |
|---|---|---|
| 01 | [01-big-picture.md](01-big-picture.md) | Poora system ek nazar me |
| 02 | [02-request-ka-safar.md](02-request-ka-safar.md) | Browser → proxy → Express → Prisma → Postgres |
| 03 | [03-login-aur-session.md](03-login-aur-session.md) | Sign in, cookie, SSO, deactivated user |
| 04 | [04-roles-rbac.md](04-roles-rbac.md) | 6 roles, menu, guards, backend checks |
| 05 | [05-database.md](05-database.md) | Tables aur unke rishte |
| 06 | [06-employee-request-flow.md](06-employee-request-flow.md) | Request banane ka poora flow |
| 07 | [07-admin-setup.md](07-admin-setup.md) | Users manage karna |
| 08 | [08-redis-cache.md](08-redis-cache.md) | Cache kaise kaam karta hai |
| 09 | [09-frontend-andar-se.md](09-frontend-andar-se.md) | React app ka structure |
| 10 | [10-seo-pwa-speed.md](10-seo-pwa-speed.md) | SEO, PWA, performance |
| 11 | [11-local-dev-aur-deploy.md](11-local-dev-aur-deploy.md) | Chalana aur deploy karna |
| 12 | [12-jab-kuch-toote.md](12-jab-kuch-toote.md) | Debugging guide |
| 13 | [13-aage-kya.md](13-aage-kya.md) | Roadmap |
| 14 | [14-hardware-software.md](14-hardware-software.md) | Assets, licences, seats, demo data |

**Extra PDFs (pehle bane the, approval ke liye):**
- `overview.pdf` — poora flow ek PDF me
- `permissions.pdf` — permission-based access ka plan (abhi bana nahi, approve karna hai)

> Tip: diagrams me `-->` matlab "data/call is taraf jaata hai", `[ ]` matlab ek cheez (server, file, table), `( )` matlab koi action.
