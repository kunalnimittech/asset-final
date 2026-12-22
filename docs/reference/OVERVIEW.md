# NimitTech Assets — how the whole thing works

17 Dec 2026 · Written for anyone picking this project up, including future you.
Plain English. Diagrams are plain text so they never break.

Other docs: [USER-ROLE-LIFECYCLE.md](USER-ROLE-LIFECYCLE.md) (who can do what, step by step),
[18-complaints.md](../guide/18-complaints.md) (the complaints design), [DEPLOY.md](DEPLOY.md).

---

## 1. What the app is for

A company buys laptops, monitors and software. This app keeps track of:

- **who asked for what** (requests),
- **who has what right now** (assets),
- **what is broken and who is fixing it** (complaints),
- **who is allowed to do what** (roles and permissions),
- **what a repair cost and whether it has been paid** (bills),
- **what we have ordered, from whom, and whether it has arrived** (purchasing).

---

## 2. The pieces

```
  BROWSER                 VERCEL                    SERVICES
  ───────                 ──────                    ────────

  React app   ──/api/──▶  Frontend project          Postgres
  (Vite)                  (static files +           (Prisma Cloud)
                           a proxy function)              ▲
                                  │                       │
                                  ▼                       │
                          Backend project ────────────────┘
                          (Express, Prisma)  ──────▶  Redis (Upstash)
                                             ──────▶  ImageKit
                                                      (complaint photos,
                                                       invoice copies)
```

**Why the proxy:** the browser only ever talks to the frontend's own address. The
frontend passes `/api/*` through to the backend. That keeps the sign-in cookie
first-party, so no cross-site cookie settings are needed.

**On your laptop:** Postgres and Redis run in Docker (`docker compose up -d`),
the backend on port 3000, the frontend on 5173.

---

## 3. The people

Eight roles. A role is a **starting set of permissions**, not a hard wall —
an admin can add or remove permissions for one person (see §7).

| Role | What they normally do |
| --- | --- |
| Admin | Everything. Adds people, routes requests, handles complaints |
| Employee | Asks for things, reports problems, sees their own stuff |
| Manager | Reviews requests sent to them; sees their team's assets and complaints |
| Asset manager | Keeps stock, adds new equipment, hands it out |
| Procurer | Buying side; sees everything and prices |
| Technician | Does the jobs handed to them as work orders. Cannot see complaints |
| Accountant | Bills what a repair cost, attaches the invoice, pays it once an admin approves |
| Vendor | Sees their own orders, accepts or declines them, fills their own dispatch. Nothing of ours |

---

## 4. How the main things relate

This is the map worth remembering. Arrows mean "points at".

```
                         ┌──────────┐
                         │   USER   │◀───── reportingTo (their manager)
                         └────┬─────┘
          ┌───────────────────┼────────────────────┬──────────────┐
          │                   │                    │              │
      raises              holds                 raises         gets
          │                   │                    │              │
          ▼                   ▼                    ▼              ▼
    ┌───────────┐      ┌───────────┐         ┌───────────┐  ┌──────────────┐
    │  REQUEST  │      │   ASSET   │         │ COMPLAINT │  │ NOTIFICATION │
    └─────┬─────┘      └─────┬─────┘         └─────┬─────┘  └──────────────┘
          │                  │                     │
     has many            belongs to            is about
          │                  │                     │
          ▼                  ▼                     ▼
    ┌───────────┐      ┌───────────┐         ┌─────────────┐
    │   LINE    │─────▶│  PRODUCT  │◀────────│ ASSET or    │
    │(one product│     │ (catalog) │         │ LICENCE SEAT│
    │ + quantity)│     └─────┬─────┘         └─────────────┘
    └───────────┘            │                     │
          │             software│                  │ sent to
          │                  ▼                     ▼
          │            ┌───────────┐         ┌────────────┐
          └───────────▶│  LICENCE  │         │ TECHNICIAN │
            fills with │  + SEATS  │         │ (phone book)│
                       └───────────┘         └────────────┘
```

