# 13 — Aage kya (roadmap)

## Kahan tak pahunche

```
 [DONE]  Login: email + Google + Microsoft + Zoho
 [DONE]  RBAC: 6 roles, menu, guards, backend checks
 [DONE]  Employee: electronics request -> REQ-xxxxx, list, detail, timeline
 [DONE]  Employee dashboard: counts + recent
 [DONE]  Admin Setup: user banao, role/manager, deactivate/activate
 [DONE]  Redis cache (Upstash / Docker), health check
 [DONE]  SEO, PWA, lazy loading, NimitTech favicon
 [DONE]  Hardware (assets) + Software (licences, seats), Assets page  -> file 14
 ------------------------------------------------------------
 [NEXT]  Complaint raise (assigned asset pe)          <- doc task 7
 [NEXT]  Licence/asset add-edit screens, asset history
 [NEXT]  Setup data spreadsheet se import             <- task 4
 [NEXT]  Testing with employee test accounts          <- task 9
 [DONE]  Admin -> manager -> stock check -> asset manager flow  -> file 06
 [DONE]  Redis: tagged cache on all reads + sessions in Redis   -> file 08
 [NEXT]  Emails / notifications at each step
 [LATER] Procurement: PO -> Completed
 [PLAN]  Permission-based access  (permissions.pdf — approval pending)
 [MUST]  Bahar ke developer ka security review, real data se pehle
```

## Agla feature: approval (iteration 2) kaisa dikhega

```
 Manoj (manager) login
     |
 Approvals page: "Requests waiting for you"
     WHERE reportingToId = Manoj AND status = Requested
     |
 [Approve]                         [Reject + reason]
     |                                  |
 status In Progress? / stage ...    status Rejected
 timeline "Approved by Manoj"       timeline "Rejected by Manoj: reason"
 email to Esha                      email to Esha
     |
 Admin review --> stage "Waiting for Purchase Order"
```
Iske liye chahiye: ek decision — "manager" alag role hoga ya jo bhi `reportingTo` hai wahi approver? (abhi: reportingTo wala). Ye `permissions.pdf` ke checklist me hai.

## Naya module jodna ho to (recipe)

```
 1. prisma/schema.prisma        model likho
 2. npm run db:migrate          migration banao
 3. backend/src/modules/<x>/    <x>.routes.js + <x>.service.js
        routes pe: requireAuth + requireRole(...)   <-- mat bhoolna
        reads pe: cached(...), writes pe: invalidate(...)
 4. routes/index.js             router.use("/<x>", ...)
 5. frontend/src/lib/access.js  MODULES me access set karo
 6. frontend/src/routes/_authed/<x>.jsx   beforeLoad: guard("<x>")
 7. queries/<x>.js              React Query options
 8. docs/ me ek file add karo :)
```

## Ek line me poori philosophy

> **Postgres sach hai, Redis copy hai, backend chowkidaar hai, frontend sirf dikhata hai.**
> Jo bhi security hai wo backend me ho — frontend pe bharosa kabhi nahi.

Wapas index → [00-README.md](00-README.md)
