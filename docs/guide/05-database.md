# 05 — Database (Postgres + Prisma)

Asli data **Postgres** me hai (production: Prisma Postgres `db.prisma.io`, local: Docker `localhost:5434`).
JS se usse baat karte hain **Prisma** ke through. Naksha: `backend/prisma/schema.prisma`.

---

## Tables ek nazar me (4 group)

```
 LOGIN (better-auth)      PEOPLE + ROLES         CATALOG                 WORK
 -------------------      --------------         -------                 ----
 session                  user                   category (kind)         asset_request
 account                  role                   subcategory             request_item
 verification                                    product                 request_timeline

                                                 STOCK
                                                 -----
                                                 asset           (hardware, 1 piece)
                                                 asset_history   (har asset ki kahani)
                                                 license         (software)
                                                 license_seat    (kis bande ke paas seat)
```

## Rishte (ER stick diagram)

```
                               +-----------+
                               |   role    |  admin, employee, manager, procurer,
                               | key (uniq)|  technician, asset_manager, vendor
                               +-----------+
                                     ^ user.role --> role.key
                                     |
 +-----------+   userId   +---------------------+   userId   +-----------+
 |  session  |----------->|        user         |<-----------|  account  |
 | token     |            | id, name, email     |            | providerId|  credential/google/
 | expiresAt |            | role, status        |            | password  |  microsoft/zoho
 +-----------+            | reportingToId ---+  |            +-----------+
                          +------------------|--+
                             ^   ^   ^   ^   +--> user (manager, khud ki table)
                             |   |   |   |
          requestedBy -------+   |   |   +------- assignedTo (asset), userId (license_seat)
          reportingTo (mgr) -----+   |
          eventBy / forwardedBy -----+
                             |
                 +-------------------------+
                 |      asset_request      |
                 | requestNo   REQ-00001   |
                 | status   Submitted ...  |
                 | stage    With admin ... |
                 | rejectReason, routedAt, |
                 | closedAt, expectedDate  |
                 +-------------------------+
                   | 1--many          | 1--many
                   v                  v
         +-------------------+   +------------------+
         |   request_item    |   | request_timeline |
         | quantity          |   | event, eventBy   |
         | price (us din ka) |   | eventTime        |
         | itemStatus        |   +------------------+
         | forwardNote/At/By |
         | productId --+     |
         +-------------|-----+
            ^      ^   |
            |      |   v
            |      |  +-----------+    +-------------+    +----------------+
            |      |  | category  |<---| subcategory |<---|    product     |
            |      |  | name, kind|    | Laptops ... |    | brand, name    |
            |      |  | HARDWARE/ |    +-------------+    | unitPrice (INR)|
            |      |  | SOFTWARE  |                       | status Active  |
            |      |  +-----------+                       +----------------+
            |      |                                        |           |
            |      |                       (HARDWARE)       v           v   (SOFTWARE)
            |      |                  +-------------------------+   +----------------------+
            |      +- requestItemId --|          asset          |   |       license        |
            |                         | assetNo AST-00001       |   | type SUBSCRIPTION /  |
            |                         | serialNumber (uniq)     |   |      PERPETUAL       |
            |                         | barcode NT-... (uniq)   |   | totalSeats, key      |
            |                         | status In stock/Assigned|   | expiresOn, costPerSeat|
            |                         |   /In repair/Retired    |   +----------------------+
            |                         | assignedToId, warranty  |              | 1--many
            |                         +-------------------------+              v
            |                                   | 1--many          +----------------------+
            |                                   v                  |     license_seat     |
            |                         +-------------------------+  | userId, assignedBy   |
            |                         |      asset_history      |  | revokedOn (null=use) |
            |                         | event, eventBy,         |  | requestItemId -------+--> request_item
            |                         | requestId, eventTime    |  +----------------------+
            |                         +-------------------------+
            +------------------------------- (asset.requestItemId: kis line ke liye diya)

 verification  = email/OAuth ke temporary tokens (better-auth ka)
```

### Rishte simple bhasha me
- Ek **user** ki bahut saari **sessions** (har device ek), bahut saare **accounts** (password, Google...)
- Ek user ka ek **manager** (`reportingTo`) — **sirf Manager role** wala ho sakta hai
- Ek **request** me bahut saare **items** (har product ek line) aur bahut saari **timeline** entries
- `asset_request.reportingToId` = **jis manager ko admin ne bheja** (null jab tak admin ne route nahi kiya)
- **Product** → subcategory → category. Category ka `kind` batata hai hardware hai ya software
- Hardware ka har piece ek **asset**; uski har ghatna **asset_history** me
- Software ka ek **license**, jiske **seats** log lete hain. Ek bande ki ek licence pe ek hi active seat (partial unique index)
- Asset/seat jo request se diya gaya, uska `requestItemId` us line ki taraf ishara karta hai

### Status values (string columns)

