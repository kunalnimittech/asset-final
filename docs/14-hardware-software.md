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
 manager         sirf apna dekhe          sirf apni seats dekhe  (+ Scan: koi bhi asset)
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

## Barcode / QR label — scan karo, sab dikh jaaye

Har hardware asset ka ek **unique barcode** hai (`NT-7K3M9QX2PA`) jo uske **QR label** pe chhapta hai.

```
 [Label on laptop]  QR = https://<site>/asset/NT-7K3M9QX2PA
        |
 Phone ka camera / app ka Scan page / USB scanner
        |
        v
 /asset/NT-7K3M9QX2PA  (login nahi hai? pehle login, fir wapas yahin)
        |
 GET /api/assets/scan/NT-7K3M9QX2PA
        v
 +----------------------------------------------------------+
 | Dell Latitude 5440            [Assigned]                 |
 | AST-00002 · Laptops · S/N DEMO-DL5440-001                |
 | With: Esha (since 30 Nov) | Warranty: 1035 days left     |
 | Bought: 1 Oct            | Came from: REQ-00001          |
 | History:                                                 |
 |   Added to stock ............ by Asha                    |
 |   Assigned to Esha .......... by Manoj · REQ-00001       |
 | [QR label] [Print]                                       |
 +----------------------------------------------------------+
```

- Barcode **random** hai (asset number se alag) taaki label guess na ho sake. Characters me 0/O, 1/I/L nahi — padhne me galti nahi.
- Kaun scan kar sakta hai: sirf **admin, manager, procurer, asset manager** (koi bhi asset). Manager request review karte waqt shelf units ki **History** bhi yahin kholta hai. Employee aur technician ko Scan menu dikhta hi nahi, API 403. Login ke bina 401.
- Cost sirf price waale roles ko (file 04).
- `AST-00002` type karo to bhi khulta hai (Scan page pe).

### History kab likhi jaati hai (`asset_history` table)

| Kya hua | Entry |
|---|---|
| naya stock (asset manager restock / seed) | Added to stock |
| manager ne stock se diya | Assigned to Esha (+ request link) |
| Assets page se kisi ko diya | Assigned to X / Moved from X to Y |
| wapas stock me | Returned to stock (was with X) |

Purane assets ke liye migration ne history bhar di (jo pata tha: kab aaya, kiske paas hai).

### Labels print karna
- Ek asset: asset page → **Print** (62 × 29 mm label, black-on-white)
- Sab ek saath: Assets → Hardware → **Print labels** (`/labels`) — filter: All / In stock / With people
- Print me sirf labels jaate hain, app ka sidebar/header nahi.

### Scan page (`/scan`, sidebar me "Scan")
- **Phone camera app**: QR link hai, seedha asset page khulta hai (sabse aasaan)
- **App ka camera**: Chrome / Edge / Android me (BarcodeDetector API); Safari/Firefox me phone camera use karo
- **Type / USB barcode scanner**: code daalo + Enter

## Abhi kya nahi hua (aage)
- User deactivate karne pe uski seats/laptop apne aap wapas — abhi admin ko haath se karna hai
- Licence/asset add/edit karne ki screen (abhi seed se, ya request ke restock se hi naya aata hai)
- Asset ko "In repair" / "Retired" karne ka button (status hai, screen nahi)
- Seat wapas lene (Take back) pe kisne liya, wo record nahi hota (sirf `revokedOn`)

(Ho chuka: request flow me manager / asset manager seedha assign karte hain — file 06; hardware ki poori history `asset_history` me.)

Aage → [15 — Saare flows (stick diagrams)](15-flows-stick-diagrams.md)
