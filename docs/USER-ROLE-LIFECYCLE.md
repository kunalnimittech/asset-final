# User aur Role ka Lifecycle — NimitTech Assets

7 Dec 2026 · code se nikala hua (`backend/src/constants/roles.js`, `users/user.service.js`, `lib/auth.js`, `frontend/src/lib/access.js`)

## Ek line mein

Har user ka **ek hi role** hota hai. Naya user hamesha **Employee** banta hai. Role sirf **Admin** badal sakta hai (Setup → Users). Kisi ko hatana ho toh **Deactivate** karo — delete tabhi hota hai jab uski koi request na ho.

---

## 1. User ki zindagi (lifecycle)

```
                 (A) Khud sign up                   (B) Admin banata hai
           email/password ya Google/MS/Zoho      Setup -> Add user (email + password)
                         |                                   |
                         v                                   v
                  +-------------------------------------------------+
                  |  ACTIVE  ·  role = employee (default)            |
                  |  (B) mein admin role + manager pehle hi de sakta |
                  +-------------------------------------------------+
                         |            ^              |
       Admin role badle  |            |  Activate    | Admin "Deactivate"
       / manager set kare|            |              v
                         v            |      +------------------------------+
                  +--------------+    +------|  INACTIVE                    |
                  | ACTIVE       |           |  - turant sab jagah sign out |
                  | naya role    |           |  - login band (har tareeke se)|
                  | agli request |           |  - requests record mein rehti|
                  | se lagu      |           +------------------------------+
                  +--------------+                    |
                                                      | koi request nahi hai?
                                                      v
                                               DELETE (permanent)
                                       request hai -> delete mana, sirf deactivate
```

**Kya rules hain (code mein lage hue):**

| Kaam | Kaun | Rule |
| --- | --- | --- |
| Sign up | Koi bhi | Role/status khud nahi chun sakta — hamesha `employee` + `Active` |
| SSO se login | Koi bhi | Same email = same account (Google/Microsoft/Zoho link ho jaata hai) |
| User banana | Admin | Email unique, password 8+ characters |
| Role badalna | Admin | Apna khud ka role nahi badal sakta |
| Manager set karna (Reports to) | Admin | Woh person **Manager** role ka aur **Active** hona chahiye; khud ko report nahi kar sakta |
| Manager se role hatana | Admin | Tab tak mana jab tak koi usko report karta hai ya koi open request uske paas hai |
| Deactivate | Admin | Khud ko nahi kar sakta; Redis down ho toh mana (warna session chalta rahega) |
| Delete | Admin | Khud ko nahi; request on record ho toh mana |

**Role change kab lagta hai?** Turant — session (Redis + Postgres) mein user ki copy update ho jaati hai, agli API call se naya role.

**Deactivate ke baad?** 3 jagah roka jaata hai: (1) saare sessions delete, (2) naya session banne se pehle status check (`lib/auth.js`), (3) har API call pe `requireAuth` status check.

---

## 2. Saat roles — kaun kya karta hai

```
                              ADMIN
                     (sab kuch + Setup + Approvals)
                                |
        +-----------+-----------+-----------+------------+
        |           |           |           |            |
    MANAGER   ASSET MANAGER  PROCURER   TECHNICIAN    VENDOR
   (team ki   (stock add,    (kharid,   (assets view, (abhi sirf
   requests   assets dena)   prices)    work orders)  dashboard)
    review)
        |
    EMPLOYEE  <- har naya user yahan se shuru
   (apni request, apne assets)
```

| Role | Roz ka kaam | Prices dikhte? | Request raise? |
| --- | --- | --- | --- |
| **Admin** | Users/roles banata hai; har nayi request kisi manager ko bhejta hai (Approvals); sab dekh sakta hai | Haan | Haan |
| **Employee** | Laptop/software maangta hai; apne assets aur requests dekhta hai | Nahi | Haan |
| **Manager** | Admin ki bheji requests review karta hai (To review); stock se asset deta hai ya asset manager se maangta hai; reject kar sakta hai; apni team ke assets dekhta hai | Nahi | Haan (seedha admin review karta hai, upar koi manager nahi) |
| **Asset manager** | Jo stock mein nahi tha woh add karta hai (serial number / seats); assets aur licences sambhalta hai; Inventory | Haan | Nahi |
| **Procurer** | Kharid (Procurements — abhi plan mein); sab requests aur assets dekhta hai | Haan | Haan |
| **Technician** | Assets dekh sakta hai (view only), Inventory view, work orders (Phase 2) | Nahi | Nahi |
| **Vendor** | Abhi sirf Dashboard — role ka kaam abhi decide hona baaki | Nahi | Nahi |

**Prices:** sirf Admin, Procurer, Asset manager. Baaki sab ke liye API khud price hata deti hai (sirf screen pe chhupaya nahi).

