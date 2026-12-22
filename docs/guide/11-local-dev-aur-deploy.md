# 11 — Local dev aur Vercel deploy

## Local = Docker, Production = alag (kabhi mix nahi)

```
 LOCAL (tera laptop)                         PRODUCTION (Vercel)
 -------------------                         -------------------
 Postgres: Docker  localhost:5434            Postgres: db.prisma.io
 Redis:    Docker  localhost:6379            Redis:    Upstash
 test accounts: *@dev.local                  test accounts: KABHI NAHI
 login page pe "Local dev only" panel        panel build se hi gaayab
```

Pehli baar setup:
```
 docker compose up -d          # repo root se: assets-postgres + assets-redis
 cd backend
 npm run db:deploy             # tables + catalog (LOCAL DB pe, kyunki .env local hai)
 npm run dev:seed              # 8 test accounts + licences + hardware + 5 requests (har stage ka ek)
 npm run dev:procurement       # 3 vendors (teeno tax case), ek budget, keep levels — kharidna chalane ke liye
 npm run dev
```
`npm run dev:seed -- --reset` = local data saaf karke dobara seed (catalog + roles bache rehte hain).
`npm run dev:fresh` = wahi saaf-safai, par **khaali shuruaat**: accounts + stock, koi request nahi, kisi ke paas kuch nahi (flow khud se chalane ke liye — file 06).
`docker compose down -v` = local DB poora delete.
`npm run dev:db` = backend folder se hi Docker up (`--wait`, healthy hone tak ruko).

**Dhyan (fresh DB):** `down -v` ke baad `db:deploy` abhi migration `20261130124219_y` pe fail hogi
(wo ek index drop karti hai jo baad me banta hai). Ilaaj file 12 me.

**Test accounts (password sabka `password123`):**
| Email | Role |
|---|---|
| admin@dev.local | Admin |
| esha@dev.local, ravi@dev.local | Employee (manager: Manoj) |
| manager@dev.local | **Manager** (Esha + Ravi ka manager, "To review") |
| procurer@dev.local | Procurer |
| technician@dev.local | Technician |
| assets@dev.local | Asset manager |
| accounts@dev.local | Accountant |
| vendor@dev.local | Vendor (`dev:procurement` ke baad Sharma Computers ke order dikhte hain) |

Login page pe neeche dashed box me har role ka button — ek click me us role se login.

**Production ko kaise bachaya:**
- `dev:seed` DATABASE_URL check karta hai — localhost nahi hai to **mana kar deta hai**
- Login panel `import.meta.env.DEV` ke peeche hai — production build me code hi nahi jaata (verify kiya: `dist/` me `dev.local` kahin nahi)
- `.env` me production DB aur Upstash **commented** hain. Production pe migration chalani ho to:
  `DATABASE_URL="<prod url>" npm run db:deploy`  (jaan-boojh ke, ek command ke liye)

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
   |-- spawn: node --watch-path=src --watch-path=generated --watch-path=.env src/server.js
           src / generated / .env me kuch badla --> server restart
```
`.env` badla (DB ya Redis switch) → server khud restart ho jaata hai. (Frontend ka `.env` badla → Vite restart karo.)

### Backend scripts
| Command | Kab |
|---|---|
| `npm run dev` | roz ka kaam |
| `npm run db:generate` | schema ke baad client banana (generate + compile) |
| `npm run db:migrate` | schema badla, naya migration banana (dev DB) |
| `npm run db:deploy` | pending migrations chalana (prod ke liye bhi) |
| `npm run db:studio` | DB ko browser me dekhna (Prisma Studio) |
| `npm run create-admin -- email pass "Naam"` | admin banana |
| `npm run dev:db` | local Docker Postgres + Redis up |
| `npm run dev:seed` / `-- --reset` | test accounts + demo data (sirf localhost DB) |
| `npm run dev:fresh` | saaf shuruaat: accounts + stock, koi request nahi |
| `npm run db:seed-demo` / `-- --remove` | sirf demo licences + hardware |
| `npm run dev:bills` | repair bills ka sample data |
| `npm run dev:procurement` / `-- --remove` | vendors + budget + keep levels; vendor@dev.local ka portal yahin on hota hai |
| `npm run dev:check-procurement` | kharidne ki poori chain ka test (68 check, sirf localhost DB) |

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

Poori detail: `docs/DEPLOY.md`. Deploy ka diagram → file 15 (Flow 11). Kya-kya ek jagah toot sakta hai → file 16.

> **Jargon — Serverless function:** server hamesha chalu nahi rehta. Request aayi to
> Vercel function jagata hai, kaam karke so jaata hai. Isliye "lagaataar connection"
> wali cheezein (TCP Redis) kam suit karti hain, REST behtar.

Aage → [12 — Jab kuch toote](12-jab-kuch-toote.md)
