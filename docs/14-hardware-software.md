# 14 — Hardware vs Software (assets aur licences)

Laptop aur Microsoft 365 dono "asset" hain, par dono ka behaviour alag hai:

```
 HARDWARE (Dell Latitude)              SOFTWARE (Microsoft 365)
 ------------------------              ------------------------
 ek physical piece                     ek licence, kai SEATS
 serial number: DL5440-0001            licence key + total seats: 25
 ek time pe EK bande ke paas           ek seat = ek banda, 25 log tak
 warranty khatam hoti hai              expiry / renewal hoti hai (ya perpetual)
```

Isliye: **enum** batata hai kaun kya hai, **alag tables** apna-apna data rakhti hain.

---

## Tables

```
 category ── kind: HARDWARE | SOFTWARE     (enum ProductKind)
    |            Electronics = HARDWARE, Software = SOFTWARE
    v
 product   "Dell Latitude 5440"  /  "Microsoft 365 Business Standard"
    |
    +--(HARDWARE)--> asset
    |                 assetNo AST-00001, serialNumber, status,
    |                 assignedTo --> user, warrantyTill, purchaseCost
    |
    +--(SOFTWARE)--> license
                      type: SUBSCRIPTION | PERPETUAL   (enum LicenseType)
                      totalSeats, licenseKey, vendor, expiresOn, costPerSeat
                         |
                         v
                      license_seat
                      userId --> user, assignedOn, assignedBy, revokedOn
```

### Enum vs string — kahan kya
- **Enum** (`ProductKind`, `LicenseType`): values almost kabhi nahi badalti. DB khud galat value rok deta hai.
- **String** (`asset.status`, `license.status`): "In stock / Assigned / In repair / Retired" — aage aur values aa sakti hain, enum me har baar migration lagta.

### Ek seat per banda — DB level pe
```sql
CREATE UNIQUE INDEX ... ON license_seat(licenseId, userId) WHERE revokedOn IS NULL;
```
"Partial unique index": ek license pe ek bande ki sirf **ek active** seat. Revoke ki hui seats history ke liye bachi rehti hain, isliye `WHERE revokedOn IS NULL`. (Prisma schema me ye likh nahi sakte, isliye migration SQL me haath se.)

### Last seat ki ladai (race condition)
Do admin ek saath last seat dein to? `assignSeat` transaction me pehle `SELECT ... FOR UPDATE` se license row **lock** karta hai — doosra wait karega, fir "No seats left" paayega.

---

## Kaun kya kar sakta hai (Assets module)

```
 role            hardware                 software
 -------------   ----------------------   ------------------------------------
 employee        sirf apna dekhe          sirf apni seats dekhe
 technician      sab dekhe                sab licences dekhe (key NAHI dikhti)
 procurer        sab + assign/return      sab + seat do/wapas lo + key dikhe
 asset_manager   sab + assign/return      sab + seat do/wapas lo + key dikhe
 admin           sab + assign/return      sab + seat do/wapas lo + key dikhe
```

## API

```
 GET    /api/assets/people                       active log (seat/laptop dene ke liye)   [manage]
 GET    /api/assets/hardware                     apna ya sab
 PATCH  /api/assets/hardware/:id                 { assignedToId: "<user>" | null }        [manage]
 GET    /api/assets/software/mine                meri seats
 GET    /api/assets/software/licenses            sab licences + holders                   [staff]
 POST   /api/assets/software/licenses/:id/seats  { userId }                               [manage]
 DELETE /api/assets/software/seats/:seatId       seat wapas (revokedOn set)                [manage]
```

---

## Flow check karne ke liye (demo data)

```
 cd backend
 npm run db:deploy                  # tables + Software catalog (11 products)
 npm run db:seed-demo               # 10 licences + 21 hardware items + kuch assignments
 npm run db:seed-demo -- --remove   # sab demo data wapas hatao
```

Demo me kya hai:
- **Acrobat Pro** — 20 din me expire → peela "In 20 days" chip
- **Creative Cloud** — 2 hi seats, dono bhari → "No seats left" try karo
- **Windows 11 Pro** — perpetual → "Never"
- Pehle 3 employees ko Microsoft 365 + Zoho, pehle wale ko ek Dell laptop

### Try karo
```
 1. Admin  -> Assets -> Software -> Microsoft 365 kholo -> kisi ko "Give seat"
 2. Usi employee se login -> Assets -> Software -> wahan dikhega
 3. Admin  -> "Take back" -> employee ki list se gaayab (history me bacha)
 4. Admin  -> Assets -> Hardware -> monitor ka dropdown -> kisi ko do
 5. Employee -> Requests -> New request -> [Software] -> Zoom -> Send
```

## Abhi kya nahi hua (aage)
- Request approve hone pe **apne aap** asset/seat assign hona (iteration 2 ke saath)
- User deactivate karne pe uski seats/laptop apne aap wapas — abhi admin ko haath se karna hai
- Licence/asset add/edit karne ki screen (abhi seed se ya DB se)
- Asset history (kisne kab kisko diya) — `license_seat` me seats ki history hai, hardware ki nahi

Wapas index → [00-README.md](00-README.md)
