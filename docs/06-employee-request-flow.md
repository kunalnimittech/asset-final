# 06 — Employee request flow ("mujhe laptop chahiye")

Story: **Esha (employee)** ko ek laptop aur 2 mouse chahiye. Uska manager **Manoj** hai.

---

## Screen pe kya hota hai

```
 Dashboard
   |  "New request"
   v
 /requests/new
   +------------------------------------------+   +--------------------------+
   | [All] [Laptops] [Monitors] [...]  search |   |  Your request            |
   |------------------------------------------|   |  1 x Dell Latitude 5440  |
   | Dell Latitude 5440   ₹72,000   [ - 1 + ] |   |  2 x Logitech MX Master  |
   | HP EliteBook 840     ₹98,000   [ Add ]   |   |  ----------------------  |
   | Logitech MX Master   ₹9,995    [ - 2 + ] |   |  Estimated total ₹91,990 |
   | ...                                      |   |  Needed by [date]        |
   +------------------------------------------+   |  Remarks  [....]         |
                                                  |  [ Send request ]        |
                                                  +--------------------------+
   |
   v
 /requests/1   (REQ-00001 detail: items, total, progress, timeline)
```

Cart sirf browser ki memory me hai (`useState` ka `Map`) — Send dabane tak server ko kuch nahi jaata.

---

## Send dabaya — andar kya hua

```
 POST /api/requests
 body: {
   items: [ {productId: 1, quantity: 1}, {productId: 10, quantity: 2} ],
   expectedDate: "2026-12-10",
   remarks: "New joiner kit"
 }
      |
      v
 requireAuth  -> Esha hai, Active hai
 requireRole(employee, admin, procurer) -> pass
      |
      v
 request.service.create(Esha, body)
   1. validate()
        - kam se kam 1 product, max 20 lines
        - quantity 1..50, poora number
        - ek product do baar nahi
        - date past me nahi, remarks <= 1000 chars
   2. products DB se laao: Active + Electronics hai?   (koi gaayab -> 400)
   3. Esha ka manager dhoondo  -> Manoj
   4. TRANSACTION:
        asset_request  (status Requested, stage Waiting for Approval, reportingTo Manoj)
        request_item x2  (price = aaj ka unitPrice)
        request_timeline "Request raised" by Esha
        requestNo = "REQ-" + id.padStart(5,"0")  -> REQ-00001
   5. Redis: Esha ki list + "all requests" list ka cache mitao
      |
      v
 201 { id: 1, requestNo: "REQ-00001" }
      |
      v
 Frontend: ["requests"] query invalidate -> navigate /requests/1
```

### Price kahan se aaya? Client se nahi!
Frontend price **bhejta hi nahi**. Server DB se price uthata hai. Warna koi DevTools se `price: 1` bhej ke ₹1 ka laptop maang leta. 😄

### REQ number pehle kyun nahi banaya?
Number `id` se banta hai, aur id DB insert ke baad milti hai. Isliye insert → fir update, dono ek transaction me. Fayda: number hamesha unique aur sequence me.

---

## Request ki zindagi (status + stage)

```
  [Requested / Waiting for Approval]   <-- ABHI YAHIN TAK BANA HAI (iteration 1)
          |                    |
   Manager approve       Manager reject
          |                    |
          v                    v
  [In Progress /         [Rejected]
   Waiting for Purchase Order]   (admin review ke baad)
          |
   Purchase order saved
          v
  [In Progress / Completed]
```
Iteration 2 me approve/reject aayega. Tab tak sab requests "Requested" pe rukengi — ye **expected** hai, bug nahi.

---

## Kaun kya dekhta hai (list)

```
 GET /api/requests
     employee          -> sirf apni   (cache key: requests:v2:user:<id>)
     admin/procurer/
     asset_manager     -> sabki       (cache key: requests:v2:all)
```

Admin ki list me extra: filter tabs (All / Waiting / In progress / Completed / Rejected), search (REQ no ya naam), "Requested by" avatar ke saath, **Approver** column — aur agar kisi request ka approver nahi hai to upar peela banner: *"1 request has no approver → Open Setup"*.

---

## Dashboard ke numbers kahan se?

Koi alag API nahi! Dashboard wahi `["requests"]` list use karta hai jo Requests page karta hai, aur browser me hi gin leta hai:

```
 list.length                          -> Your requests
 stage == "Waiting for Approval"      -> Waiting for approval
 status == "In Progress"              -> In progress
 stage == "Completed"                 -> Completed
 list.slice(0,5)                      -> Recent requests
```
Fayda: dashboard se Requests pe gaye to data pehle se React Query cache me — turant dikhta hai.

> **Jargon — Optimistic vs invalidate:** Request banane ke baad hum list ko "invalidate"
> karte hain (React Query ko bolte hain "ye purana hai, dobara laao"). Optimistic update
> (server se pehle hi screen badal dena) yahan nahi kiya — simple aur safe.

Aage → [07 — Admin setup](07-admin-setup.md)
