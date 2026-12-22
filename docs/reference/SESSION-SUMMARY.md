# NimitTech Assets — Session Summary

7 Dec 2026 · (30 Nov – 7 Dec 2026 ka kaam)

## Ek nazar mein

Is session mein 2 database problems fix hui, aur saari lists pe pagination + grey skeleton loading lag gaya. Sab kuch `main` pe commit ho chuka hai. **Aaj pehla kaam: production DB pe migrations chali ya nahi, check karo.**

| Kya | Status |
| --- | --- |
| Local migration order bug (P3006) | Fixed, local DB sync hai |
| Production DB mein 5 migrations missing | Mila — `migrate deploy` chalana baaki ho sakta hai, check karo |
| Prisma pool serverless ke liye tune | Code mein hai (commit `134f48d`) |
| Pagination (11 lists) | Done, build pass |
| Grey skeleton loading (YouTube jaisa) | Done, blueprint hata diya |
| Approvals "Send" cell UI | Fixed |
| Git commit | Done (3 commits, `main` pe) |

## Poora system ek diagram mein

```
 Every list read: browser --> API --> Redis, miss hua toh Postgres

 +-----------------+     +-----------------+     +------------------+     +-------------------+
 | Browser         |     | Vercel frontend |     | Express API      |     | Redis cache       |
 | React pages     |---->| static app      |---->| Vercel functions |---->| prod: Upstash     |
 | React Query     |     | /api proxy      |     | Prisma, pool 3   |     | local: Docker 6379|
 +-----------------+     +-----------------+     +------------------+     +-------------------+
          :                                               |
          :                                               | on a miss
          :                                               |               +-------------------+
          :                                               +-------------->| Postgres          |
          :                                                               | prod: db.prisma.io|
          :                                                               | local: Docker 5434|
          :                                                               +-------------------+
          :                                                                         :
 +--------------------------------------+               +--------------------------------------+
 | NEW this session (browser mein)      |               | GAP: prod DB code se peeche          |
 | - poori list, 20 rows/page (Pager)   |               | - Vercel build sirf prisma generate  |
 | - list load hote waqt grey skeleton  |               | - migrate deploy haath se chalao     |
 +--------------------------------------+               +--------------------------------------+
```

List data Redis se aata hai; Redis mein na ho toh Postgres se. Is session ke naye kaam (pagination, skeleton) sirf browser mein hain. Neeche right wala box woh gap hai jiski wajah se prod toota.

## Fix 1: Migration order bug (P3006)

`npx prisma migrate dev` fail ho raha tha: *index "asset_productId_status_idx" does not exist*. Wajah: ek migration index ko **drop** kar rahi thi, jo naam ke hisaab se uske **create** hone se pehle chal rahi thi.

```
Prisma migrations ko NAAM ke order mein chalata hai (date-wise sort):

  20261130124219_y ........ DROP index   <- pehle chala (naam chhota)
  20261202090000_request .. CREATE index <- baad mein

  Shadow DB (khaali):  DROP --> X  index hai hi nahi --> ERROR P3006
  Tumhara local DB:    CREATE pehle hua tha (asli time mein) --> chal gaya
```

**Kya kiya:**

1. Folder rename: `20261130124219_y` → `20261206090000_drop_asset_product_status_idx` (ab sabse aakhir mein chalta hai). SQL same, checksum same.
2. Local `assets_dev` ki `_prisma_migrations` table mein us row ka naam update kiya.
3. Result: `migrate dev` → *Already in sync*.

**Yaad rakho:** haath se banayi migration ka timestamp hamesha sabse latest folder se aage rakho.

## Fix 2: Production DB errors

Vercel pe do errors aaye. Dono ka asli kaaran: **production DB code se peeche tha**, kyunki Vercel build sirf `prisma generate` chalata hai, `migrate deploy` nahi.

```
  Tumhara PC                         Vercel (prod)
  ----------                         -------------
  naya code  --- git push --->       naya code (requestItemId maangta hai)
  migrate dev                              |
     |                                     v
     v                               Prisma Postgres (db.prisma.io)
  local DB: 10/10 migrations         sirf 5/10 migrations  --> column nahi mila
                                     (P2022: asset.requestItemId does not exist)
```

| Error | Matlab | Kya kiya |
| --- | --- | --- |
| `Failed to connect to upstream database` | Prisma ka proxy asli DB tak nahi pahunch paya (connection limit ya outage) | `prisma-client.js` mein pool chhota kiya: `max: 3`, idle 10s, connect timeout 10s |
| `P2022 asset.requestItemId does not exist` | Prod pe migrations nahi chali | `migrate status` se confirm kiya — 5 missing |

**Prod pe missing migrations (1 Dec ko check kiya tha):**

1. `20261202090000_request_workflow` — isi mein `requestItemId` hai
2. `20261203090000_asset_barcode_history`
3. `20261204090000_manager_role`
4. `20261205090000_asset_history_recipient`
5. `20261206090000_drop_asset_product_status_idx`

Prod pe purani `_y` migration kabhi nahi chali thi, isliye wahan rename wala SQL fix ki zaroorat nahi.

**Git Bash mein prod check karne ki command** (URL `.env.backup-before-local` se khud uthati hai):

