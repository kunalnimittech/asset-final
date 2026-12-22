# 09 — Frontend andar se (React + TanStack)

## App start kaise hota hai

```
 index.html
   |-- theme script (dark/light pehle paint se pehle -> no flash)
   |-- <script src="/src/main.jsx">
          |
          v
 main.jsx
   |-- static <title> hatao (routes apna title lagayenge)
   |-- QueryClient banao   (data cache)
   |-- Router banao        (routeTree.gen.ts se, defaultPreload "intent")
   |-- render <QueryClientProvider><RouterProvider/></...>
   |-- production me: service worker register (PWA)
```

---

## Routes = files (file-based routing)

```
 src/routes/
 |
 +-- __root.jsx              sabka baap: <HeadContent/> (titles), 404, devtools (sirf dev)
 |
 +-- _site.jsx               LAYOUT public: header + footer
 |    +-- _site/index.jsx         /            homepage (bento grid lazy)
 |    +-- _site/login.jsx         /login       (+ DevLogins sirf dev me)
 |    +-- _site/signup.jsx        /signup
 |    +-- _site/home.jsx          /home  -> / pe redirect
 |
 +-- _authed.jsx             LAYOUT app: login check + AppShell (sidebar, top bar)
      +-- dashboard.jsx                 /dashboard          guard dashboard
      +-- requests/index.jsx            /requests           guard requests
      +-- requests/new.jsx              /requests/new       guard requests + canRaiseRequest
      +-- requests/$requestId.jsx       /requests/12        KOI guard nahi — API decide karta (404)
      +-- approvals.jsx                 /approvals          admin: manager chunna
      +-- review.jsx                    /review             manager: "To review"
      +-- inventory.jsx                 /inventory          stock queue + stock levels
      +-- assets.jsx                    /assets?tab=...     hardware / software
      +-- labels.jsx                    /labels             QR labels print (own walon ke liye nahi)
      +-- scan.jsx                      /scan               camera / type / USB scanner
      +-- asset/$code.jsx               /asset/NT-...       asset card (guard scan)
      +-- setup.jsx                     /setup              admin: users
      +-- profile.jsx, settings.jsx     sab ke liye
      +-- work-orders/                  /work-orders        the jobs: list, one job, new
      +-- procurements, maintenance     "Not built yet" -> ModulePage
```

`_` se shuru = **pathless layout** (URL me nahi aata, bas wrapper hai).
`routeTree.gen.ts` = Vite plugin ye files padh ke khud banata hai. **Haath se edit mat karna.**

## Ek route ki life (example: /requests)

```
 Link click / hover / URL
     |
     v
 _authed  beforeLoad   -> getSessionSafe() -> session nahi -> /login?redirect=...
     |                    haan -> context.user
     v
 requests beforeLoad   -> guard("requests") -> role allowed? -> context.access ("own"/"full"/"view")
     |                    nahi -> /dashboard
     v
 requests loader       -> queryClient.prefetchQuery(requestsQuery())  (data pehle se maangna)
     |
     v
 head()                -> title "Requests · NimitTech Assets", noindex
     |
     v
 component             -> useQuery(requestsQuery()) -> cache se turant
```

**Hover pe preload:** `defaultPreload: "intent"` — link pe mouse le gaye to us page ka code + data pehle hi aane lagta hai.

---

## React Query (server data ka manager)

```
 queries/session.js   ["session"]                        60s fresh, retry off
 queries/requests.js  ["products"]                       10 min
                      ["requests"]                       30s   (sab / meri)
                      ["requests", "12"]                 30s   detail
                      ["requests", "review"]             30s   manager (sidebar count bhi)
                      ["requests", "stock-queue"]        30s   asset manager
 queries/assets.js    ["assets", "hardware"]             30s
                      ["assets", "software", "mine"]     30s
                      ["assets", "software", "licenses"] 30s
                      ["assets", "people"]               5 min (dropdowns)
                      ["assets", "stock"]                30s
                      ["assets", "one", "NT-..."]        30s   scan card
 setup.jsx            ["users"], ["roles"]
 SocialButtons        ["auth-providers"]                 5 min
```

