# 11 — Local dev aur Vercel deploy

## Local pe chalana

```
 Terminal 1                         Terminal 2
 ----------                         ----------
 cd backend                         cd frontend
 npm install                        npm install
 npm run db:deploy   (pehli baar)   npm run dev
 npm run dev                            |
     |                                  v
     v                             http://localhost:5173
 http://localhost:3000             (/api -> :3000 proxy)
```

### `npm run dev` (backend) andar kya karta hai — `scripts/dev.mjs`

```
 dev.mjs
   |-- Prisma client compile (.ts -> .js)
   |-- generated/prisma pe nazar (fs.watch)
   |       .ts badli?  --> 0.4s ruko --> fir compile
   |-- spawn: node --watch-path=src --watch-path=generated src/server.js
           src me kuch badla --> server restart
```
**Dhyan:** `.env` badalne pe server khud restart **nahi** hota. Ctrl+C karke `npm run dev` dobara.

### Backend scripts
| Command | Kab |
|---|---|
| `npm run dev` | roz ka kaam |
| `npm run db:generate` | schema ke baad client banana (generate + compile) |
| `npm run db:migrate` | schema badla, naya migration banana (dev DB) |
| `npm run db:deploy` | pending migrations chalana (prod ke liye bhi) |
| `npm run db:studio` | DB ko browser me dekhna (Prisma Studio) |
| `npm run create-admin -- email pass "Naam"` | admin banana |

**Galti mat karna:** `npx prisma generate` akela mat chalao — `npm run db:generate` chalao.

---

## `.env` files

```
 backend/.env   (git me NAHI jaata)          frontend/.env
 ------------                                -------------
 DATABASE_URL          Postgres              BACKEND_URL   http://localhost:3000
 BETTER_AUTH_SECRET    random 32+ chars      SITE_URL      (optional, SEO)
 BETTER_AUTH_URL       frontend URL
 CORS_ORIGIN           frontend URL
 UPSTASH_REDIS_REST_*  ya REDIS_URL  (optional)
 GOOGLE_/MICROSOFT_/ZOHO_*           (optional SSO)
```
`.env.example` = template (git me jaata hai) → **asli secrets kabhi isme nahi**.

---

## Vercel pe deploy (2 projects, 1 repo)

```
                    GitHub repo (asset-final)
                     /                    \
       Root: frontend                   Root: backend
            |                                |
   [Vercel: nimittech-assets]      [Vercel: nimittech-assets-api]
     Vite build -> dist/             npm install -> postinstall
     api/proxy.js function             -> prisma generate + compile
     env: BACKEND_URL,                Express as one function
          SITE_URL (opt)             env: DATABASE_URL, BETTER_AUTH_*,
                                          CORS_ORIGIN, UPSTASH_*, SSO
```

### Checklist
1. Code commit + push (Vercel git se deploy karta hai)
2. Production DB pe: `DATABASE_URL="<prod>" npm run db:deploy`
3. Backend env vars set (Upstash wale bhi; `REDIS_URL=localhost` **mat** daalna)
4. Frontend env: `BACKEND_URL` = backend ka URL (no trailing slash)
5. Check: `https://<backend>/api/health` → `"cache": {"ok": true}`
6. Check: frontend kholo → login → dashboard
7. Pehla admin: `DATABASE_URL="<prod>" npm run create-admin -- ...`

Poori detail: root ki `DEPLOY.md`.

> **Jargon — Serverless function:** server hamesha chalu nahi rehta. Request aayi to
> Vercel function jagata hai, kaam karke so jaata hai. Isliye "lagaataar connection"
> wali cheezein (TCP Redis) kam suit karti hain, REST behtar.

Aage → [12 — Jab kuch toote](12-jab-kuch-toote.md)
