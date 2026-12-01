# 15 — Saare flows ek jagah (stick diagrams)

Ye file **sirf diagrams** hai. Har flow start se end tak, har hop pe kya hota hai aur kahan fail ho sakta hai.
Bottlenecks aur SPOF ki poori list agli file me → [16 — Bottlenecks aur SPOF](16-bottlenecks-aur-spof.md).

```
 Legend
 ------
 [box]      ek cheez (server, function, table)
 (action)   koi kaam jo hota hai
 -->        call / data is taraf jaata hai
 ..>        optional / fallback raasta
 !!         yahan fail ho sakta hai (file 16 me detail)
 {lock}     DB row lock (FOR UPDATE)
```

---

## Flow 1 — Poora system: kaun kisse baat karta hai

```
                               +----------------------+
                               |  Google / Microsoft  |
                               |  Zoho (SSO, optional)|
                               +----------^-----------+
                                          | OAuth redirect
                                          |
 [Browser / PWA] ---HTTPS---> [Frontend Vercel project] ---HTTPS---> [Backend Vercel project]
   React SPA                    static files (dist/)                  Express app (1 function)
   React Query cache            api/proxy.js  !! hop 1                better-auth, routes, services
   service worker (sw.js)       (har /api/* yahin se)                 !! hop 2 (cold start)
                                                                         |            |
                                                          Prisma (TCP)   |            |  REST/TCP
                                                                         v            v
                                                                  [Postgres]     [Redis]
                                                                  db.prisma.io   Upstash (prod)
                                                                  !! SPOF        Docker (local)
                                                                  sach (truth)   copy + sessions
                                                                                 + rate-limit
```

Ek line me: **browser → proxy → Express → (Redis, Postgres)**. Postgres ke bina kuch nahi chalta. Redis ke bina app chalta hai, bas dheere.

---

## Flow 2 — Ek API call ka safar (GET /api/requests, production)

```
 Browser
   |  fetch("/api/requests", credentials: include)     cookie: better-auth.session_token
   v
 Service worker ---- /api/* ko chhoota bhi nahi (seedha network)
   v
 Frontend Vercel
   |  vercel.json rewrite:  /api/:path*  ->  /api/proxy?__path=requests
   v
 api/proxy.js  (Vercel Function #1)                         !! cold start #1
   |  headers copy (host/length hatao), body arrayBuffer
   |  fetch(BACKEND_URL + "/api/requests", redirect: manual)
   |  BACKEND_URL galat / backend down -> 502 "Can't reach the backend"
   v
 Express app.js  (Vercel Function #2)                       !! cold start #2
   |  cors -> /api/auth/* ? (better-auth) : express.json -> routes/index.js
   v
 request.routes.js
   |  requireAuth ---------------------------------------+
   |                                                     v
   |                                  auth.api.getSession(cookie)
   |                                     Redis GET assets:auth:<token>   (round trip 1)
   |                                     ..> nahi mila / Redis down -> Postgres session + user
   |                                  user.status != Active -> 403
   |  requireRole(admin, employee, manager, procurer, asset_manager)  -> nahi to 403
   v
 request.service.list(user)
   |  cached("requests:list:all", 600s, load, tags [requests, users])
   |     Redis MGET tag versions                                     (round trip 2)
   |     Redis GET  assets:requests:list:all@requests.7,users.3      (round trip 3)
   |        HIT  -> JSON parse -> return
   |        MISS -> Postgres findMany (items + people) -> Redis SET  (round trip 4)
   |  prices hatao agar role SEES_PRICES me nahi
   v
 JSON --> proxy --> browser --> React Query ["requests"] (30s fresh) --> screen
```

**Ginti:** cache HIT pe bhi ~3 Redis round trips + 2 function hops. Upstash REST me har round trip ek HTTPS call hai.

---

## Flow 3 — Login (email + password)

```
 [Login page] email + password
      |  authClient.signIn.email()
      v
 POST /api/auth/sign-in/email   (proxy -> Express -> better-auth)
      |
      |-- rate limit counter: Redis INCR assets:auth:rl:<ip+path>   (Redis down -> 0 -> limit OFF)
      |-- user dhoondo (Postgres: user)
      |-- password hash match (Postgres: account.password)
      |-- databaseHooks.session.create.before
      |       Postgres: user.status == Active ?   nahi -> 403 "Your account is deactivated"
      |-- session likho:  Postgres session row  +  Redis assets:auth:<token> (user copy ke saath)
      v
 Set-Cookie (httpOnly, frontend domain pe -> first-party)
      |
      v
 Frontend: sessionQuery fresh fetch (staleTime 0) -> navigate(redirect || /dashboard)
```