And when the shelf is empty, that same line reaches across to the buying side:

```
    ┌───────────┐                                 ┌──────────┐
    │   LINE    │                                 │  BUDGET  │
    │ "Awaiting │                                 └────┬─────┘
    │  stock"   │                                      │ paid out of
    └─────┬─────┘                                      ▼
          │  is promised          ┌──────────┐   ┌───────────────┐
          │  quantity N      ┌───▶│ PO LINE  │◀──│ PURCHASE ORDER│
          └──────────────────┘    └────┬─────┘   └───────┬───────┘
                 (po_demand)           │                 │ placed with
                                 counted in              ▼
                                       │           ┌──────────┐
                                       ▼           │  VENDOR  │
                                 ┌──────────┐      └────┬─────┘
                                 │ GRN LINE │           │ fills
                                 └────┬─────┘           ▼
                                      │ creates   ┌──────────┐
                                      ▼           │ DISPATCH │
                                 ┌──────────┐     └──────────┘
                                 │  ASSET   │
                                 │"In stock"│
                                 └──────────┘
```

**The one sentence version:** a **request** asks for a **product**; filling it
hands over an **asset** (hardware) or a **licence seat** (software) to a
**user**; if there is none, a **purchase order** buys it from a **vendor**
against a **budget**, and `po_demand` remembers which line it was bought for;
when that breaks, the user raises a **complaint**, off which an admin raises a
**work order** for whoever fixes it; if an outsider did the fixing, a **bill**
records what they charged; every step writes a **notification**.

---

## 5. Hardware vs software — the split that explains a lot

A product is either hardware or software, and they behave differently:

```
  HARDWARE                            SOFTWARE
  ────────                            ────────
  Product: "Dell Latitude 5440"       Product: "Microsoft 365"
       │                                   │
       ▼                                   ▼
  ASSET, one row per physical item    LICENCE, with a seat count
  - its own serial number             - 25 seats bought
  - its own QR label (NT-…)                │
  - one holder at a time                   ▼
  - full history of who had it        SEAT, one row per person
                                      - taken back = row stays,
                                        marked revoked (history)
```

**"In stock" means different things:** a hardware item in stock is one row with
status `In stock`. Software in stock is simply `seats bought − seats in use`.

---

## 6. A request, end to end

```
  Employee raises it
        │
        ▼
  [Submitted]  "With admin"
        │
        ├── Admin sends it to a manager ──▶ [In review] "With manager"
        │                                          │
        └── (no manager? the admin just            │
             handles it himself)                   │
                                                   ▼
                                     for each line on the request:
                                                   │
                       ┌───────────────────────────┼────────────────────┐
                       ▼                           ▼                    ▼
                 in stock:                   not in stock:          no good:
                 hand it over                ask asset manager      reject
                       │                     with a note            with a reason
                       │                           │                    │
                       │                           ▼                    ▼
                       │                  [Awaiting stock]         [Rejected]
                       │                  "With asset manager"
                       │                           │
                       │                  they add the stock
                       │                  and it goes straight
                       │                  to the person
                       │                           │
                       └─────────────┬─────────────┘
                                     ▼
                              all lines done
                                     ▼
                               [Fulfilled]
```

**Two rules people trip over:**
- Nobody can act on their own request (admins excepted).
- A **manager's own** request has nobody above them, so it goes straight to the
  admin — it can't be routed to another manager.

---

## 7. Who is allowed to do what

Three layers, checked in this order:

```
  1. ROLE          gives a starting set of permissions
                   (backend/src/constants/permissions.js)
                            │
  2. PER PERSON    an admin adds or removes single permissions
                   for one person, optionally until a date
                            │
                            ▼
     effective = role's defaults + given − taken away
                            │
  3. RECORD-LEVEL  even with the permission, you only see what is
                   yours: your requests, your team's complaints…
```