```bash
cd /c/asset-final/backend
DATABASE_URL="$(grep '^DATABASE_URL=' .env.backup-before-local | cut -d= -f2- | tr -d '"')" npx prisma migrate status
```

Pehli line mein `db.prisma.io` dikhna chahiye. `localhost:5434` dikhe toh woh local DB hai. Prod pe kabhi `migrate dev` mat chalana.

## Feature: Pagination

Har badi list ab 20 rows per page dikhati hai (product picker 12). Pagination **browser mein** hoti hai, isliye Redis cache aur React Query cache bilkul waise hi kaam karte hain.

```
  Postgres --> Redis cache --> API: poori list --> React Query cache
                                                        |
                         +------------------------------+
                         |                              |
                   tab counts, stats,              usePage(rows)
                   search  (POORI list)            slice 1 page (20)
                                                        |
                                                   Table + <Pager>
                                                   "21-40 of 132"  < 1 .. 4 5 6 .. 12 >

  Page badla  --> sirf slice badla, koi naya API call NAHI
  Tab/search badla --> wapas page 1
```

**Kahan laga:** Setup → Users, Requests, Approvals, To review, Assets (Hardware, Software, Licences, Given out, My team), Inventory (queue + stock levels), New request product picker. Labels page chhod diya (print ke liye saare chahiye).

**Kami:** list bahut badi (hazaaron rows) ho jaaye toh API ko server-side paging chahiye hogi. Abhi zaroorat nahi.

## Feature: Grey skeleton loading + Approvals fix

Purana "Loading…" text hata ke **grey skeleton** lagaya (YouTube jaisa). Pehle blue "blueprint" version bana tha, pasand nahi aaya, woh poora hata diya.

```
  Data aa raha hai:                     Data aa gaya:
  +---------------------------------+   +---------------------------------+
  | Name        Role     Status     |   | Name        Role     Status     |  <- asli headers
  |---------------------------------|   |---------------------------------|     shuru se
  | (o) ======  [=====]  (===)      |   | (A) Asha    Admin    Active     |
  |     ====                        |   |     asha@...                    |
  | (o) ====    [=====]  (===)      |   | (R) Ravi    Manager  Active     |  <- rows upar se
  +---------------------------------+   +---------------------------------+     neeche fade in
     grey blocks + halki shine
```

- Grey blocks wahi jagah pe jahan text aayega, isliye data aane pe kuch jump nahi karta.
- Light aur dark dono theme. Reduced motion on ho toh koi animation nahi.
- Stageshow skill ke "loading" rule follow kiye: chrome asli, sirf data skeleton.

**Approvals → Send cell:** "Manager…" dropdown aur "Send" button upar-neeche aa rahe the (column `width: 1%` hai, flex wrap ho gaya). Ab grid hai — dono ek line mein.

## Files aur commits

| Commit | Kya hai |
| --- | --- |
| `afcd2ce` | Blueprint hata ke Skeleton components |
| `a39c593` | Pagination saari lists pe |
| `134f48d` | Prisma pool serverless ke liye |

| File | Kaam |
| --- | --- |
| `backend/prisma/migrations/20261206090000_drop_asset_product_status_idx/` | Renamed migration (pehle `20261130124219_y`) |
| `backend/src/lib/prisma-client.js` | Pool: `max 3`, idle 10s, timeout 10s |
| `frontend/src/lib/use-page.js` | `usePage()` hook — list ko pages mein kaatta hai |
| `frontend/src/components/Pager.jsx` | Neeche wala pager footer |
| `frontend/src/components/Skeleton.jsx` | `SkeletonTable`, `SkeletonList` |
| `frontend/src/components/paging.css` | Skeleton + pager styles |
| `frontend/src/features/requests/RequestTable.jsx` | `RequestTableSkeleton` add |
| `frontend/src/features/requests/requests.css` | Approvals Send cell grid |
| Pages: setup, requests, approvals, review, assets, HandoutTabs, inventory, new request, dashboard | Pager + skeleton lagaya |

## Aaj ka checklist

Isi order mein karo — pehle prod theek, phir naya kaam.

- [ ] **Prod status check karo** (Git Bash, `backend/` folder mein) — upar wali `migrate status` command. "Database schema is up to date!" aaye toh agla step skip.
- [ ] **Backup lo** Prisma Console se (agar prod mein asli data hai). `request_workflow` migration purane "Requested" requests ko "Submitted" mein badalti hai.
- [ ] **Migrations prod pe chalao:**

  ```bash
  DATABASE_URL="$(grep '^DATABASE_URL=' .env.backup-before-local | cut -d= -f2- | tr -d '"')" npx prisma migrate deploy
  ```

- [ ] **Live site check karo:** Requests page khulna chahiye, `requestItemId` error band.
- [ ] **Prod DB ka password rotate karo** — chat mein `sk_...` key paste hui thi. Prisma Console → naya key → Vercel env + `.env.backup-before-local` update.
- [ ] **Build mein migrate add karo** taaki ye dobara na ho: `backend/package.json` → `"build": "prisma migrate deploy && npm run db:generate"`.
- [ ] **UI dekho:** `npm run dev`, DevTools → Network → Slow 3G, list pages pe skeleton + pager check karo (light + dark).
- [ ] Aage: agar koi list hazaaron rows tak jaaye → server-side pagination.
