# 12 — Jab kuch toote (debugging guide)

## Pehle ye 3 cheezein check karo

```
 1. Backend zinda hai?      curl http://localhost:3000/api/health
 2. Frontend proxy theek?   browser: http://localhost:5173/api/health
 3. Terminal me error?      backend wala terminal padho — 90% jawab wahin hai
```

---

## Common problems

### `Cannot find module '...generated/prisma/internal/class.js'`
```
 Kisi ne akela "prisma generate" chalaya --> .js files udd gayi --> crash
```
**Ilaaj:** `cd backend && npm run db:generate`. Aage se `npm run dev` (dev.mjs) ye khud theek kar dega.

### `db:deploy` fail: `index "asset_productId_status_idx" does not exist` (ya `relation "asset" does not exist`)
```
 Fresh DB --> migrations naam ke order me --> 20261130124219_y pehle chalti hai
          --> wo index drop karti hai jo 20261202... me banta hai --> fail
```
**Ilaaj (abhi ke liye, sirf local):** `npx prisma migrate resolve --applied 20261130124219_y`, phir `npm run db:deploy`,
phir index haath se drop: `DROP INDEX IF EXISTS "asset_productId_status_idx";` (Prisma Studio / psql).
**Asli ilaaj:** migration ko naye (sabse last) timestamp pe `DROP INDEX IF EXISTS` ke saath — file 16 S7.

### Requests / Setup page pe error, baaki chal raha
Migration nahi chali. `cd backend && npx prisma migrate status` → "pending" dikhe to `npm run db:deploy`.

### "Can't reach the server. Make sure the backend is running"
Backend band hai ya `BACKEND_URL` galat. Terminal 1 dekho.

### `/api/health` me `"cache": { "enabled": false }`
- `.env` me Redis vars nahi, **ya**
- Production pe: Vercel env me Upstash vars nahi / redeploy nahi kiya (local `npm run dev` `.env` badalte hi khud restart karta hai)

### `"cache": { "ok": false, "error": "The client is offline" }`
Redis tak nahi pahunch pa rahe. Docker wala: `docker ps` me `assets-redis` hai? Docker Desktop chalu hai? App fir bhi chalega (Postgres se).

### Deactivate dabaya → 503 "Can't reach Redis right now"
Jaan-boojh ke hai: Redis tak pahunch nahi to session khatam nahi ho sakte. Redis theek karo (`docker ps`, Upstash console), phir dobara.

### Role badla par user ko abhi bhi purana menu / purani permission
- Menu: frontend session 60s cache — page reload karo
- Backend bhi purana role maan raha: role badalte waqt Redis down tha → Redis me purani session copy. Us user ko Settings → Sign out karwao, ya `assets:auth:*` keys saaf (file 16 S13)

### Login ke baad wapas /login pe aa jaata hai
- Cookie set nahi hui: `BETTER_AUTH_URL` aur `CORS_ORIGIN` frontend ka URL hona chahiye
- App ko usi URL se kholo jo `CORS_ORIGIN` me hai (`localhost` vs `127.0.0.1` alag hain)

### "Your account is deactivated"
Admin ne deactivate kiya hai. Setup → Activate.

### Request bani par list me nahi dikhi
Har write `bump(REQUESTS)` karta hai, to turant aana chahiye (TTL 10 min sirf safety net). Frontend list 30s fresh rehti hai — page refresh karo.
Phir bhi na aaye: `docker exec assets-redis redis-cli --scan --pattern "assets:requests:*"` dekho, `INCR assets:tag:requests` se sab stale karo, aur bug report karo.

### Sidebar ke neeche gap / edge dikhta hai
Fix ho chuka (`100dvh`). Phir bhi dikhe to hard refresh (Ctrl+Shift+R).

### Assign / restock pe "Transaction already closed" / timeout
Bahut saare units ek saath (jaise 50 serials) → ek transaction me ~200 queries → Prisma ka 5s limit. Chhote batch me karo. File 16 B6.

### Production me purana UI dikh raha (PWA)
Service worker purana shell de raha. Ek baar refresh karo (naya SW activate hota hai). Zid kare to DevTools → Application → Service Workers → Unregister.

---

## Error ka safar padhna seekho

```
 Screen pe:  "Validation failed: quantity must be a whole number from 1 to 50"
                 |                    |
                 |                    +-- details[]  (kya galat tha)
                 +-- message (kis type ki galti)

 DevTools -> Network -> request pe click -> Response:
 { "error": { "message": "Validation failed", "details": ["quantity must..."] } }

 Status 400 = tumhara input · 401 = login · 403 = permission · 404 = nahi mila · 500 = backend ka bug (terminal dekho)
```

## Useful commands

```
 npx prisma migrate status                      # DB up to date?
 npm run db:studio                              # DB browser me
 docker exec assets-redis redis-cli --scan --pattern "assets:*"   # cache keys
 docker exec assets-redis redis-cli flushdb     # poora local cache saaf
 curl http://localhost:3000/api/health          # backend + cache status
```

Aage → [13 — Aage kya](13-aage-kya.md)