Permissions are attached to the signed-in user on **every API call**, so a
change applies on their next click — no sign out needed.

**Important:** hiding a menu item is not security. Every API route checks the
permission again on the server (`requirePermission`). The menu is only there so
people don't see doors they can't open.

---

## 8. A complaint, end to end

```
  Someone reports a problem (with photos or a short video)
        │
        ▼
     [Open]
        │
   admin raises a WORK ORDER on it, and says who does it:
        │
        ├── someone in-house ─────────────────┐   (signs in, updates it)
        │                                     │
        └── an outside repair contact:        │   (admin updates it for them)
               │                              │
               ├── still in warranty ──▶ the brand's own service
               │                              │
               └── warranty over ──────▶ authorised centre, or local shop
                                              │
                                              ▼
                                      [In progress]
                                              │
                      work order marked Done, with a note of what was done
                                              ▼
                                        [Resolved]      ← happens on its own
                                              │
                     the person who raised it says "yes, fixed"
                                              ▼
                                         [Closed]

  Still not fixed?  →  they reopen it  →  back to [Open]
  Work order cancelled, nothing else running?  →  back to [Open]
```

A complaint can carry several work orders: the first attempt failed, the part
never came, somebody else took over. It only reaches **Resolved** once every
work order on it has finished and at least one is Done. **A technician never
sees the complaint** — the description and the photos travel with the work
order, which is the only thing they can open.

Photos and videos go to **ImageKit**, filed under
`nimittech-assets/complaints/<person>/<item>/`. Only the link is kept in our
database.

---

## 9. Who pays for it

An in-house job costs nothing extra — that person is on salary. The other three
routes send an invoice, and that is where the accountant comes in.

```
  Work order finished, and it went outside
        │
   admin presses "Send to accounts" on the job
        │   (can be pressed as soon as the visit is arranged; the bill
        │    itself can only be written once the job is Done)
        ▼
  [To bill]  ← the accountant's queue
        │
   they key in the repair contact's invoice, line by line
        │   warranty job  → usually just the visit / conveyance charge,
        │                   because the brand covers parts and labour
        ▼
    [Draft] ──send for approval──▶ [Awaiting approval]
        ▲                                   │
        │                        ┌──────────┴──────────┐
        └─── sent back, with ────┤                     │
             a reason            ▼                     ▼
                           [Approved]             [Rejected]
                                 │
                        payment recorded
                                 ▼
                              [Paid]
```

**The rule that makes approval mean anything:** `bills.approve` is held by
admins, and the accountant does not have it — so nobody can sign off their own
bill. An admin can hand that one permission to another person without making
them an accountant.

**Their invoice vs our bill.** Two different documents, and the words matter
here. *Their invoice* is the legal paper the repair shop issued, with their own
number on it (`vendorInvoiceNo`) and a scan attached. *Our bill* is our record
of it — `BILL-00001` — with its own status and its own approval trail.

**GST, three cases, decided by the two states:**

| Their state | What the bill carries |
| --- | --- |
| Same as ours | CGST + SGST, half the rate each |
| Another state | IGST, the whole rate |
| No GSTIN at all | Nothing. Plenty of local shops are unregistered |

Three things worth knowing about how this is stored:

- The **rate lives on the product** (`hsnCode`, `gstRate`), not in code. Rates
  move by notification — monitors and software both moved on 22 Sep 2025 — so a
  change should be an edit, not a release.
- The rate is **copied onto each bill line** as the line is written. A rate
  change next year must not move the total of a bill already paid. The party's
  name, GSTIN, state and address are snapshotted onto the bill for the same
  reason.
- Money is counted in **paise, as whole integers**. Where the tax splits in two,
  CGST takes the floor and SGST the remainder, so the halves always add back to
  the tax exactly.

