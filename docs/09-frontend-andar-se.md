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
   |-- Router banao        (routeTree.gen.ts se)
   |-- render <QueryClientProvider><RouterProvider/></...>
   |-- production me: service worker register (PWA)
```

---

## Routes = files (file-based routing)

```
 src/routes/
 |
 +-- __root.jsx              sabka baap: <HeadContent/> (titles), devtools (sirf dev)
 |
 +-- _site.jsx               LAYOUT public: header + footer
 |    +-- _site/index.jsx         /           homepage
 |    +-- _site/login.jsx         /login
 |    +-- _site/signup.jsx        /signup
 |    +-- _site/home.jsx          /home  -> / pe redirect
 |
 +-- _authed.jsx             LAYOUT app: login check + AppShell (sidebar, top bar)
      +-- _authed/dashboard.jsx        /dashboard
      +-- _authed/requests/index.jsx   /requests
      +-- _authed/requests/new.jsx     /requests/new
      +-- _authed/requests/$requestId.jsx  /requests/1   ($ = URL param)
      +-- _authed/setup.jsx            /setup
      +-- _authed/profile.jsx, settings.jsx
      +-- _authed/assets.jsx, inventory.jsx ...  -> "Not built yet" ModulePage
```

`_` se shuru = **pathless layout** (URL me nahi aata, bas wrapper hai).
`routeTree.gen.ts` = Vite plugin ye files padh ke khud banata hai. **Haath se edit mat karna.**

## Ek route ki life (example: /requests)

```
 Link click / URL
     |
     v
 _authed  beforeLoad   -> session hai? nahi -> /login
     |                    haan -> context.user
     v
 requests  beforeLoad  -> guard("requests") -> role allowed? context.access
     |
     v
 requests  loader      -> queryClient.prefetchQuery(requestsQuery())  (data pehle se maangna)
     |
     v
 head()                -> title "Requests · NimitTech Assets", noindex
     |
     v
 component             -> useQuery(requestsQuery()) -> cache se turant
```

**Hover pe preload:** `defaultPreload: "intent"` — link pe mouse le gaye to us page ka code + data pehle hi aane lagta hai. Click karte hi page ready.

---

## React Query (server data ka manager)

```
 queries/session.js   ["session"]          60s fresh
 queries/requests.js  ["products"]         10 min fresh
                      ["requests"]         30s fresh
                      ["requests", "7"]    30s fresh
 setup.jsx            ["users"], ["roles"]
```

- **staleTime** = itni der tak data "fresh" maana jaayega, dobara fetch nahi
- Mutation (POST/PATCH) ke baad: `invalidateQueries` (dobara laao) ya `setQueryData` (seedha cache me daal do)
- Do pages same key use karein (dashboard + requests) → ek fetch, dono khush

## API helper

`lib/api.js` → `api("/requests", { method: "POST", body })`
- `/api` prefix lagata hai, cookie bhejta hai (`credentials: "include"`)
- error aaye to server ka message nikal ke `throw new Error(...)`
- server band? → "Can't reach the server. Make sure the backend is running"

---

## Folders ka kaam

```
 features/app/        AppShell (sidebar + top bar + drawer), ModulePage
 features/requests/   StatusChip + requests.css
 features/auth/       AuthShell (login/signup ka frame), SocialButtons
 features/bento/      homepage ka feature grid (illustrations)
 components/          UserAvatar, AccountMenu, ThemeToggle, SiteChrome
 lib/
   access.js          roles, modules, pageTitleFor, canRaiseRequest
   guard.js           route guard
   api.js             fetch wrapper
   format.js          ₹ format, dates, status colour
   seo.js             pageHead() helper
   theme.js           light/dark + browser bar colour
 kit/                 homepage illustration kit (Stage, Window, motion...)
```

## Styling

Plain CSS + CSS variables (tokens) — koi Tailwind nahi.
`index.css` me `--ink`, `--surface`, `--accent`... light aur `[data-theme="dark"]` me alag values.
Component apni CSS khud import karta hai (`import "./app-shell.css"`), to wo CSS bhi usi chunk ke saath aati hai.

**Example:** dark mode toggle → `<html data-theme="dark">` → saare `var(--surface)` ek saath badal jaate hain. JS ko har element chhoona nahi padta.

## Icons

Sab `lucide-react` se, `size 16, strokeWidth 1.75` — ek set, ek size (stageshow skill ka rule).

> **Jargon — Code splitting:** poora app ek JS file me nahi. Har page ka apna chunk
> (`setup-xxxx.js`). Jo page kholo, uska code tab aata hai. `autoCodeSplitting: true` ye karta hai.

> **Jargon — Loader:** route ka function jo page dikhne se pehle data mangwata hai.
> Isse "pehle khali page, fir spinner, fir data" wala jhatka kam hota hai.

Aage → [10 — SEO, PWA, speed](10-seo-pwa-speed.md)
