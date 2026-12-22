# 06 — Request flow (employee → admin → manager → asset manager)

Characters: **Esha** (employee) ko laptop chahiye. Admin **Asha**, manager **Manoj**, asset manager **Arjun**.
Esha ka "Reports to" = Manoj (admin ne Setup me set kiya).

```
 ESHA (employee)
   |  New request: "Dell Latitude 5440"
   v
 [Submitted]  "With admin"                              <- Approvals page (Asha)
   |
 ASHA (admin): "Manoj review karega"  (Esha ka manager pehle se select hota hai)
   v
 [In review]  "With manager"                            <- "To review" page (Manoj)
   |
 MANOJ line kholta hai — backend dikhata hai SHELF pe kya pada hai:
   |
   |   On the shelf — pick the one to hand over
   |   [x] AST-00003  SN-LAT-01  Warranty till 12 Nov 2027   [History]
   |   [ ] AST-00004  SN-LAT-02  Warranty ended 01 Oct 2026  [History]
   |                                                    |
   |                    [History] = asset card (scan wala page):
   |                    kab aaya, kis kis ke paas raha, warranty
   |
   +-- stock hai ----> unit pick karo -> [Assign 1 picked]
   |                     AST-00003 Esha ke naam, line: Assigned
   |
   +-- stock nahi --> [Ask asset manager] + note ("Need one more")
                        line: Awaiting stock
                        v
                  [Awaiting stock] "With asset manager"    <- Inventory page (Arjun)
                        |
                  ARJUN stock laata hai -> [Add stock & assign]
                    hardware: serial number daalo -> naya asset (naya barcode), seedha Esha ko
                    software: licence me seat badhao -> seat seedha Esha ko
                        v
 Saari lines Assigned ---> [Fulfilled] "Closed"

 Kahin bhi (kuch hand-over hone se pehle): Manager/Admin -> [Reject] + reason -> [Rejected]
```

Andar ke transactions (lock, settle, bump) ke stick diagrams → [15 — Flow 5, 6, 7, 12](15-flows-stick-diagrams.md).
Is workflow me insaan kahan atakte hain (admin har request route karta hai) → [16 — section 3](16-bottlenecks-aur-spof.md).

## Unit pick kyun?

Shelf pe 4 laptop hain, par sab ek jaise nahi: kisi ka warranty khatam, koi 3 logon ke paas reh chuka.
Manoj har unit ki **History** kholke dekh sakta hai, phir sahi wala chunta hai.

```
 Line pe:  units (shelf pe padhe, max 25 dikhte)  -> checkbox se pick (jitne chahiye utne hi)
 Server:   picked ids  ->  "abhi bhi In stock + isi product ke?"  -> row lock -> assign
           koi beech me le gaya?  -> 409 "isn't in stock any more. Refresh and pick again."
 Pick nahi kiya (ya API se bina ids)? -> pehle wale in-stock units (purana tareeka)
```
Software me pick nahi hota — seat to seat hai, koi bhi free seat de do.

## Asset ki life (history) — har unit ki kahani

```
 Added to stock ............. Arjun        (restock / naya aaya)
 Assigned to Esha ........... Manoj · REQ-00001
 Returned to stock (was with Esha)         (Assets page se wapas)
 Assigned to Ravi ........... Arjun
 Moved from Ravi to Tara ....              (seedha ek se doosre ko)
```
Ye sab `asset_history` table me. Asset card (QR scan ya History button) pe dikhta hai.

## Status kaise decide hota hai

Har line (product) ka apna status hai: `Pending` → `Assigned` ya `Awaiting stock`.
Request ka status lines se nikalta hai (`settle()` function):

```
 koi line Pending hai?          -> In review       (manager ka kaam baaki)
 nahi, koi Awaiting stock hai?  -> Awaiting stock  (asset manager ka kaam)
 sab Assigned?                  -> Fulfilled
```

**Example (Ravi, 2 iPhone, stock me 1):**
```
 Manoj: unit pick -> Assign 1 picked (AST-00016), "1 more still needed"
 Manoj: Ask asset manager "Only one in stock, need one more"
        -> line Awaiting stock -> request Awaiting stock
 Arjun: Add stock & assign, serial "IP15-NEW-01" -> AST-00022 Ravi ko
        -> line Assigned -> request Fulfilled
```

## Stock kaise ginte hain