| Column | Values |
|---|---|
| `user.status` | Active, Inactive |
| `asset_request.status` | Submitted, In review, Awaiting stock, Fulfilled, Rejected |
| `asset_request.stage` | With admin, With manager, With asset manager, Closed |
| `request_item.itemStatus` | Pending, Awaiting stock, Assigned |
| `asset.status` | In stock, Assigned, In repair, Retired |
| `license.status` | Active, Expired, Cancelled |
| enums | `ProductKind` (HARDWARE/SOFTWARE), `LicenseType` (SUBSCRIPTION/PERPETUAL) |

### Delete karne pe kya hota hai (onDelete)
| Kya delete | Effect |
|---|---|
| user | sessions/accounts/seats bhi delete (Cascade). Par agar uski requests hain → app mana kar deta hai ("Deactivate instead") |
| request | uske items + timeline bhi delete (Cascade); assets/history me link null (SetNull) |
| product | agar kisi request/asset/licence me hai to **Restrict** — delete nahi hoga |
| manager user | jinke wo manager the, unka `reportingToId = null` (SetNull) |
| asset | uski history bhi delete (Cascade) |
| license | uske seats bhi delete (Cascade) |

---

## Paisa (Decimal) ka dhyan

`unitPrice`, `price`, `purchaseCost`, `costPerSeat` = `Decimal(12,2)` — float nahi, kyunki `0.1 + 0.2 = 0.30000000000000004` wala drama paise me nahi chahiye.
API me Decimal **string** ban ke jaata hai (`"72000"`), frontend `Number()` karke `₹72,000` dikhata hai.
Price sirf admin / procurer / asset manager ko jaata hai — baakiyon ke liye **API khud hata deta hai**.

**`request_item.price` = request ke din ka price.** Kal product mehenga hua to purani request ka total nahi badlega. (*price snapshot*)

---

## Migrations (DB ka version control)

```
 backend/prisma/migrations/            (naam ke order me chalti hain!)
   20261127063656_add_better_auth        user, session, account, verification
   20261127064528_add_user_role          user.role column
   20261127100000_add_roles              role table + 6 roles seed
   20261130090000_requests_catalog       status, manager, catalog, requests + 12 electronics
   20261130124219_y                      DROP INDEX asset_productId_status_idx   !! GALAT ORDER
   20261201090000_hardware_software      enums, asset, license, license_seat, Software catalog (11)
   20261202090000_request_workflow       naya workflow columns, index (productId, status)
   20261203090000_asset_barcode_history  barcode + asset_history (purane assets ki history bhari)
   20261204090000_manager_role           Manager role + jo employees manager the unhe promote
```

**`_y` wali dikkat:** ye index **drop** karti hai jo baad wali `20261202...` me **banta** hai (asset table bhi `20261201...` me banti hai). Purane DB pe chal gayi (wahan index tha). Par **fresh DB** (`docker compose down -v`, ya naya production DB) pe `db:deploy` yahin **fail** hogi. Ilaaj: naye timestamp ke saath (sabse last) aur `DROP INDEX IF EXISTS`. → file 12, 16.

- Har folder me ek `migration.sql` — DB ko ek step aage le jaata hai
- `npm run db:deploy` → jo nahi chali, wo chala deta hai (production ke liye yahi)
- `npm run db:migrate` → dev me naya migration banana (schema badalne ke baad)
- DB me `_prisma_migrations` table yaad rakhti hai kaunsi chal chuki
- Kuch cheezein Prisma schema me likh hi nahi sakte — jaise **partial unique index** (`license_seat ... WHERE "revokedOn" IS NULL`) — wo haath se migration SQL me hai

---

## Wo ".js compile" wala jugaad (important!)

Prisma 7 client sirf **TypeScript (.ts)** files banata hai. Node (aur Vercel) ko **.js** chahiye.

```
 prisma generate
      |
      v
 generated/prisma/*.ts          <-- Prisma ne banaya
      |
      | scripts/compile-prisma-client.mjs  (esbuild)
      v
 generated/prisma/*.js          <-- app yahi import karta hai
```

- `npm run db:generate` = dono step ek saath (Vercel pe `postinstall` + `build` yahi chalate hain)
- **Khatra:** koi akela `npx prisma generate` chala de (ya VS Code ka Prisma extension) → .js files ud jaati hain → server crash: `Cannot find module .../internal/class.js`
- **Ilaaj (bana hua):** `npm run dev` = `scripts/dev.mjs`, jo `generated/prisma` pe nazar rakhta hai aur .ts badalte hi 0.4s me compile kar deta hai

> **Jargon — Transaction:** kai DB kaam "sab ya kuch nahi". Request banate waqt
> request + items + timeline + requestNo — beech me fail hua to kuch bhi save nahi hoga.

> **Jargon — Row lock (`FOR UPDATE`):** transaction ke dauraan ek row ko "pakad" lena, taaki
> doosra wahi laptop / last seat ek saath na de sake. Doosra wait karta hai.

> **Jargon — Index:** kitaab ke peeche wali index jaisa. `requestedById` pe index hai,
> to "Ravi ki requests" dhoondhna fast hai, poori table nahi padhni padti.

Aage → [06 — Request workflow](06-employee-request-flow.md)
