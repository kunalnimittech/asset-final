# 18 — Complaints (shikayat) + photo/video upload

Employee apne laptop ya software ki problem report karta hai, photo/video ke saath. Manager apni team ki dekhta hai, Admin sab dekhta hai aur status aage badhata hai. Technician assign karna baad mein aayega.

## Kaun kya kar sakta hai

| Role | Complaint daale | Kya dekhe | Kya badle |
| --- | --- | --- | --- |
| Employee | Haan | Sirf apni | Resolved ke baad: "fixed, close" ya "reopen"; Open rehte apni photo hata sake |
| Manager | Haan (apni) | Apni + jo usko report karte hain unki | Apni wali pe employee jaisa; team ki sirf dekhna |
| Admin | Haan | Sab | Status, priority, "kya kiya" note, photo hata sake |
| Baaki roles | — | Menu mein nahi | — |

Kisi aur ki complaint kholo toh **"not found"** aata hai (403 nahi — taaki pata bhi na chale ki hai).

## Status flow

```
  Employee raise karta hai
          |
          v
       [Open] --admin--> [In progress] --admin + note--> [Resolved]
          ^                                                  |
          |                                  +---------------+---------------+
          |                                  |                               |
          +---- employee: "Not fixed" -------+                  employee: "It's fixed"
                (Resolved ya Closed se)                                      |
                                                                             v
                                                                         [Closed]
```

Admin chahe toh koi bhi status seedha chun sakta hai. **Resolved** ke liye note zaroori hai.

## Upload ka system design

```
 Browser                       Backend (Express)                     ImageKit            Postgres
 -------                       -----------------                     --------            --------
 1. POST /api/complaints  ---> complaint banao (CMP-00001) ------------------------->  complaint row
    (JSON: kind, item,
     title, detail, priority)
                         <---  { id, complaintNo }

 2. Har file ke liye ALAG request:
    POST /api/complaints/:id/attachments  (multipart, field "file")
          |
          v
    requireAuth -> requireRole -> multer (memory, 1 file, max 4 MB, sirf photo/video)
          |
          v
    service: kya ye person upload kar sakta hai? closed to nahi? 6 se kam?
          |
          v
    uploadFile() ---- REST: upload.imagekit.io (private key, Basic auth) --->  file save
          |                                                                      |
          |  <------------------- { url, fileId, filePath, thumbnailUrl } -------+
          v
    complaint_attachment row (url + fileId) + timeline "Photo added" ------------------> save
          |
          +-- DB fail hua? --> ImageKit se file wapas delete (koi orphan nahi)
```

**Ek file = ek request kyun?** Vercel serverless function **4.5 MB** se bada request body mana kar deta hai. Isliye max 4 MB per file (`UPLOAD_MAX_MB`), aur files ek-ek karke jaati hain — browser mein har file ka progress bar dikhta hai.

**ImageKit folder structure** (jaisa aapne bola: employee / asset):

```
/nimittech-assets/                      <- IMAGEKIT_FOLDER
   complaints/
      esha-sharma/                      <- employee ka naam (slug)
         ast-00012-dell-latitude-5440/  <- asset no + product (slug)
            CMP-00003-1.jpg
            CMP-00003-2.mp4
         microsoft-microsoft-365/       <- software
         other/                         <- "Other" (wifi, printer...)
```

Har file pe tags bhi lagte hain: `CMP-00003`, `hardware`/`software` — ImageKit dashboard mein search ke liye.

**Delete:** photo hatao → pehle ImageKit se delete (`fileId` se), phir Postgres row.

**Thumbnail:** list/detail mein `url?tr=w-480` — ImageKit chhoti copy khud bana deta hai, poori photo download nahi hoti.

## Database (3 nayi tables)

```
 user 1---* complaint *---0..1 asset
                |     *---0..1 license_seat
                |
                +--1---* complaint_attachment   (url, fileId, filePath, fileType, size, name)
                +--1---* complaint_timeline     (event, kisne, kab)
```

- `complaint.itemLabel` = item ka naam us waqt ka copy ("AST-00012 · Dell Latitude 5440"), taaki laptop kisi aur ko chala jaaye tab bhi complaint sahi padhe.
- Complaint wala user **delete nahi** ho sakta — sirf deactivate (requests jaisa).
- Migration: `20261207060710_complaints`.

## Cache (Redis)

Naya tag `COMPLAINTS`. Har write (`create`, upload, delete, status) pe `bump(COMPLAINTS)`.

| Key | Kiske liye |
| --- | --- |
| `complaints:list:all` | Admin |
| `complaints:list:manager:<id>` | Manager (apni + team) |
| `complaints:list:user:<id>` | Employee |
| `complaints:detail:<id>` | Detail page |
| `complaints:items:<userId>` | Form ka "kaunsa laptop?" dropdown (tag `INVENTORY`) |

## API

| Method | Path | Kaun |
| --- | --- | --- |
| GET | `/api/complaints` | admin, manager, employee (role ke hisaab se list) |
| GET | `/api/complaints/my-items` | apne laptops + software seats |
| POST | `/api/complaints` | raise |
| GET | `/api/complaints/:id` | detail + `can` (kya kar sakte ho) |
| PATCH | `/api/complaints/:id` | admin: status/priority/note · raiser: close/reopen |
| POST | `/api/complaints/:id/attachments` | raiser ya admin, multipart `file` |
| DELETE | `/api/complaints/:id/attachments/:attachmentId` | admin, ya raiser jab tak Open |

## Setup (env)

`backend/.env` (aur Vercel env):

```
IMAGEKIT_PUBLIC_KEY=public_...
IMAGEKIT_PRIVATE_KEY=private_...      # sirf server pe, kabhi frontend mein nahi
IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/<your_id>
IMAGEKIT_FOLDER=nimittech-assets
UPLOAD_MAX_MB=4
```

Keys na hon toh complaints chalti hain, bas photo upload button nahi dikhta (server 503 deta hai).

## Files

| File | Kaam |
| --- | --- |
| `backend/src/lib/imagekit.js` | ImageKit upload + delete (REST, koi SDK nahi), folder/slug |
| `backend/src/middleware/upload.js` | multer: memory, 1 file, size + type check |
| `backend/src/modules/complaints/` | service + routes |
| `frontend/src/routes/_authed/complaints/` | list, new, detail pages |
| `frontend/src/features/complaints/` | MediaPicker (preview + progress) + CSS |
| `frontend/src/lib/api.js` | `uploadFile()` — XHR, progress ke saath |

## Baad mein (abhi nahi)

- Technician assign karna (flow aap batayenge)
- Notification (email) jab complaint aaye / resolve ho
- 4 MB se badi video: browser se seedha ImageKit pe upload (server sirf signature de), Vercel limit bypass
- Photos private (signed URLs) — abhi ImageKit link jiske paas ho woh dekh sakta hai