The invoice copy — a PDF, or a photo of the paper one — goes to ImageKit under
`nimittech-assets/bills/<asset>/`, with the uploader's name kept beside it.
Because every bill carries its `assetId`, an asset's own page can show what that
one machine has cost in repairs, which is how you notice a laptop costing more
to keep than to replace.

---

## 10. Buying it in the first place

Section 6 ends badly on purpose: if a manager forwards a line and the shelf is
empty, the request used to sit at **Awaiting stock** forever, because the buying
happened on WhatsApp. This is the part that was missing.

```
  Request line forwarded: "nothing left on the shelf"
        │
        ▼
  [Buy list]  ← two sources merged into one screen
        │        what people asked for  +  what is under its keep level
        │
   asset manager picks rows, sets quantities, raises one order
        ▼
    [Draft] ──send for approval──▶ [Awaiting approval]
                                          │
                              admin picks a budget
                              ┌───────────┴───────────┐
                              ▼                       ▼
                        [Approved]               [Rejected]
                              │                   (everyone waiting
                   admin sends it out              behind it is told)
                              ▼
                      [With vendor]
                              │
            ┌─────────────────┼─────────────────┐
            ▼                 ▼                 ▼
       [Accepted]      proposes a date      [Rejected]
            │           (we decide)         (with a reason)
      they fill the dispatch: transporter, vehicle no, LR, boxes
            ▼
      [Dispatched]
            │
    asset manager counts it in: good / rejected / serials
            ▼
  [Partly received] ──▶ [Received] ──▶ [Closed]
            │
      accepted units become assets at "In stock", carrying the
      order's rate as their cost, the vendor, and the vendor's warranty
            │
      the requester, their manager and the restock crew are told
            ▼
      hand it over from the request — and §6 finally finishes
```

**The one table that makes the whole thing work** is `po_demand`: a join between
a PO line and a request line, with a quantity. Ten people asking for a laptop
become **one order for ten**, and the app still knows which two were whose. That
is what lets the request close by itself when the goods land.

**Budgets are counted, never deducted.** No column stores what has been spent.
Every figure on the budgets screen is tallied from the orders that point at it:
Approved through Received is *committed*, Closed is *spent*. So cancelling an
order gives the money back on its own, with no reconciliation step to forget.

**Over budget is a stamp, not a wall.** Real purchasing sometimes has to go
through. An admin can approve past the line, but they must write why, and that
reason stays on the order forever. It goes through; it does not hide.

**Vendors who are not on the app.** Plenty of suppliers will never log in. The
same dispatch form is therefore fillable by the asset manager, and the row is
stamped `onBehalf` with who actually typed it. The record never pretends the
vendor filled it.

**A vendor sees their own orders and nothing else.** That is enforced in
`po.service.js`'s `getById`, which takes a vendor branch: another vendor's order
404s, and the budget, the approver, the over-budget reason, the timeline and the
bills are stripped out of their own. Hiding the buttons would not have been
enough.

**Counting goods in is strict on purpose:**

| What | The rule |
| --- | --- |
| Good + rejected | Can never be more than what is still due |
| Anything rejected | Needs a written reason |
| Hardware serials | Exactly as many as were accepted, or none at all |
| A repeated serial | Refused — it is already an asset |
| Software | A licence key and the seats, created together |

New stock lands at **In stock**, never assigned to anybody. Handing it over is
still the request's own job (`requests.assignFromStock`), so there is one way a
thing reaches a person, not two.

**GST is the same engine as the bills.** It was pulled out of
`bill.service.js` into `lib/gst.js` precisely so an order and a bill can never
disagree: same three cases, same paise arithmetic, same rule that no GSTIN means
no GST and it cannot be forced.

**Still to come** (the plan in `procurement.pdf` has them, the code does not):
the accountant's purchase copy, the vendor's tax invoice, and the three-way
match of order against goods against invoice. Until then the chain runs
Approved → sent → With vendor, and the copy step slots in between later — so
nothing can get stuck waiting for it.

---

## 11. Speed: how reading works

Every list is read through Redis first:

