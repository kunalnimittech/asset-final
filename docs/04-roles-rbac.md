# 04 — Roles (RBAC): kaun kya dekh sakta hai

**RBAC = Role-Based Access Control.** Har user ka **ek role**. Role decide karta hai menu me kya dikhega aur API kya karne dega.

```
 7 roles:   admin | employee | manager | procurer | technician | asset_manager | vendor
            manager = jisko employees report karte hain; unki requests review karta hai
                          ^
                          |  naya signup = employee (default)
```

Role ka naam `user.role` column me string hai (jaise `"employee"`), aur wo `role.key` se FK se juda hai — galat role DB me ja hi nahi sakta.

---

## Teen jagah check hota hai (teen deewar)

```
   DEEWAR 1: MENU (frontend)              lib/access.js  -> modulesFor(role)
      sirf allowed modules sidebar me dikhte hain
            |
            v
   DEEWAR 2: PAGE GUARD (frontend)        lib/guard.js   -> guard("requests")
      URL seedha type kiya? role allowed nahi --> /dashboard pe wapas
            |
            v
   DEEWAR 3: API (backend)  <-- ASLI SECURITY
      requireRole(...)  + service me record filter (sirf apne records)
```

**Dhyan rakh:** Deewar 1 aur 2 sirf UX hain. Koi Postman se seedha API maare to sirf **Deewar 3** bachata hai. Isliye har backend route pe `requireRole` zaroori hai.

---

## Access table (`frontend/src/lib/access.js` ka MODULES)

```
 Module          admin  employee  manager  procurer  technician  asset_mgr  vendor
 -------------   -----  --------  -------  --------  ----------  ---------  ------
 Dashboard       full   own       own      full      full        full       own
 Requests        full   own       own      full       -          view        -
 Approvals       full    -         -        -         -           -          -
 To review        -      -        full      -         -           -          -
 Procurements    full    -         -       full       -           -          -
 Assets          full   own       own      full      view        full        -
 Scan            full    -        full     full       -          full        -
 Inventory       full    -         -       view      view        full        -
 Work orders     full   raise      -        -        full        full        -
 Maintenance     full    -         -        -        full        full        -
 Setup           full    -         -        -         -           -          -
 App prefs       full    -         -        -         -           -          -
```
`full` = sab · `own` = sirf apne records · `view` = sirf dekhna · `raise` = bana sakta, manage nahi · `-` = dikhega hi nahi

---

## Example: Employee "Ravi" aur Requests

```
 Ravi (employee) --> /requests
     menu: haan dikhta hai (access = own)
     guard: pass, context.access = "own"
     GET /api/requests
        requireRole(admin, employee, procurer, asset_manager)  --> pass
        service.list(): role employee hai --> WHERE requestedById = Ravi
     result: sirf Ravi ki requests

 Ravi --> /setup  (URL type kiya)
     guard: accessFor("employee","setup") = null --> redirect /dashboard

 Ravi --> GET /api/requests/7  (kisi aur ki request)
     service: request mili par Ravi ki nahi --> 404 "Request not found"
     (403 nahi, 404 — taaki ye bhi pata na chale ki request exist karti hai)
```

---

## Backend me kahan likha hai

```
 backend/src/constants/roles.js
     ROLES, DEFAULT_ROLE, SEES_ALL_REQUESTS, CAN_RAISE_REQUEST, USER_STATUS

 backend/src/middleware/auth.js
     requireAuth   -> session check + status Active?
     requireRole() -> role list me hai?

 routes:
     /api/users     -> sirf admin (GET /me sabke liye)
     /api/roles     -> koi bhi logged-in
     /api/products  -> koi bhi logged-in
     /api/requests  -> admin, employee, manager, procurer, asset_manager
                       POST sirf: employee, manager, admin, procurer
     /api/assets/scan -> admin, manager, procurer, asset_manager
```

**Frontend + backend dono me list same rakhni padti hai** (jaise `canRaiseRequest` aur `CAN_RAISE_REQUEST`). Ek jagah badla, doosri bhool gaye = bug. Isi problem ka ilaaj permission-based system hai → `permissions.pdf` dekh.

---

## Lock-out se bachao

- Admin **apna role** nahi badal sakta
- Admin **khud ko deactivate/delete** nahi kar sakta
- Kyun? Warna galti se system me koi admin hi nahi bachega.

> **Jargon — FK (foreign key):** ek table ka column jo doosri table ki row ki taraf ishara kare.
> `user.role → role.key`. DB khud ensure karta hai ki "boss" jaisa bekaar role save na ho.

Aage → [05 — Database](05-database.md)
