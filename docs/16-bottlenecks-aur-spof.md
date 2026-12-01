# 16 — Bottlenecks aur SPOF (kahan atkega, kahan tootega)

**SPOF** = Single Point of Failure: ek cheez jo gayi to poora app (ya ek poora kaam) band.
**Bottleneck** = jahan sab kuch dheema ho jaata hai ya line lag jaati hai (computer ki ya insaan ki).

Ye file code padh ke likhi hai (1 Dec 2026). **Abhi kuch fix nahi kiya** — neeche "Ilaaj" sirf suggestion hai.
Flows ke diagrams → [15](15-flows-stick-diagrams.md).

```
 Marking
 -------
 [X]  hard SPOF     — gaya to app band
 [~]  soft SPOF     — gaya to app chalta hai, par kuch toot-ta / dheema / risky
 [ok] safe          — fallback hai
```

---

## 1. SPOF map — ek nazar me

```
                         [ok] Google / MS / Zoho
                               (gaye to password login chalta hai)
                                         |
 [ok] Browser ----> [X] Frontend Vercel ----> [X] api/proxy.js ----> [X] Backend Vercel (Express)
      SW: offline       static + proxy          BACKEND_URL env          ek hi deployment
      shell only                                 galat = sab API 502      BETTER_AUTH_SECRET
                                                                          galat = sab logout
                                                                 |                  |
                                                                 v                  v
                                                        [X] Postgres          [~] Redis
                                                        ek DB, koi replica     cache   -> fallback Postgres [ok]
                                                        sessions ka fallback   sessions-> fallback Postgres [~ verify]
                                                        bhi yahi               rate limit -> band ho jaata [~]
                                                                               deactivate -> 503 [~ jaan-boojh ke]
                                                                               role change -> stale risk [~ GAP]

 Insaan:   [X] Admin (har request route karta)   [~] Manager   [~] Asset manager
 Deploy:   [X] migration order (_y)              [~] Prisma compile step
```

---

## 2. Technical SPOFs (detail)

| # | Kya | Mark | Gaya to kya hota hai | Kahan (code) | Ilaaj (suggestion) |
|---|---|---|---|---|---|
| S1 | **Postgres** (`db.prisma.io`, ek DB) | [X] | Sab band: login, lists, sab. Redis sirf purani copy deta hai, aur woh bhi sirf cached reads | `lib/prisma-client.js` | Provider ka backup + point-in-time restore on karo; pooled URL; health alert |
| S2 | **Backend Vercel function** | [X] | Saari `/api/*` 502 | `backend/src/app.js` | Vercel ka status alert; `/api/health` pe uptime monitor |
| S3 | **Frontend proxy** `api/proxy.js` | [X] | Backend zinda ho tab bhi browser tak kuch nahi pahunchta | `frontend/api/proxy.js` | Uptime monitor `<frontend>/api/health` (ye dono hop check karta hai) |
| S4 | **`BACKEND_URL` env** (frontend project) | [X] | Galat/khaali → `500 BACKEND_URL is not set` ya 502 | proxy.js | Deploy checklist me check; health monitor |
| S5 | **`BETTER_AUTH_SECRET`** | [X] | Badla / khoya → saare cookies invalid, sab logout | `config/env.js` | Secret ek jagah safe rakho, rotate plan likho |
| S6 | **`BETTER_AUTH_URL` + `CORS_ORIGIN`** | [X] | Galat domain → login ke baad wapas /login (cookie nahi lagti) | `lib/auth.js`, `app.js` | Custom domain pe dono saath badlo (DEPLOY.md) |
| S7 | **Migration order** `20261130124219_y` | [X] (deploy) | Fresh DB pe `db:deploy` fail: index `asset_productId_status_idx` us waqt bana hi nahi (wo `20261202...` me banta hai, asset table bhi `20261201...` me) | `prisma/migrations/20261130124219_y` | Naya timestamp (sabse last) + `DROP INDEX IF EXISTS` |
| S8 | **Prisma client compile** | [~] | `prisma generate` akela chala → `.js` gaayab → backend crash. Vercel build me compile fail → deploy fail | `scripts/compile-prisma-client.mjs`, `dev.mjs` | Local: `dev.mjs` khud theek karta. CI me `npm run build` check |
| S9 | **Redis — read cache** | [ok] | Postgres se padhta hai, bas dheema | `lib/cache.js` `cached()` | — |
| S10 | **Redis — sessions** | [~] | Config ke hisaab se Postgres fallback (`storeSessionInDatabase: true`). **Verify karna hai** ki better-auth ka version Redis miss pe sach me DB padhta hai — warna Redis down = sab logout | `lib/auth.js` | Redis band karke local test: login bacha rehta hai? |
| S11 | **Redis — rate limit** | [~] | Redis down → `increment` 0 deta hai → login ka brute-force limit **band** (fail-open) | `cache.js` `sessionStore.increment` | Theek hai abhi; par Redis down alert zaroori |
| S12 | **Redis — deactivate** | [~] | Redis down → deactivate 503 (jaan-boojh ke, warna session zinda reh jaata). Admin kisi ko turant band nahi kar sakta | `user.service.js` update | Theek design; alert lagao |
| S13 | **Redis — role change / delete** | [~] **GAP** | Redis "down" ke waqt role badla ya user delete kiya → `refreshUserSessions` / `deleteUserSessions` Redis me chupchaap fail → Redis wapas aaya to **purana session purane role ke saath** (jaise admin se employee banaya, par admin hi dikhega) session expiry tak (better-auth default ~7 din). Deactivate ke liye check hai, role change/delete ke liye nahi | `user.service.js` update + remove | Role change aur delete pe bhi wahi `cacheStatus()` check (503) lagao |
| S14 | **Upstash latency** | [~] | Upstash dheema (down nahi) → `cached()` me koi timeout nahi → har API call utna hi dheema | `cache.js` upstash driver | Redis calls pe ~300ms timeout, phir Postgres |
| S15 | **SSO providers** | [ok] | Google down → Google login nahi, password chalta | `lib/auth.js` | — |
| S16 | **Service worker** | [ok] | Offline me sirf shell; API kabhi cache nahi | `pwa/sw.js` | — |

