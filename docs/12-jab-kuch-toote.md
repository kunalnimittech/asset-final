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

### Requests / Setup page pe error, baaki chal raha
Migration nahi chali. `cd backend && npx prisma migrate status` → "pending" dikhe to `npm run db:deploy`.

### "Can't reach the server. Make sure the backend is running"
Backend band hai ya `BACKEND_URL` galat. Terminal 1 dekho.

### `/api/health` me `"cache": { "enabled": false }`
- `.env` me Redis vars nahi, **ya**
- `.env` baad me badla aur server restart nahi kiya → Ctrl+C, `npm run dev`

### `"cache": { "ok": false, "error": "The client is offline" }`
Redis tak nahi pahunch pa rahe. Docker wala: `docker ps` me `assets-redis` hai? Docker Desktop chalu hai? App fir bhi chalega (Postgres se).

### Login ke baad wapas /login pe aa jaata hai
- Cookie set nahi hui: `BETTER_AUTH_URL` aur `CORS_ORIGIN` frontend ka URL hona chahiye
- App ko usi URL se kholo jo `CORS_ORIGIN` me hai (`localhost` vs `127.0.0.1` alag hain)

### "Your account is deactivated"
Admin ne deactivate kiya hai. Setup → Activate.

### Request bani par list me nahi dikhi
Max 2 min (cache TTL). Par create pe invalidate hota hai, to turant aana chahiye. Na aaye to: Redis me `assets:requests:*` keys delete karo aur bug report karo.

### Sidebar ke neeche gap / edge dikhta hai
Fix ho chuka (`100dvh`). Phir bhi dikhe to hard refresh (Ctrl+Shift+R).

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