## Flow 4 — Login (Google / Microsoft / Zoho)

```
 [Continue with Google]
      |  GET /api/auth-providers  -> kaunse buttons ke keys .env me hain
      |  authClient.signIn.social({ provider, callbackURL })
      v
 better-auth --302--> accounts.google.com   (proxy redirect follow NAHI karta, browser ko deta hai)
      |
 user "Allow"
      v
 /api/auth/callback/google?code=...
      |-- code -> token -> email
      |-- same email ka user hai?  -> account linking (same user)
      |   naya?                    -> user banao (role employee, status Active) -> bump(users)
      |-- session.create.before (deactivated? rok do)
      v
 cookie set -> callbackURL pe wapas
 fail?  -> /login?error=access_denied  -> sso-errors.js insaan wali bhasha
```

---

## Flow 5 — Request ki poori life (state machine)

```
                     employee / manager / admin / procurer
                                  |
                                  | POST /api/requests  (transaction: request + items + timeline + REQ-xxxxx)
                                  v
                          +----------------+
                          |   SUBMITTED    |   stage "With admin"
                          +----------------+
                                  |
              ADMIN (sirf admin)  | POST /:id/route {managerId}   (manager role wala, Active, khud ka nahi)
                                  v
                          +----------------+  <---- admin dobara route kar sakta (dusra manager)
                          |   IN REVIEW    |   stage "With manager"
                          +----------------+
                           |       |      \
          line stock me    |       |       \  line stock me nahi
          MANAGER: assign  |       |        \ MANAGER: ask-stock {note}
                           |       |         v
                           |       |   +------------------+
                           |       |   |  AWAITING STOCK  |   stage "With asset manager"
                           |       |   +------------------+
                           |       |         |
                           |       |         | ASSET MANAGER / ADMIN: restock
                           |       |         |   hardware: serials -> naye assets
                           |       |         |   software: licence me seats++
                           v       v         v
                    settle(): saari lines Assigned?
                                  |
                                  v
                          +----------------+
                          |   FULFILLED    |   stage "Closed", closedAt
                          +----------------+

  Kahin bhi (Submitted / In review / Awaiting stock) jab tak KUCH hand-over nahi hua:
     manager (jisko bheja) ya admin --reject {reason}--> [ REJECTED ]  stage "Closed"
```

### Ek line (request_item) ki life

```
   [Pending] --assign (sab mil gaye)--> [Assigned]
       |   \--assign (kuch mile)------> [Pending]  "1 more still needed"
       |
       +--ask-stock--> [Awaiting stock] --restock--> [Assigned]
                             \--assign (agar stock aa gaya)--> [Assigned]

 settle(request):  koi Pending?        -> IN REVIEW
                   koi Awaiting stock? -> AWAITING STOCK
                   sab Assigned        -> FULFILLED
```

---

## Flow 6 — Manager "Assign" (stock se dena) — andar ka transaction

```
 POST /api/requests/items/:id/assign  { assetIds?: [3, 4] }
      |
 lineFor()  (transaction ke BAHAR)
      |-- line + product + request + kitne diye ja chuke
      |-- actor = request ka manager?  ya admin?  ya (asset mgr + line Awaiting stock)?  nahi -> 403
      |-- request OPEN (In review / Awaiting stock)?  nahi -> 409
      |-- still = quantity - diye hue   (0 -> 409 "already fully assigned")
      v
 prisma.$transaction (interactive, default timeout ~5s)
      |
      +-- SOFTWARE:  takeSeat
      |      pehle se seat? -> 409
      |      SELECT licences of product ... {lock FOR UPDATE}
      |      har licence: count used seats -> free mili to seat create
      |
      +-- HARDWARE:  takeHardware
      |      picked ids?  SELECT ... WHERE id = ANY(ids) AND In stock {lock FOR UPDATE}
      |                   koi missing -> 409 "isn't in stock any more"
      |      nahi to:     SELECT ... In stock LIMIT n {FOR UPDATE SKIP LOCKED}
      |      update assets -> Assigned, history "Assigned to Esha"
      |
      |-- kuch nahi mila -> 409 "None in stock. Ask the asset manager"
      |-- line Assigned? (sab mil gaye to)
      |-- timeline entry
      |-- settle() -> request status
      v
 commit --> bump(REQUESTS, INVENTORY) --> saari request lists + details + stock caches stale
```

## Flow 7 — Asset manager "Add stock & assign"