---

## 3. Menu — kis role ko kya dikhta hai

`full` = sab · `own` = sirf apna · `view` = sirf dekhna · `raise` = sirf banana · khaali = menu mein nahi

| Page | Admin | Employee | Manager | Asset mgr | Procurer | Technician | Vendor |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dashboard | full | own | own | full | full | full | own |
| Requests | full | own | own | view | full | | |
| Approvals | full | | | | | | |
| To review | | | full | | | | |
| Assets | full | own | own | full | full | view | |
| Scan | full | | full | full | full | | |
| Complaints | full | own | own + team (view) | | | | |
| Technicians | full | | | view | | view | |
| Inventory | full | | | full | view | view | |
| Procurements * | full | | | | full | | |
| Work orders * | full | | | full | | full | |
| Maintenance * | full | | | full | | full | |
| Setup | full | | | | | | |
| App preferences * | full | | | | | | |

\* = page abhi bana nahi (plan mein — Phase 1/2/5).

Frontend menu chhupana security nahi hai — backend har route pe `requireRole(...)` se dobara check karta hai.

---

## 4. Ek request ka safar (roles ke beech)

```
 EMPLOYEE                ADMIN                 MANAGER                     ASSET MANAGER
 --------                -----                 -------                     -------------
 New request
 (products + qty)
     |
     v
 [Submitted] ------> Approvals page:
 "With admin"        manager chuno, Send
                         |
                         v
                     [In review] --------> To review page:
                     "With manager"         har line ke liye:
                                             |
                          +------------------+-------------------+
                          |                  |                   |
                    stock mein hai     stock nahi hai        Reject (reason)
                    Assign from stock  Ask asset manager         |
                          |            (note ke saath)           v
                          |                  |              [Rejected]
                          |                  v
                          |           [Awaiting stock] -----> Inventory page:
                          |           "With asset manager"    Add stock (serials/
                          |                                   seats) -> seedha
                          |                                   employee ko assign
                          v                                        |
                     sab lines assign ho gayi  <-------------------+
                          |
                          v
                     [Fulfilled]  -> asset employee ke "Assets" mein, QR label ke saath
```

**Rules:**
- Koi apni khud ki request review nahi kar sakta.
- **Manager ki apni request:** uske upar koi manager nahi hota, isliye ye "manager chuno" wala step skip hota hai. Request seedha `In review` ("With admin") me jaati hai, admin Approvals ke **From managers** tab se khud kholta hai aur stock se assign karta hai ya asset manager se maangta hai. Isko kisi doosre manager ko bheja nahi ja sakta.
- Sirf **Active Manager** ko request bheji ja sakti hai.
- Reject tabhi jab ek bhi item hand over nahi hua ho.
- Admin bhi manager wale kaam (assign / reject) kar sakta hai.

---

## 5. Naye user ko set karne ka sahi order (Admin ke liye)

1. Pehle **managers** banao (ya kisi ka role Manager karo).
2. Phir employees banao, har ek ka **Reports to** = unka manager.
3. Asset manager / procurer / technician ka role do.
4. Koi company chhode → **Deactivate** (delete nahi). Agar woh manager tha → pehle uski team aur open requests doosre manager ko do, phir role badlo.

---

## Abhi khuli baatein

- **Vendor** aur **Asset manager** ka access SOW table mein nahi hai — abhi ka setup ek "starting assumption" hai (`access.js` mein likha hai). Confirm karna hai.
- Procurements, Work orders, Maintenance, App preferences — pages abhi placeholder hain.

---

## Permissions (har user ke liye alag)

Role ab ek **default set of permissions** deta hai. Admin Setup → Users me kisi bhi user ke aage **Permissions** kholke:

- role ke bahar ki permission **de** sakta hai (green "+1"),
- role ki koi permission **hata** sakta hai (red "−1"),
- chahe to **"Changes last until"** date daal sakta hai (chhutti cover jaisa),
- **Back to role** se sab wapas role ke default pe.

```
 asli permissions = role ke default + is user ko di gayi − is user se hatayi gayi
```

| Permission | Kaam | Risk |
| --- | --- | --- |
| `requests.create` | Request raise | Low |
| `requests.view_all` | Sabki requests dekhna | Medium |
| `requests.route` | Approvals (manager chunna, managers ki request) | High |
| `requests.review` | Kisi bhi open request pe assign / ask stock / reject | High |
| `requests.restock` | Stock aaya → serial daal ke assign | Medium |
| `assets.view_all` | Saare assets dekhna | Low |
| `assets.manage` | Laptop / seat dena, wapas lena | High |
| `assets.scan` | QR scan | Low |
| `assets.labels` | Labels print | Low |
| `inventory.view` | Inventory dekhna | Low |
| `prices.view` | Price / cost dikhna | Medium |
| `complaints.create` | Complaint daalna | Low |
| `complaints.view_all` | Sabki complaints | Low |
| `complaints.manage` | Status / priority / resolve | Medium |
| `users.manage` | Users add / role / deactivate | High |
| `permissions.manage` | Permissions dena / hatana (sirf Admin) | High |