---

## 3. Insaano wale SPOF / bottleneck (workflow)

```
 Esha raise karti hai
      |
      v
 +------------------+   SIRF admin route kar sakta hai.
 |  ADMIN (Asha)    |   Ek hi admin + chhutti  = har nayi request "Submitted" pe atki.   [X]
 +------------------+   Employee ka manager pehle se pata hai (reportingTo), fir bhi
      |                 admin ko haath se bhejna padta hai.
      v
 +------------------+   Request sirf usi manager (ya admin) ke paas.
 |  MANAGER (Manoj) |   Manoj chhutti pe = uski saari "In review" atki.                 [~]
 +------------------+   Admin re-route kar sakta hai (bachaav hai), par khud dekhna padega.
      |
      v
 +------------------+   Restock sirf asset manager ya admin.
 |  ASSET MANAGER   |   Ek asset manager = stock ki ek hi line.                          [~]
 +------------------+
      |
      v
   Fulfilled

 Upar se: koi email / reminder / SLA nahi -> kisi ko pata hi nahi chalta ki unka wait ho raha hai.
```

| # | Kya | Ilaaj (suggestion) |
|---|---|---|
| H1 | Admin har request route karta | Employee ka `reportingTo` set hai to **auto-route** usi manager ko; admin sirf jinka manager nahi |
| H2 | Ek request = ek manager | Manager inactive/chhutti pe → admin ko "atki hui" list (X din se In review) |
| H3 | Koi notification nahi | Har step pe email (roadmap me hai) + "X din se pending" badge |
| H4 | Manager role badalna mushkil | Theek hai (block karta hai jab tak log/requests move na ho) — par bulk "move all to manager Y" button nahi hai |

---

## 4. Performance bottlenecks (computer wale)

### B1 — Har API call me do serverless hop

```
 Browser -> [proxy fn] -> [Express fn] -> Redis / Postgres
              cold start    cold start
              + 1 HTTPS     + 1 HTTPS
```
Do functions = do cold starts, do network hop. Har click pe ye kharcha.
**Ilaaj:** dono projects same Vercel region me (DB ke paas); ya baad me Vercel rewrite seedha backend pe (bina function) agar cookie domain same ho.

### B2 — Redis round trips per request

```
 GET /api/requests (cache HIT):
   1. session GET            (requireAuth)
   2. tag versions MGET      (cached)
   3. data GET               (cached)
 MISS pe: + Postgres + SET
 Upstash REST me har ek = HTTPS call (~5–30 ms)
```
**Ilaaj:** session + tags ek pipeline me; ya tag versions ko request ke andar memo karo.

### B3 — Bump = sabka cache ek saath gaya (stampede)

