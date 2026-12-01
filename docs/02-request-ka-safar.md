# 02 — Ek request ka safar (browser se database tak)

Maan le tu **Requests** page kholta hai. Screen pe list aane tak kya-kya hota hai? Chal, ek request ke saath travel karte hain.

---

## Production (Vercel) pe

```
 [Browser]
    |  GET https://nimittech-assets.vercel.app/api/requests
    |  (cookie saath me jaati hai: better-auth.session_token=...)
    v
 [Frontend Vercel]
    |  vercel.json rewrite:  /api/:path*  -->  /api/proxy?__path=requests
    v
 [api/proxy.js]   (chhota Vercel Function)
    |  fetch( BACKEND_URL + "/api/requests" )
    |  headers + cookie copy karta hai, host/length hata deta hai
    v
 [Backend Vercel — Express app.js]
    |
    |-- cors()                 -> sirf allowed origins
    |-- /api/auth/*  ?  -----> better-auth handle karta (yahan nahi)
    |-- express.json()         -> body ko JSON me parse
    |-- routes/index.js        -> "/requests" --> request.routes.js
    v
 [request.routes.js]
    |-- requireAuth            -> cookie se session nikala (Redis, warna Postgres), req.user set
    |-- requireRole(...)       -> role allowed hai? (admin, employee, manager, procurer, asset_manager)
    |-- requestService.list(req.user)
    v
 [request.service.js]
    |-- cached("requests:list:all", 600s, load, { tags: [requests, users] })
    |        |                         |
    |        | HIT? Redis se lo        | MISS? Postgres se lo, Redis me rakho
    |-- prices hatao (agar role SEES_PRICES me nahi)
    v        v                         v
 [Redis]                          [Postgres]
    |
    v
 JSON wapas same raste se --> proxy --> browser --> React Query cache --> screen
```

Har hop pe kitne Redis round trips, kahan cold start → [15 — Flow 2](15-flows-stick-diagrams.md). Ye raasta kahan dheema/toot sakta hai → [16](16-bottlenecks-aur-spof.md) (B1, B2, S3, S4).

### Proxy kyun? Seedha backend ko call kyun nahi?

**Cookie ka chakkar.** Login cookie us domain ki hoti hai jahan browser baat karta hai.
- Agar browser seedha `backend.vercel.app` ko call kare → cookie "third-party" ban jaati hai → Safari/Chrome block kar dete hain → login toot jaata hai.
- Proxy se browser hamesha **frontend domain** se hi baat karta hai → cookie **first-party** → koi jhanjhat nahi, CORS bhi nahi.

```
 BINA proxy:   browser ---cookie?--X--> backend.vercel.app      (block ho sakta hai)
 PROXY ke saath: browser ---cookie---> frontend.vercel.app/api ---> backend   (smooth)
```

---

## Local (tere laptop pe)

Same cheez, bas proxy ka kaam **Vite dev server** karta hai (`vite.config.js` → `server.proxy`).

```
 [Browser localhost:5173]
        |  /api/requests
        v
 [Vite dev server :5173]  --proxy-->  [Express :3000]  --> Postgres / Redis
```

`BACKEND_URL` (frontend/.env) batata hai backend kahan hai. Default `http://localhost:3000`.

---

## Error aaye to kya hota hai?

Backend me kahin bhi `throw ApiError.forbidden()` kiya → Express 5 khud pakad ke `errorHandler` ko de deta hai:

```
 service throws ApiError(403, "You don't have permission")
        |
        v
 middleware/errorHandler.js
        |
        v
 HTTP 403  { "error": { "message": "...", "details": [...] } }
        |
        v
 frontend/src/lib/api.js  --> throw new Error(message + details)
        |
        v
 React Query  --> isError = true --> page pe laal box me message
```

**Example:** quantity 51 daali →
`400 { error: { message: "Validation failed", details: ["quantity must be a whole number from 1 to 50"] } }`
→ screen pe: *"Validation failed: quantity must be a whole number from 1 to 50"*

> **Jargon — Middleware:** Express me function jo request ko route tak pahunchne se pehle
> check/modify karta hai. Jaise security guard — pass dikhao (`requireAuth`), sahi floor ka pass hai? (`requireRole`).

> **Jargon — Status codes:** 200 OK · 201 Created · 400 tumhari galti (bad input) ·
> 401 login nahi · 403 login hai par permission nahi · 404 mila nahi · 409 conflict (email pehle se hai) · 500 server ki galti.

Aage → [03 — Login aur session](03-login-aur-session.md)