**Rules:** Admin ke paas hamesha sab. Koi apni permissions nahi badal sakta. `permissions.manage` kisi ek user ko nahi di ja sakti. Jiske paas sirf `users.manage` hai wo kisi ko Admin nahi bana sakta. Deactivated user ke paas kuch nahi. Har badlaav `permission_log` me (kisne, kab). Manager ka "To review" aur "My team" role se hi chalta hai.

Code: `backend/src/constants/permissions.js` (list + role defaults), `backend/src/lib/permissions.js` (`can`, `requirePermission`), `frontend/src/lib/access.js`, `frontend/src/features/setup/PermissionPanel.jsx`.

---

## Handover: deactivate, demote aur "koi manager nahi"

**User deactivate hote hi (handover):**
- Uske paas jitne bhi laptop/device the, wo apne aap **wapas stock me** chale jaate hain (status "In stock", kisi ke naam nahi).
- Uske software seats **revoke** ho jaate hain.
- **History bani rehti hai:** register me dikhta rehta hai ki ye cheez pehle uske paas thi ("Returned to stock (<naam> deactivated)" + purana "Assigned to <naam>").
- Uske saare sessions turant khatam (login nahi kar paata).

**Wapas activate karne par (apne aap):**
- Jo cheezein uski deactivation ki wajah se stock me gayi thi aur **abhi tak stock me hi padi hain**, wo seedha uske naam wapas chali jaati hain, aur stock se minus ho jaati hain.
- Beech me agar koi asset **kisi aur ko de diya gaya**, to wo usi ke paas rahega — wapas nahi cheena jaata.
- Software seat tabhi wapas milti hai jab us licence me abhi bhi jagah ho. Jagah na ho to wo seat history me hi rehti hai.
- History me dono line aati hain: "Returned to stock (<naam> deactivated)" aur "Given back to <naam> (switched on again)".

**Manager demote ya deactivate hone par (kaam admin ko):**
- Jo log us manager ko "Reports to" karte the, un sab ka manager **null** ho jaata hai (yaani seedha admin handle karega).
- Us manager ke paas jo **open requests** (In review / Awaiting stock) thi, wo bhi admin ke paas chali jaati hain ("With admin"), timeline me note ke saath.
- Ab demote **block nahi hota** — admin kisi ko bhi promote/demote kar sakta hai; kaam kabhi bina reviewer ke nahi chhootta.

**Koi manager na ho / employee ka manager set na ho:**
- Employee ki request "Submitted (With admin)" pe aati hai, aur **admin use seedha handle** kar sakta hai (stock se assign, asset manager se maangna, ya reject) — kisi manager ko bheje bina. Jiske paas `requests.review` permission ho wo bhi kar sakta hai.
- Manager ko bhejna phir bhi chalta hai (agar manager maujood ho), par ab wo zaroori nahi.

---

## Complaint ka repair flow (technician)

Complaint aane ke baad admin (ya jise `complaints.assign` di ho) decide karta hai ki **kaun theek karega**:

```
                        Complaint (Open)
                               |
                   "Kaun theek karega?"
                               |
            +------------------+------------------+
            |                                     |
   Andar ka banda                         Bahar ka technician
   (in-house)                                     |
            |                            Asset warranty me hai?
            |                                     |
            |                      +--------------+--------------+
            |                      |                             |
            |                 HAAN: warranty              NAHI: warranty khatam
            |                      |                             |
            |              Brand ka apna service          +------+------+
            |              (company technician)           |             |
            |              brand ke hisaab se          Authorised    Local
            |              suggest hota hai             centre        shop
            |                      |                      |             |
            +----------------------+----------------------+-------------+
                                   |
                         Complaint -> In progress
                      (timeline me likha jaata hai)
                                   |
                       theek hone par: Resolved (note ke saath)
                                   |
                     employee confirm kare -> Closed
```

**Rules:**
- Warranty me hai to hi **brand service** chun sakte ho. Warranty khatam ho gayi to server mana kar deta hai ("Pick an authorised centre or a local shop").
- Technician list **Technicians** page pe hai (naam, phone, kis brand ka service, shop/company). Phone pe click karke call ho jaata hai.
- Brand service wale technician ko asset ke **brand** ke hisaab se upar dikhaya jaata hai.
- Kisi aur ko bhi de sakte ho baad me — "Hand it to someone else". Dono baatein timeline me aati hain.
- Jo technician kisi complaint pe laga hai use delete nahi kar sakte, sirf **Inactive** kar sakte ho.