```
 Koi bhi request raise/assign  -> bump(REQUESTS)
     -> requests:list:all          stale
     -> har user ki list           stale
     -> har manager ki review list stale
     -> HAR request detail         stale  (detail REQUESTS + USERS + INVENTORY pe depend)
 Agle kuch second me sab log refresh -> sab MISS -> sab Postgres pe ek saath
```
- Ek seat dena (INVENTORY) bhi **har** request ka detail cache uda deta hai.
- Profile me naam badla (USERS) → saari lists + details stale.
- Koi "single-flight" nahi: 20 log ek saath MISS = 20 same queries.
**Ilaaj:** detail ko sirf us request ke tag pe; MISS pe chhota lock (`SET NX`) taaki ek hi Postgres query jaaye.

### B4 — Lists me pagination nahi

| Endpoint | Kya laata hai | Badhega to |
|---|---|---|
| `GET /api/requests` (staff) | **saari** requests + items + log | 10k requests = MBs JSON, Redis me bhi |
| `GET /api/users` | saare users | theek, par bina limit |
| `GET /api/assets/hardware` (staff) | **saare** assets | 5k laptops = bhaari page |
| `GET /api/assets/software/licenses` | saare licences + saare holders | seats badhe to bhaari |
| `GET /api/assets/people` | saare active users | dropdown bhaari |

Frontend bhi poori list leke **browser me** filter/ginti karta hai (dashboard counts, Approvals, Requests tabs).
**Ilaaj:** server pe `?status=&page=`; dashboard ke liye alag `/requests/counts`.

### B5 — Request detail ka MISS bhaari hai

```
 loadDetail(id)
   |-- request + items + timeline
   |-- availability()   -> GROUP BY saare assets  +  saare active licences + seat count   (poori company ka stock!)
   |-- in-stock units   -> us product ke saare In-stock assets (25 dikhte, par sab padhte)
```
Aur B3 ki wajah se ye MISS baar-baar hota hai.
**Ilaaj:** availability sirf us request ke productIds ke liye.

### B6 — Lambe transactions (5 second limit)

```
 restock (hardware), 50 units:
   har unit: create + update(assetNo) + 2 history inserts  ~4 queries
   50 units ~ 200 queries, ek ke baad ek, Vercel -> db.prisma.io network pe
   Prisma interactive transaction default timeout = 5s   -> bade restock pe fail ho sakta
   aur us dauraan rows locked
```
`takeSeat` bhi har licence pe alag `count` chalata hai (lock ke andar).
**Ilaaj:** `createMany` + assetNo ek SQL se; ya transaction `timeout` badhao; quantity cap kam.

### B7 — Postgres connections (serverless)

Har Vercel instance apna `pg` pool (`PrismaPg`) banata hai. Traffic spike = bahut instances = bahut connections → DB ki limit.
**Ilaaj:** provider ka **pooled** connection string (DEPLOY.md me likha hai — check karo prod me wahi hai).

### B8 — Har page pe extra calls

- Manager ke liye `AppShell` har page pe `/requests/review` laata hai (sidebar count) — 30s staleTime, theek, par list poori aati hai sirf ginti ke liye.
- `_authed` har navigation pe session check (60s cache) — theek.

---

## 5. Latency budget — ek click (andaaza, production)

```
 Browser ──► proxy fn ──► Express fn ──► Redis x3 ──► (MISS) Postgres ──► wapas
   ~20ms      0–800ms      0–800ms        3 x 5–30ms     20–200ms
              (cold)       (cold)
 Garam (warm) + HIT:   ~60–150 ms
 Thanda (cold) + MISS: ~1–2 s
```
(Numbers andaaza hain; asli naapne ke liye Vercel logs / browser Network tab.)

---

## 6. Priority list (kya pehle)

```
 P0  (data / security / deploy toot-ta hai)
   [ ] S7  migration _y ka order theek karo (fresh DB deploy fail)
   [ ] S13 role change + delete pe bhi "Redis down to 503" check
   [ ] S10 test: Redis band, login bacha rehta hai? (fallback verify)

 P1  (log rukte hain / app dheema)
   [ ] H1  reportingTo hai to auto-route (admin bottleneck hatao)
   [ ] H3  email / reminder har step pe
   [ ] B6  restock ko batch karo / transaction timeout
   [ ] S14 Redis calls pe chhota timeout

 P2  (scale pe dikkat)
   [ ] B4  pagination + counts endpoint
   [ ] B3  detail cache ke tags patle karo + stampede lock
   [ ] B5  availability sirf zaroori products ki
   [ ] S1/S2/S3 uptime monitor + DB backup check
```

> **Yaad rakh:** Postgres sach hai — wahi asli SPOF hai. Redis gaya to app dheema, Postgres gaya to app band.

Wapas index → [00-README.md](00-README.md)
