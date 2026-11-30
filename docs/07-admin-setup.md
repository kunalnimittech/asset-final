# 07 — Admin Setup (users ka raja)

Page: `/setup` (sirf admin). Code: `frontend/src/routes/_authed/setup.jsx` + `backend/src/modules/users/`.

```
 +--------------------------------------------------------------------+
 | Setup                                              [ + Add user ]  |
 |--------------------------------------------------------------------|
 | Admin 1 | Employee 4 | Procurer 0 | Technician 0 | Asset mgr | ... |   <- active log role-wise
 |--------------------------------------------------------------------|
 | Name            Role        Reports to    Status    Joined         |
 | (o) Asha  You   [Admin v]   [No manager]  Active    27 Nov         |
 | (o) Esha        [Employee]  [Manoj v]     Active    30 Nov [Deact.]|
 | (o) Ravi        [Employee]  [No manager]  Inactive  30 Nov [Activ.]|
 +--------------------------------------------------------------------+
```

---

## 1. User banana

```
 [Add user] form: naam, email, role, reports to, pehla password
      |
 POST /api/users   (requireRole admin)
      |
 user.service.create
   - validate: naam, email format, password >= 8, role valid
   - email lowercase + pehle se to nahi? (409 "Email already in use")
   - manager exist karta hai aur Active hai?
   - password ko better-auth ke hasher se hash
   - user + account(providerId "credential") ek saath banao
   - Redis: users list cache mitao
      |
 201 -> table me naya row turant (setQueryData, bina refetch)
```
Wo user usi email + password se login karega, fir Settings me password badal sakta hai. Google se same email pe login kare to **account linking** se usi user me jud jaayega.

## 2. Role / manager badalna

Dropdown change → `PATCH /api/users/:id { role }` ya `{ reportingToId }`.
- Apna role? → 400 "You can't change your own role"
- Khud ko apna manager? → 400 "A person can't report to themselves"
- Inactive banda manager? → 400 "The chosen manager is deactivated"

Naya role kab lagega? **Us user ke agle page load pe** — kyunki uska browser session 60s cache karta hai, aur backend har request pe DB se fresh role padhta hai.

## 3. Deactivate / Activate

```
 [Deactivate] --> confirm() popup --> PATCH { status: "Inactive" }
       |
 transaction: status = Inactive + us user ki saari sessions delete
       |
 Wo user: turant logout, dobara login blocked (dekho file 03)
       |
 [Activate] --> PATCH { status: "Active" } --> login fir se chalu
```

## 4. Delete (sirf UI me nahi, API me hai)

- Khud ko? Nahi.
- Jiski requests hain? **409 "Deactivate them instead of deleting"** — kyunki request ka record (kisne maanga) bachana zaroori hai. Audit ke liye ye bahut kaam ka hai.

---

## Pehla admin kaise bane?

Sab signup **employee** bante hain. Pehla admin terminal se:

```
 cd backend
 npm run create-admin -- admin@nimittech.com SomePassword123 "Asha Admin"
     |
     +-- email pehle se hai?  -> role = admin (promote)
     +-- nahi?                -> naya admin user
```
Production DB ke liye: `DATABASE_URL="<prod>" npm run create-admin -- ...`

> **Jargon — 409 Conflict:** request sahi thi par current state se takraati hai
> (email already liya hua, ya user ki requests hain).

Aage → [08 — Redis cache](08-redis-cache.md)