**Permissions:** `complaints.assign` (kaun theek karega ye decide karna), `technicians.view` (list + phone dekhna), `technicians.manage` (list me add/edit). Admin ke paas teeno hain. Technician role ko `technicians.view` + `complaints.view_all` milta hai, asset manager ko `technicians.view`. Bahar ke kisi bande ko bhi sirf `technicians.manage` de sakte ho taaki wo phone numbers maintain kare.

---

## Notifications (bell)

Top bar me **bell** hai. Unread count uspe dikhta hai, click karne pe list khulti hai, aur kisi line pe click karne se wahi request/complaint khul jaati hai aur wo read ho jaati hai. "Mark all read" bhi hai. Har 1 minute me aur tab wapas kholne par apne aap refresh hota hai.

**Kisko kab milta hai:**

| Kya hua | Kisko jaata hai |
| --- | --- |
| Employee ne request raise ki | Jinke paas `requests.route` hai (admin) |
| Manager ne apni request raise ki | Admin — "ye aapke paas hai" |
| Admin ne request manager ko bheji | Us manager ko |
| Manager ne stock maanga | Jinke paas `requests.restock` hai (asset manager, admin) |
| Sab items hand over ho gaye | Jisne request ki thi |
| Request reject hui | Jisne request ki thi, reason ke saath |
| Complaint raise hui | Jinke paas `complaints.manage` hai + uske manager ko |
| Complaint repair pe bheji | Jisne complaint ki + in-house fixer ko |
| Complaint resolve hui | Jisne complaint ki, note ke saath |
| Complaint reopen hui | `complaints.manage` wale + jo usko fix kar raha tha |

**Rules:**
- Jo kaam khud karta hai use uska notification nahi jaata.
- "Kiske paas kaunsi permission hai" ye role defaults + user-wise grant/revoke se nikalta hai, yaani permission dete hi wo notifications bhi paane lagta hai.
- Notification likhne me kuch gadbad ho to asli kaam (request/complaint) phir bhi ho jaata hai — error sirf log hota hai.
- Abhi sirf **in-app** hai. Email/WhatsApp baad me.

### Menu ke counts

Sidebar me menu item ke aage number aata hai. Do tarah ke hain:

**1. "Naya, abhi dekha nahi" (bell jaisa) — Complaints aur Requests**

Ye aapke **unread notifications** ka number hai. Jaise hi aap wo complaint ya request **khologe**, uska notification read ho jaayega aur number gir jaayega — chahe aap bell se kholo ya list se. Bell me "Mark all read" dabaane se bhi ye 0 ho jaata hai.

**2. "Aap pe atka kaam" (queue) — Approvals, To review, Inventory**

| Menu | Number kya batata hai | Kisko |
| --- | --- | --- |
| Approvals | Jo requests abhi admin ke paas hain (manager nahi chuna, ya manager ki apni request) | `requests.route` walon ko |
| To review | Jo requests aapko bheji gayi hain aur abhi "In review" hain | Manager ko |
| Inventory | Kitni lines stock ka wait kar rahi hain | `requests.restock` / `inventory.view` walon ko |

Ye sirf dekhne se nahi girte — kaam karne se girte hain (manager chun diya, stock de diya).

**Kab refresh hota hai:** koi bhi cheez save karte hi (status badla, assign kiya, kuch bhi), aur jab bhi aap koi page kholte ho. Ek hi chhote call (`/api/counts`) se aata hai — sirf 5 number, 1 minute cache ke saath, aur kuch badalte hi cache apne aap saaf.

---

## Switch account (ek device, kai accounts)

Account menu (sidebar ke neeche) me ab **doosre accounts** bhi dikhte hain jo isi browser me sign in hain, aur **"Add another account"** link hai.

```
  Account menu
      |
      +-- Asha Admin (abhi active)
      +-- Manoj Manager   <- click karo, turant switch
      +-- Esha Employee   <- click karo, turant switch
      +-- + Add another account  -> login page, password daalo
      +-- Sign out
```

- **Add another account:** login page khulta hai (`/login?add=1`). Jis account me aap pehle se ho wo sign out nahi hota — dono saath rehte hain.
- **Switch:** doosre account pe click karte hi bina password ke switch ho jaata hai. Page poora reload hota hai, **jaan-boojh kar** — taaki pichle account ka koi data (list, count, notification) screen pe na bach jaye.
- **Ek device pe zyada se zyada 5 accounts.**
- **Sign out sab accounts ko sign out kar deta hai** (Gmail jaisa), sirf active wale ko nahi.
- Har account ka apna sab kuch alag rehta hai: permissions, menu, counts, bell, sab active account ke hisaab se.

Ye `better-auth` ke **multi-session** plugin se chalta hai. Har account ka apna session cookie hota hai; switch karne pe bas active cookie badalti hai, password dobara nahi poochha jaata.