```
  Browser asks for a list
        │
        ▼
  Is it in Redis?  ── yes ──▶ send it (about 2–5 ms)
        │
        no
        ▼
  Read Postgres (about 30–60 ms), put it in Redis, send it
```

Cached things carry **tags** (`requests`, `assets`, `complaints`, `users`…).
When anything is written, its tags are "bumped" — every cached list that
depended on them goes stale at once. Nothing has to remember which keys to
delete.

**Measured locally with 150 requests and 80 complaints:** a list is ~60 ms cold,
~5 ms warm. Comfortable at this size.

---

## 12. Where it still breaks — read this before changing things

Honest list. Nothing here is a surprise; it is what to watch out for.

### Naming that confuses people

- **"Assign" means three things:** assign a request to a manager, assign an
  asset to a person, assign a work order to a fixer.
- The directory of repair shops is called **Repair contacts** in the code; the
  table behind it is still named `technician`, and the *role* called Technician
  is a different thing entirely (somebody who signs in and does work orders).

### Things that quietly do nothing

- **An employee with no manager:** their complaints are visible only to the
  admin, because a manager sees complaints through "reports to me". Nobody is
  told; it just looks like no manager cares.
- **Notifications are written when the thing happens.** Give someone a
  permission today and they will not receive notifications for things that
  happened yesterday. There is no catch-up.
- **Reactivating an old leaver.** Returning assets on deactivation only started
  recently. Anyone deactivated before that has no record of what came off them,
  so switching them back on returns nothing.

### Half-built

- **Preventive maintenance and Procurements** are in the menu but the pages are
  empty. Maintenance is partly covered already: a work order with
  `kind: "maintenance"` is servicing that is due, raised by hand; what is
  missing is the schedule that raises it for you. Procurements is untouched —
  bills cover money going out for *repairs*, not for buying.
- **`WorkOrder.cost`** is still a free-typed number on the job, and it now
  overlaps the bill's own total. Nothing reconciles the two.
- **Vendor** can sign in and see a dashboard with nothing on it.

### Scale

- Every list endpoint sends the **whole list**; the paging happens in the
  browser. Fine for hundreds, probably fine for a few thousand. Beyond that the
  API needs real paging, and the cached blobs get heavy.
- Notifications have no grouping. A busy day is a long list of similar lines.

### Live site

- **ImageKit keys are not set on Vercel**, so complaint photos and videos — and
  now invoice copies on bills — fail there with a 503. Everything else works.
  This matters more for bills than for photos: a repair invoice has GSTINs on
  it, and ImageKit serves from public URLs, so whether those links should be
  signed is worth settling before real invoices go up.
- **`COMPANY_GSTIN` and `COMPANY_STATE` are not set anywhere real.** Until they
  are, every bill falls back to CGST + SGST, which is right only for suppliers
  in our own state.
- **The production database password should be changed** — it was pasted into a
  chat during setup.
- Sign out signs out **all** accounts on that device, not just the active one.

---

## 13. Where the code lives

```
backend/src/
  constants/     roles.js, permissions.js   ← the lists everything else reads
  lib/           prisma-client, cache (Redis), auth, permissions, notify, imagekit
  middleware/    auth (who are you), upload (one file at a time)
  modules/       one folder per thing, each with routes + service
                 users · roles · products · requests · assets
                 complaints · work-orders · repair · bills · permissions
                 vendors · budgets · procurement (po, delivery, grn)
                 notifications · counts · docs
  routes/index.js  mounts every module under /api

frontend/src/
  lib/access.js    the menu and what each person may open
  queries/         one file per thing: how the browser asks for it
  features/        the bigger pieces of UI, by area
  routes/_authed/  the signed-in pages (file name = URL)
  components/      shared bits: pager, skeletons, the bell, the account menu
```

**Rule of thumb:** routes check permissions, services hold the rules, and the
service is also where the cache is bumped. If a list looks stale, the bump is
missing.
