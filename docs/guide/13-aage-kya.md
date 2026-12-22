# 13 — Aage kya (roadmap)

## Kahan tak pahunche (1 Dec 2026)

```
 [DONE]  Login: email + Google + Microsoft + Zoho, deactivate (do taale)
 [DONE]  RBAC: 7 roles (Manager alag role), menu, guards, backend checks
 [DONE]  Request workflow: employee -> admin (route) -> manager (assign / ask stock)
                           -> asset manager (restock) -> Fulfilled / Rejected      -> file 06
 [DONE]  Shelf se unit pick karna (history dekh ke), row lock, 409 agar koi le gaya
 [DONE]  Hardware (assets) + Software (licences, seats), Assets page                -> file 14
 [DONE]  Barcode + QR label, Scan page, asset card + asset_history, labels print    -> file 14
 [DONE]  Inventory page: stock queue + stock levels (low flag)
 [DONE]  Prices sirf admin / procurer / asset manager ko (API khud hatata hai)
 [DONE]  Admin Setup: user banao, role/manager, deactivate/activate
 [DONE]  Redis: tagged cache on all reads + sessions in Redis + rate limit           -> file 08
 [DONE]  SEO, PWA, lazy loading, NimitTech favicon
 [DONE]  Local dev: Docker, dev:seed / dev:fresh, dev login buttons
 ------------------------------------------------------------
 [FIX]   Migration 20261130124219_y ka order (fresh DB pe fail)                       -> file 16 S7
 [FIX]   Role change / delete jab Redis down ho (stale session)                        -> file 16 S13
 [NEXT]  Auto-route: reportingTo set hai to seedha us manager ko (admin bottleneck)    -> file 16 H1
 [NEXT]  Emails / notifications har step pe + "X din se pending"
 [NEXT]  Complaint raise (assigned asset pe)          <- SOW task 7
 [NEXT]  Licence/asset add-edit screens (abhi seed / restock se hi aate)
 [NEXT]  Deactivate pe uske laptop/seats wapas (abhi haath se)
 [NEXT]  Setup data spreadsheet se import             <- task 4
 [NEXT]  Pagination (requests, assets) jab data bade                                   -> file 16 B4
 [LATER] Procurement: PO -> invoice
 [LATER] Work orders, preventive maintenance (pages abhi "Not built yet")
 [PLAN]  Permission-based access  (permissions.pdf — approval pending, Manager column add karna)
 [MUST]  Bahar ke developer ka security review, real data se pehle                     <- task 10
```

## Naya module jodna ho to (recipe)

```
 1. prisma/schema.prisma        model likho
 2. npm run db:migrate          migration banao  (naam ka timestamp sabse last hona chahiye!)
 3. backend/src/modules/<x>/    <x>.routes.js + <x>.service.js
        routes pe: requireAuth + requireRole(...)              <-- mat bhoolna
        reads pe:  cached(key, ttl, load, { tags: [...] })
        writes pe: await bump(TAG....)
        role lists: constants/roles.js me rakho
 4. routes/index.js             router.use("/<x>", ...)
 5. frontend/src/lib/access.js  MODULES me access set karo (backend list se match)
 6. frontend/src/routes/_authed/<x>.jsx   beforeLoad: guard("<x>")
 7. queries/<x>.js              React Query options
 8. docs/ me ek file add karo + file 15 me flow + file 16 me SPOF check :)
```

## Ek line me poori philosophy

> **Postgres sach hai, Redis copy hai, backend chowkidaar hai, frontend sirf dikhata hai.**
> Jo bhi security hai wo backend me ho — frontend pe bharosa kabhi nahi.

Aage → [14 — Hardware vs Software](14-hardware-software.md)