- **staleTime** = itni der tak data "fresh", dobara fetch nahi
- Mutation ke baad: `invalidateQueries(["requests"])` / `(["assets"])` — prefix match, saari related keys ek saath
- Setup me `setQueryData` — seedha cache me naya row, bina refetch
- Sign out pe `session = null` + baaki saari queries `removeQueries` (agle user ko purana data na dikhe)

```
 Mutation (e.g. Assign) ---> POST /api/requests/items/7/assign
        |  success
        v
 invalidate ["requests"] + ["assets"]
        |
        +--> ["requests"], ["requests","12"], ["requests","review"] ... refetch
        +--> ["assets", ...] refetch
 (backend pe bhi bump(REQUESTS, INVENTORY) -> Redis copy bhi fresh)
```

## API helper

`lib/api.js` → `api("/requests", { method: "POST", body })`
- `/api` prefix lagata hai, cookie bhejta hai (`credentials: "include"`)
- 204 → `null`; error aaye to server ka `message + details` nikal ke `throw new Error(...)`
- server band? → "Can't reach the server. Make sure the backend is running"

---

## Folders ka kaam

```
 features/app/        AppShell (sidebar + top bar + phone drawer + "To review" count), ModulePage
 features/requests/   RequestTable, StatusChip, requests.css
 features/assets/     AssetLabel (QR, lazy qrcode import), assets.css, asset-label.css (print)
 features/auth/       AuthShell, SocialButtons, DevLogins (sirf dev), sso-errors
 features/bento/      homepage ka feature grid (illustrations)
 components/          UserAvatar, AccountMenu, ThemeToggle, SiteChrome
 lib/
   access.js          ROLE_LABELS, MODULES (access table), canSeePrices, canRaiseRequest, isManager, pageTitleFor
   guard.js           route guard
   api.js             fetch wrapper
   auth-client.js     better-auth client (same origin)
   format.js          ₹ format, dates, status colour (statusTone, itemTone)
   seo.js             pageHead() helper
   theme.js           light/dark + browser bar colour
   safe-redirect.js   ?redirect= sirf apni site ke path
   use-sign-out.js    sign out + cache saaf
 kit/                 homepage illustration kit (Stage, Window, motion...)
```

**Dhyan — do jagah same list:** `lib/access.js` (frontend) aur `backend/src/constants/roles.js` me role lists match honi chahiye:

```
 frontend                        backend
 canSeePrices()          <-->    SEES_PRICES
 canRaiseRequest()       <-->    CAN_RAISE_REQUEST
 MODULES.scan.access     <-->    CAN_SCAN
 MODULES.assets.access   <-->    ASSETS_ROLES / SEES_ALL_ASSETS / MANAGES_ASSETS
 MODULES.requests.access <-->    SEES_ALL_REQUESTS + routes ka requireRole
```
Ek jagah badla, doosri bhool gaye = bug (ya security hole agar backend bhool gaye).

## Styling

Plain CSS + CSS variables (tokens) — koi Tailwind nahi.
`index.css` me `--ink`, `--surface`, `--accent`... light aur `[data-theme="dark"]` me alag values.
Component apni CSS khud import karta hai, to wo CSS bhi usi chunk ke saath aati hai.
Print: labels page pe sirf `.print-area` chhapta hai (sidebar/header nahi).

## Icons

Sab `lucide-react` se, `size 16, strokeWidth 1.75` — ek set, ek size.

> **Jargon — Code splitting:** poora app ek JS file me nahi. Har page ka apna chunk.
> Jo page kholo, uska code tab aata hai. `autoCodeSplitting: true` ye karta hai.

> **Jargon — Loader:** route ka function jo page dikhne se pehle data mangwata hai.

Aage → [10 — SEO, PWA, speed](10-seo-pwa-speed.md)
