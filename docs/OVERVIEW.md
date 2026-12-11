# NimitTech Assets — how the whole thing works

9 Dec 2026 · Written for anyone picking this project up, including future you.
Plain English. Diagrams are plain text so they never break.

Other docs: [USER-ROLE-LIFECYCLE.md](USER-ROLE-LIFECYCLE.md) (who can do what, step by step),
[18-complaints.md](18-complaints.md) (the complaints design), [DEPLOY.md](DEPLOY.md).

---

## 1. What the app is for

A company buys laptops, monitors and software. This app keeps track of:

- **who asked for what** (requests),
- **who has what right now** (assets),
- **what is broken and who is fixing it** (complaints),
- **who is allowed to do what** (roles and permissions).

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
                                                      (complaint photos)
```

**Why the proxy:** the browser only ever talks to the frontend's own address. The
frontend passes `/api/*` through to the backend. That keeps the sign-in cookie
first-party, so no cross-site cookie settings are needed.

**On your laptop:** Postgres and Redis run in Docker (`docker compose up -d`),
the backend on port 3000, the frontend on 5173.

---

## 3. The people

Seven roles. A role is a **starting set of permissions**, not a hard wall —
an admin can add or remove permissions for one person (see §7).

| Role | What they normally do |
| --- | --- |
| Admin | Everything. Adds people, routes requests, handles complaints |
| Employee | Asks for things, reports problems, sees their own stuff |
| Manager | Reviews requests sent to them; sees their team's assets and complaints |
| Asset manager | Keeps stock, adds new equipment, hands it out |
| Procurer | Buying side; sees everything and prices |
| Technician | Does the jobs handed to them as work orders. Cannot see complaints |
| Vendor | Nothing yet — the role exists, the work for it doesn't |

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

**The one sentence version:** a **request** asks for a **product**; filling it
hands over an **asset** (hardware) or a **licence seat** (software) to a
**user**; when that breaks, the user raises a **complaint**, off which an admin
raises a **work order** for whoever fixes it; every step writes a
**notification**.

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

## 9. Speed: how reading works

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

## 10. Where it still breaks — read this before changing things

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
  missing is the schedule that raises it for you.
- **Vendor** can sign in and see a dashboard with nothing on it.

### Scale

- Every list endpoint sends the **whole list**; the paging happens in the
  browser. Fine for hundreds, probably fine for a few thousand. Beyond that the
  API needs real paging, and the cached blobs get heavy.
- Notifications have no grouping. A busy day is a long list of similar lines.

### Live site

- **ImageKit keys are not set on Vercel**, so complaint photo and video uploads
  fail there with a 503. Everything else works.
- **The production database password should be changed** — it was pasted into a
  chat during setup.
- Sign out signs out **all** accounts on that device, not just the active one.

---

## 11. Where the code lives

```
backend/src/
  constants/     roles.js, permissions.js   ← the lists everything else reads
  lib/           prisma-client, cache (Redis), auth, permissions, notify, imagekit
  middleware/    auth (who are you), upload (one file at a time)
  modules/       one folder per thing, each with routes + service
                 users · roles · products · requests · assets
                 complaints · work-orders · repair · permissions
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
