# 03 — Login aur session (better-auth)

Login ka saara kaam **better-auth** library karti hai. Hum bas usko config dete hain (`backend/src/lib/auth.js`).

---

## Email + password se login

```
 [Login page]  email + password
      |
      |  authClient.signIn.email(...)      (frontend/src/lib/auth-client.js)
      v
 POST /api/auth/sign-in/email
      |
      v
 [better-auth]
      |-- rate limit: Redis counter (bahut galat try = 429; Redis down = limit band)
      |-- user dhoondo (table: user)
      |-- password hash match? (table: account.password)
      |-- databaseHooks.session.create.before  <-- HAMARA CHECK
      |       user.status == "Active" ?  nahi to --> 403 "Your account is deactivated"
      |-- session row banao (table: session, token)
      |-- + Redis me copy: assets:auth:<token>  (user ki copy ke saath: role, status)
      v
 Set-Cookie: better-auth.session_token=xyz   (httpOnly, browser JS isse padh nahi sakta)
      |
      v
 Frontend: sessionQuery dobara fetch --> navigate("/dashboard")
```

## Har page load pe "tum kaun ho?"

```
 Page khula (/requests)
      |
 _authed.jsx  beforeLoad
      |-- getSessionSafe()  --> GET /api/auth/get-session  (cookie ke saath)
      |        |                  backend: Redis se session (HIT) / nahi mila to Postgres
      |        |
      |        +-- null?  --> redirect /login?redirect=/requests
      |        +-- user?  --> context.user = { id, name, role, status, ... }
      v
 Page render. Har API call pe backend fir se check karta hai (requireAuth) — Redis se, Postgres ko chhue bina.
```

**React Query** session ko 60 second yaad rakhta hai (`staleTime: 60_000`), to har click pe naya call nahi jaata.

---

## Google / Microsoft / Zoho (SSO)

```
 [Continue with Google]
      |
      v
 /api/auth/sign-in/social  --> better-auth --> 302 redirect to accounts.google.com
      |
      v
 User Google pe "Allow" dabata hai
      |
      v
 Google --> /api/auth/callback/google?code=...
      |
      v
 better-auth: code ko token me badla, email nikala
      |-- same email ka user pehle se?  --> accountLinking: same account me jod do
      |-- naya? --> user bana do (role = employee, status = Active)
      |-- session.create.before hook (deactivated? to rok do)
      v
 Cookie set --> wapas app pe
```

- Zoho built-in nahi hai, isliye `genericOAuth` plugin se OpenID Connect ke through juda hai.
- Kaunsa button enable ho, wo `GET /api/auth-providers` batata hai (jis provider ka client id+secret `.env` me ho).
- SSO fail ho to URL me `?error=access_denied` jaisa aata hai → `sso-errors.js` usko insaan wali bhasha me badal deta hai.

---

## Deactivate karne pe kya hota hai? (do taale)

```
 Admin: Deactivate (Esha)
      |
      v
 user.service.update()
      |-- Redis configured hai par pahunch nahi rahe? --> 503 "try again" (warna Redis
      |      wala session zinda reh jaata)
      |-- user.status = "Inactive"
      |-- deleteUserSessions(Esha)  Redis + Postgres dono se   <-- TAALA 1: saare login khatam
      v
 Esha ka agla click:
      |-- get-session --> null --> /login pe bheji gayi
      |
 Esha dobara login try kare:
      |-- session.create.before hook --> 403 "Your account is deactivated"  <-- TAALA 2
      |
 Aur agar kahin purana session bacha ho:
      |-- requireAuth: user.status != Active --> 403                       <-- bonus taala
```

## Role badla to kya hota hai?

```
 Admin: Esha -> Manager
      |
 user.service.update
      |-- user.role = "manager"  (Postgres)
      |-- refreshUserSessions()  -> Redis wali session copy me naya role
      v
 Esha ka agla API call: backend naye role se check karta hai
 Esha ka menu: frontend session 60s cache -> max ~1 min me naya menu
```
**Gap (file 16, S13):** agar us waqt Redis pahunch se bahar tha, to Redis copy update nahi hoti aur
Redis wapas aane pe purana role dikhta hai (session expire hone tak). Deactivate me ye check hai, role change me nahi.

**Example:** Esha ne Google se login kiya tha. Admin ne deactivate kiya → Esha ka tab refresh hote hi login page. Google dabaye → "Your account is deactivated. Ask an admin to turn it back on."

---

## Sign out

`useSignOut()` → `authClient.signOut()` → session row delete → frontend me `session = null` set + baaki saari cached queries saaf (taaki agle user ko pichle ka data na dikhe) → `/login`.

> **Jargon — httpOnly cookie:** aisi cookie jo browser JS (`document.cookie`) nahi padh sakta.
> Koi XSS attack ho bhi jaaye to token chura nahi sakta.

> **Jargon — Session vs JWT:** Yahan **database session** hai: token ek random string hai,
> asli info `session` table me (aur fast copy Redis me). Fayda: delete kiya to turant logout. (JWT me ye mushkil hota.)

> **Jargon — Rate limit:** ek IP se ek minute me itne hi login try. Counter Redis me (`assets:auth:rl:*`).
> Better-auth production me khud on karta hai.

> **Jargon — Hash:** password kabhi seedha save nahi hota. Ek one-way formula se
> "kachra string" banta hai. Login pe wahi formula chala ke compare karte hain.

Aage → [04 — Roles (RBAC)](04-roles-rbac.md)
