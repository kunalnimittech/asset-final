# 05 — Database (Postgres + Prisma)

Asli data **Postgres** me hai (abhi Prisma Postgres, `db.prisma.io`). JS se usse baat karte hain **Prisma** ke through.

---

## Tables aur unke rishte (ER stick diagram)

```
                         +-----------+
                         |   role    |
                         |-----------|
                         | key  (PK*)|  admin, employee, ...
                         | name      |
                         +-----------+
                               ^
                               | user.role --> role.key
                               |
 +-----------+          +-------------------+          +-----------+
 |  session  |--------->|       user        |<---------|  account  |
 |-----------|  userId  |-------------------|  userId  |-----------|
 | token     |          | id                |          | providerId|  credential / google / zoho
 | expiresAt |          | name, email       |          | password  |  (hash)
 +-----------+          | role              |          +-----------+
                        | status            |  Active / Inactive
                        | reportingToId ----+--+
                        +-------------------+  |  (khud ki hi table: manager)
                           ^      ^     ^      |
                           |      |     +------+
              requestedBy  |      | reportingTo (approver)
                           |      |
                   +------------------------+
                   |     asset_request      |
                   |------------------------|
                   | id, requestNo REQ-00001|
                   | status   Requested     |
                   | stage    Waiting for.. |
                   | expectedDate, remarks  |
                   +------------------------+
                      |                  |
                      | 1 -- many        | 1 -- many
                      v                  v
            +----------------+   +--------------------+
            | request_item   |   | request_timeline   |
            |----------------|   |--------------------|
            | quantity       |   | event "Request..." |
            | price (us din) |   | eventBy --> user   |
            | productId --+  |   | eventTime          |
            +-------------|--+   +--------------------+
                          v
 +-----------+     +-------------+     +----------------+
 | category  |<----| subcategory |<----|    product     |
 |-----------|     |-------------|     |----------------|
 | Electronics|    | Laptops     |     | brand, name    |
 +-----------+     | Monitors .. |     | unitPrice (INR)|
                   +-------------+     | status Active  |
                                       +----------------+

 verification (email/OAuth ke temporary tokens — better-auth ka)
```

### Rishte simple bhasha me
- Ek **user** ki bahut saari **sessions** (har device ek), bahut saare **accounts** (password, Google...)
- Ek user ka ek **manager** (`reportingTo`) — wahi uski requests approve karega
- Ek **request** me bahut saare **items** (har product ek line) aur bahut saari **timeline** entries
- **Product** → subcategory → category (abhi sirf Electronics)

### Delete karne pe kya hota hai (onDelete)
| Kya delete | Effect |
|---|---|
| user | sessions/accounts bhi delete (Cascade). Par agar uski requests hain → app mana kar deta hai ("Deactivate instead") |
| request | uske items + timeline bhi delete (Cascade) |
| product | agar kisi request me hai to **Restrict** — delete nahi hoga |
| manager user | jinke wo manager the, unka `reportingToId = null` (SetNull) |

---

## Paisa (Decimal) ka dhyan

`unitPrice` aur `price` = `Decimal(12,2)` — float nahi, kyunki `0.1 + 0.2 = 0.30000000000000004` wala drama paise me nahi chahiye.
API me Decimal **string** ban ke jaata hai (`"72000"`), frontend `Number()` karke `₹72,000` dikhata hai.

**`request_item.price` = request ke din ka price.** Kal product mehenga hua to purani request ka total nahi badlega. (Isko *price snapshot* kehte hain.)

---

## Migrations (DB ka version control)

```
 backend/prisma/migrations/
   20261127063656_add_better_auth/      user, session, account, verification
   20261127064528_add_user_role/        user.role column
   20261127100000_add_roles/            role table + 6 roles seed
   20261130090000_requests_catalog/     status, manager, catalog, requests + 12 products
```

- Har folder me ek `migration.sql` — DB ko ek step aage le jaata hai
- `npm run db:deploy` → jo nahi chali, wo chala deta hai (production ke liye yahi)
- `npm run db:migrate` → dev me naya migration banana (schema badalne ke baad)
- DB me `_prisma_migrations` table yaad rakhti hai kaunsi chal chuki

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

- `npm run db:generate` = dono step ek saath
- **Khatra:** koi akela `npx prisma generate` chala de (ya VS Code ka Prisma extension) → .js files ud jaati hain → server crash: `Cannot find module .../internal/class.js`
- **Ilaaj (bana hua):** `npm run dev` ab `scripts/dev.mjs` chalata hai jo `generated/prisma` pe nazar rakhta hai aur .ts badalte hi aadhe second me compile kar deta hai.

> **Jargon — Transaction:** kai DB kaam "sab ya kuch nahi". Request banate waqt
> request + items + timeline + requestNo — beech me fail hua to kuch bhi save nahi hoga.

> **Jargon — Index:** kitaab ke peeche wali index jaisa. `requestedById` pe index hai,
> to "Ravi ki requests" dhoondhna fast hai, poori table nahi padhni padti.

Aage → [06 — Employee request flow](06-employee-request-flow.md)
