# 08 — Redis cache (fast reads)

**Idea:** jo data baar-baar padha jaata hai par kam badalta hai, uski ek copy Redis (RAM wala store) me rakh do. Postgres se padhne se fast, aur DB pe load kam.

**Rule #1:** Postgres hi sach hai. Redis sirf copy hai. Redis gaya to app chalta rahega — bas thoda slow.

---

## Pattern: cache-aside (lazy loading)

```
                 cached(key, ttl, load)
                         |
                         v
                 Redis me key hai?
                  /              \
               HAAN              NAHI
                |                  |
           [HIT] wahi do      [MISS] load() --> Postgres
                                   |
                                   v
                         Redis me rakh do (ttl seconds ke liye)
                                   |
                                   v
                                wapas do
```

Code: `backend/src/lib/cache.js`

```js
const products = await cached(keys.products(), 600, () =>
  prisma.product.findMany({ ... })   // sirf MISS pe chalega
);
```

## Data badla to? → invalidation

```
 Admin ne user banaya
     |
     v
 prisma.user.create(...)        <-- pehle DB (sach)
     |
     v
 invalidate(keys.users())       <-- fir purani copy mitao
     |
     v
 agla GET /api/users  --> MISS --> DB se fresh --> fir se cache
```

---

## Kya cache hota hai

| Key | Kya | TTL | Kab mitti hai |
|---|---|---|---|
| `assets:products` | electronics catalog | 10 min | expire pe |
| `assets:roles` | roles list | 1 ghanta | expire pe |
| `assets:users` | Setup ki users list | 1 min | user add/edit/deactivate/delete |
| `assets:requests:v2:user:<id>` | ek employee ki requests | 2 min | wo banda nayi request banaye |
| `assets:requests:v2:all` | sabki requests | 2 min | koi bhi nayi request |

`v2` kyun? List ka shape badla tha (avatar, approver add hue). Version badal diya to purani shape wali copy kabhi serve nahi hogi. **Rule:** cache ki shape badlo to version bump karo.

**Kya cache NAHI hota:** login sessions (Postgres me hi), ek single request ka detail page, writes. Sessions DB me isliye ki deactivate pe `deleteMany` se turant logout ho.

---

## Do tarah se connect (`.env` me ek chuno)

```
 REDIS_URL=redis://localhost:6379        --> node-redis (TCP)   [local Docker]
 REDIS_URL=rediss://default:pw@host:6379 --> node-redis (TLS)   [Upstash TCP]
 UPSTASH_REDIS_REST_URL + _TOKEN         --> @upstash/redis (HTTPS) [serverless best]
 kuch nahi                               --> cache OFF, seedha Postgres
```
`REDIS_URL` set ho to wahi jeetta hai. Abhi tera `.env` → **Upstash REST**.

Local Docker wala:
```
 docker run -d --name assets-redis -p 127.0.0.1:6379:6379 redis:7-alpine
```

## Redis down ho gaya to?

```
 cached() --> Redis call fail
     |
     +--> chup-chaap load() --> Postgres --> user ko pata bhi nahi chalta
```
TCP client me `disableOfflineQueue: true` hai — matlab disconnected ho to command queue me atak ke wait nahi karta, turant fail → turant Postgres. Koi hang nahi.

---

## Kaise dekhu ki chal raha hai?

1. Backend start pe: `[cache] Upstash Redis (REST) at ...` ya `[cache] Redis connected (localhost)`
2. Dev terminal me har read: `[cache] MISS assets:products` → refresh → `[cache] HIT  assets:products`
3. `GET /api/health` → `"cache": { "enabled": true, "driver": "upstash", "ok": true }`
4. Docker wale me keys dekho: `docker exec assets-redis redis-cli --scan --pattern "assets:*"`

> **Jargon — TTL (Time To Live):** kitne second baad key apne aap gaayab. Agar kahin
> invalidate bhool gaye to bhi data zyada se zyada TTL jitna purana rahega. Safety net.

> **Jargon — REST vs TCP:** TCP = lagaataar khula connection (fast, par serverless me
> har function nayi connection kholta hai). REST = har command ek HTTPS call (serverless
> friendly). Isliye Vercel pe Upstash REST.

Aage → [09 — Frontend andar se](09-frontend-andar-se.md)