```
 hardware: asset.status = "In stock"            -> ek available piece
 software: active + expire nahi hua licence ki free seats
```
Hand-out hamesha **transaction + row lock** me hota hai (`FOR UPDATE`) — do log ek saath same laptop nahi de sakte.
Software: ek bande ko ek product ki ek hi seat (isliye software request me quantity sirf 1).

## Kaun kya kar sakta hai

| Kaun | Kya | Kahan |
|---|---|---|
| Employee | request banana, status dekhna. Scan / asset card **nahi** | Requests, Assets (apne) |
| Admin | manager chunna (ya badalna), reject, sab kuch | Approvals, request page |
| Manager (jisko admin ne bheja) | shelf units dekhna + history, pick karke assign, asset manager se maangna, reject, **scan** | To review, request page, Scan |
| Asset manager | stock add karke assign, waiting list, scan | Inventory, request page, Scan |
| Procurer | sab requests dekhna, Inventory (view), scan | Requests, Inventory, Scan |
| Technician | Inventory (view). Scan nahi | Inventory |

**Manager ek alag role hai** (Employee se alag):
- Employee ka "Reports to" sirf kisi **Manager** ko ho sakta hai (Setup me dropdown me sirf managers)
- Admin request sirf **Manager** ko bhej sakta hai
- "To review" sirf managers ke sidebar me (kitni waiting hai, count ke saath)
- Kisi manager ko employee banana ho to pehle uske log aur open requests doosre manager ko do — warna app mana karega

Har action server pe dobara check hota hai: Manoj kisi aur ki request pe kuch nahi kar sakta (403), Ravi kisi aur ki request dekh bhi nahi sakta (404). Employee ko shelf units dikhte hi nahi (API hata deta hai).

## API

```
 POST /api/requests                         employee raise
 GET  /api/requests                         sab (staff) / apni (employee)
 GET  /api/requests/review                  mujhe bheji gayi (manager)
 GET  /api/requests/stock-queue             asset manager ki list
 GET  /api/requests/:id                     detail + stock count + shelf units + "can"
 POST /api/requests/:id/route   {managerId} admin
 POST /api/requests/:id/reject  {reason}    manager / admin
 POST /api/requests/items/:id/assign  {assetIds?}   stock se do (picked units, ya pehle wale)
 POST /api/requests/items/:id/ask-stock {note}
 POST /api/requests/items/:id/restock {serialNumbers[]}   asset manager / admin
 GET  /api/assets/scan/:code                asset card + history (admin, manager, procurer, asset manager)
 GET  /api/assets/stock                     stock levels (low flagged)
```

Prices: sirf admin, procurer, asset manager ko (API khud hata deta hai, dekho file 04/14).

## Local pe try karo

**Bilkul fresh se (recommended pehli baar):**
```
 cd backend
 npm run dev:fresh
   -> 8 accounts (password123), 21 hardware units + 10 licences
   -> koi request nahi, kisi ke paas kuch nahi, saari seats free
   -> har asset ki history sirf "Added to stock"
```
Phir khud chalao:
```
 1. esha@dev.local    -> Requests -> New -> Latitude 5440
 2. admin@dev.local   -> Approvals -> Manoj -> Send
 3. manager@dev.local -> To review -> request -> History dekho -> unit pick -> Assign
 4. kuch aisa maango jo shelf pe nahi (jaise 2 × iPhone 15, stock 1)
      Manoj: 1 assign + Ask asset manager
 5. assets@dev.local  -> Inventory -> Add stock & assign (serial daalo)
 6. manager / admin   -> Scan -> asset ka code -> poori history
```

**Har stage ka ready example chahiye:** `npm run dev:seed -- --reset`

| Request | Haal | Kaun login kare |
|---|---|---|
| REQ-00005 Zoom (Ravi) | Submitted | admin → Approvals → Manoj ko bhejo |
| REQ-00002 Figma (Esha) | In review | manager → To review → Give seat |
| REQ-00003 Creative Cloud (Ravi) | Awaiting stock | assets → Inventory → Add stock |
| REQ-00004 2 × iPhone (Ravi) | 1 diya, 1 waiting | assets → Inventory → serial daalo |
| REQ-00001 Laptop + mouse (Esha) | Fulfilled | esha → timeline dekho |

Dono commands sirf **localhost** DB pe chalte hain (production ko chhoo bhi nahi sakte). Reset ke baad dobara login karna padega.

Aage → [07 — Admin setup](07-admin-setup.md)