```
 POST /api/requests/items/:id/restock { serialNumbers: [...] }
      |  role admin / asset_manager, line Awaiting stock
      v
 $transaction
      SOFTWARE: addSeats (licence totalSeats += still, ya naya 1-saal licence) -> takeSeat
      HARDWARE: har serial ke liye (loop!):
                  asset create -> assetNo update -> history "Added to stock" -> history "Assigned to X"
                  (~4 queries per unit; 50 units = ~200 queries ek transaction me)   !! file 16
      line -> Assigned, timeline, settle()
      v
 bump(REQUESTS, INVENTORY)
```

---

## Flow 8 — Cache: read, write, stale (tags)

```
 READ                                         WRITE
 ----                                         -----
 cached(key, ttl, load, {tags})               (koi bhi service write)
   |                                             |
   | MGET assets:tag:requests, assets:tag:users  | DB update (transaction)
   v                                             v
 key@requests.7,users.3                       bump(REQUESTS)  -> INCR assets:tag:requests  (7 -> 8)
   | GET                                         |
   +-- HIT  -> return                            v
   +-- MISS -> Postgres -> SET (ttl)          agla read: key@requests.8,... -> MISS -> Postgres
                                              purani key TTL (10 min) pe khud marti hai

 Kaunsa write kaunsa tag bump karta hai:
   catalog   -> products / categories
   roles     -> roles
   users     -> user add/edit/deactivate/delete, profile edit, signup  (better-auth hook)
   requests  -> raise, route, assign, ask-stock, restock, reject
   inventory -> hardware assign/return, seat give/take back, assign, restock
```

## Flow 9 — Admin user ko deactivate karta hai

```
 Setup -> [Deactivate] -> confirm()
      |  PATCH /api/users/:id { status: "Inactive" }   (admin only)
      v
 user.service.update
      |-- khud ko? -> 400
      |-- Redis configured hai par ping fail? -> 503 "Can't reach Redis"   (jaan-boojh ke)
      |-- user.status = Inactive  (Postgres)
      |-- deleteUserSessions(id)  -> Redis + Postgres dono se sessions gaayab
      |-- bump(USERS)
      v
 Us user ka agla click: getSession -> null -> /login
 Dobara login: session.create.before -> 403
 Agar koi session bach gaya: requireAuth status check -> 403
```

## Flow 10 — Asset ka QR scan

```
 [Label: QR = https://<site>/asset/NT-7K3M9QX2PA]
      |  phone camera / Scan page (BarcodeDetector) / USB scanner (type + Enter)
      v
 /asset/NT-7K3M9QX2PA
      |  _authed: login nahi? -> /login?redirect=/asset/NT-...
      |  guard("scan"): admin / manager / procurer / asset_manager  (warna -> /dashboard)
      v
 GET /api/assets/scan/NT-7K3M9QX2PA
      |  cached("inventory:asset:NT-...", tags inventory, users, requests)
      |  barcode ya assetNo se dhoondo + history + request link
      |  cost sirf price waale roles ko
      v
 Asset card: kiske paas, warranty (active / soon <=60 din / ended), history, label print
```

---

## Flow 11 — Deploy (code se production tak)

```
 git push (main)
      |
      +--> Vercel: nimittech-assets-api  (root backend/)
      |       npm install -> postinstall -> prisma generate -> compile-prisma-client.mjs (.ts -> .js)
      |       !! compile fail = backend deploy fail
      |
      +--> Vercel: nimittech-assets      (root frontend/)
              vite build -> dist/ + sw.js (BUILD_ID) + robots.txt + sitemap.xml
              api/proxy.js function (BACKEND_URL env)

 Migrations Vercel KHUD nahi chalata. Haath se:
   DATABASE_URL="<prod>" npm run db:deploy
   !! order galat migration (20261130124219_y) fresh DB pe fail hoti hai -> file 12 / 16
```

## Flow 12 — Kaun kiska wait karta hai (insaano ki chain)

```
 Esha (employee)
    | raise
    v
 Asha (ADMIN)  ---- sirf admin route kar sakta hai ----   !! human SPOF
    | route
    v
 Manoj (MANAGER) ---- sirf wahi manager (ya admin) ----
    | assign  /  ask-stock
    v
 Arjun (ASSET MANAGER) ---- ya admin ----
    | restock
    v
 Esha ko mil gaya (Fulfilled)

 Har teer ek "inbox" hai: Approvals (admin), To review (manager), Inventory (asset manager).
 Koi bhi chhutti pe -> request wahin ruki. Abhi koi email / reminder nahi.
```

Aage → [16 — Bottlenecks aur SPOF](16-bottlenecks-aur-spof.md)
