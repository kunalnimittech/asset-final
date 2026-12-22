# 08 — Redis cache (reads Redis se, likhna Postgres me)

**Rule #1:** Postgres sach hai. Redis copy hai. Redis gaya to app chalta rahega — bas Postgres se padhega.

Teen kaam Redis karta hai:
1. **Read cache** — lists, detail pages, stock: sab Redis se
2. **Sessions** — har API call pe "kaun login hai?" ab Redis se (pehle har baar Postgres query)
3. **Rate limit** — login try ke counters (`assets:auth:rl:*`), better-auth production me use karta hai

---

## 1. Read cache: TAGS wala system

Pehle problem: har write ke baad yaad rakhna padta tha kaunsi keys delete karni hain. Bhool gaye = purana data (jaise user ka naam badla, par request list me purana naam).

Ab har cached read bolta hai **kis data pe depend karta hai** (tags), aur har write bolta hai **kya badla**:

```
 READ:   cached("requests:list:all", 600, load, { tags: [REQUESTS, USERS] })
 WRITE:  await bump(REQUESTS)
```

Andar kya hota hai:

```
 Redis:  assets:tag:requests = 7      assets:tag:users = 3

 key ban'ti hai:  assets:requests:list:all@requests.7,users.3
                                                 ^ version tag ka

 bump(REQUESTS)  -> assets:tag:requests = 8
 agla read key:   assets:requests:list:all@requests.8,users.3   <- nayi key -> MISS -> Postgres -> fresh
 purani key (...requests.7...) koi nahi padhega, TTL pe khud mar jaayegi
```

Ek `bump` = us tag pe depend karne wali **saari** keys ek saath stale. Bhoolne ka chance khatam.

### Tags

| Tag | Kab bump hota hai |
|---|---|
| `catalog` | products/categories badle |
| `roles` | roles badle |
| `users` | user banaya/edit/deactivate/delete, **profile edit (better-auth hook)**, signup |
| `requests` | request raise, route, assign, ask-stock, restock, reject |
| `inventory` | laptop assign/return, seat diya/wapas, stock add |

### Kya cache hota hai (sab reads)

| Key | Tags |
|---|---|
| products | catalog |
| roles | roles |
| users list (Setup), people list | users |
| requests: all / meri / mujhe review ke liye | requests, users |
| request detail (stock count ke saath) | requests, users, inventory |
| asset manager queue | requests, users, inventory |
| hardware: sab / mera | inventory (+users) |
| licences, meri software | inventory (+users) |
| stock levels | inventory, requests, catalog |

TTL 10 min (safety net) — products aur roles 1 ghanta. Asli freshness tags se aati hai. Prices/licence key cache ke **baad** har user ke liye hataye jaate hain, to ek hi cached copy sabke kaam aati hai.

---

## 2. Sessions in Redis

```
 login --> better-auth --> session Redis me (assets:auth:<token>) + Postgres me bhi
 har API call --> getSession --> Redis HIT (Postgres ko chhuta bhi nahi)
 Redis me nahi mila / Redis down --> Postgres se (storeSessionInDatabase: true)
```

Session ke andar user ki copy hoti hai (role, status). Isliye:
- **Role badla** → `refreshUserSessions()` Redis wali copy turant update → agla click naye role se
- **Deactivate** → `deleteUserSessions()` Redis + Postgres dono se session hata deta hai
- **Redis down ho aur deactivate karo** → app mana kar deta hai (503 "try again") — warna Redis wapas aane pe purana session zinda ho sakta tha

---

## 3. Rate limit

```
 login try --> sessionStore.increment("assets:auth:rl:<key>", window)
                 INCR, pehli baar EXPIRE window
                 count > limit --> 429
 Redis down --> 0 return --> request jaane do  (fail-open: lock-out se behtar, par limit band)
```

## Redis down ho to kya (summary)

| Kaam | Redis down |
|---|---|
| Read cache | Postgres se padho (dheema, par chalega) |
| Sessions | Postgres copy se (config ke hisaab se — verify karna hai, file 16 S10) |
| Rate limit | Band (fail-open) |
| Deactivate | 503, mana (jaan-boojh ke) |
| Role change / delete | Chal jaata hai, par Redis wali session copy purani reh sakti hai (**gap**, file 16 S13) |

Upstash dheema ho (down nahi) to koi timeout nahi — har call utni dheemi (file 16 S14).
Ek bump se kitna kuch stale hota hai (stampede) → file 16 B3.

## Connect

```
 REDIS_URL=redis://localhost:6379        local Docker (abhi yahi)
 UPSTASH_REDIS_REST_URL + _TOKEN         production (Vercel env)
```

## Dekhna ho ki chal raha hai

Backend terminal (dev):
```
 [cache] MISS assets:requests:list:all@requests.3,users.1
 [cache] HIT  assets:requests:list:all@requests.3,users.1
 [cache] BUMP requests
```
`GET /api/health` → `"cache": { "enabled": true, "driver": "redis", "ok": true }`
Keys: `docker exec assets-redis redis-cli --scan --pattern "assets:*"`

`npm run dev:seed -- --reset` local Redis bhi saaf karta hai (purane sessions/lists na bachein).

> **Jargon — Cache invalidation:** "computer science ki do mushkil cheezein: cache invalidation aur naming."
> Tags isi ka simple ilaaj hain: delete mat karo, version badha do.

Aage → [09 — Frontend andar se](09-frontend-andar-se.md)
