import { createClient } from "redis";
import { Redis as UpstashRedis } from "@upstash/redis";
import { env, isDev } from "../config/env.js";

// Redis in front of Postgres for reads. Postgres stays the source of truth.
//
// Two things live here:
//
//  1. A read cache with TAGS. Every cached read says which data it depends on:
//
//       cached("requests:all", 300, load, { tags: [TAG.REQUESTS, TAG.USERS] })
//
//     and every write bumps the tags it changes:
//
//       await bump(TAG.REQUESTS)
//
//     Bumping a tag gives it a new version number, and the version is part of
//     every key that depends on it, so all of them go stale at once. Nothing
//     has to remember which keys to delete (that's where the old gaps were:
//     a renamed user stayed renamed-wrong in cached request lists, for one).
//     TTLs are only a safety net.
//
//  2. Session storage for better-auth (sessionStore), so the "who is signed
//     in?" check on every API call is a Redis read, not a Postgres query.
//
// Connect with one of (backend/.env):
//   REDIS_URL=redis://localhost:6379          local Docker, or rediss:// (Upstash TCP)
//   UPSTASH_REDIS_REST_URL + _TOKEN           Upstash over HTTPS (serverless)
// Neither set: no cache, everything reads Postgres. Redis down: same, quietly.

const PREFIX = "assets:";

/** The kinds of data a cached read can depend on. */
export const TAG = Object.freeze({
  CATALOG: "catalog", // categories, products
  ROLES: "roles",
  USERS: "users", // names, roles, status, managers (shown inside many lists)
  REQUESTS: "requests", // requests, their lines and timeline
  INVENTORY: "inventory", // hardware, licences, seats (stock)
  COMPLAINTS: "complaints", // complaints, their photos and timeline
  PERMISSIONS: "permissions", // one person's extra / removed permissions
  REPAIR: "repair", // the directory of people we call when something breaks
  WORK_ORDERS: "work-orders", // the jobs: who is fixing what, and how far along
  NOTIFICATIONS: "notifications", // the bell
  TEAM_INVITES: "team-invites", // a manager asking somebody to join their team
  BILLS: "bills", // what we owe the people who fixed things, and what we paid
});

// ---------------------------------------------------------------- drivers
// Both store plain strings; JSON is done here, so they behave the same.

function tcpDriver(url) {
  let warned = false;
  const client = createClient({
    url,
    // Fail fast while disconnected instead of queueing: reads fall back to Postgres.
    disableOfflineQueue: true,
    socket: { connectTimeout: 3000, reconnectStrategy: (tries) => Math.min(tries * 500, 10_000) },
  });
  client.on("error", (err) => {
    if (!warned) console.warn(`[cache] Redis error: ${err.message} — reading from Postgres until it's back`);
    warned = true;
  });
  client.on("ready", () => {
    warned = false;
    console.log(`[cache] Redis connected (${new URL(url).hostname})`);
  });
  const ready = client.connect().then(
    () => true,
    () => false,
  );
  return {
    name: "redis",
    ready,
    get: (key) => client.get(key),
    mget: (keyList) => client.mGet(keyList),
    set: (key, value, ttl) => (ttl ? client.set(key, value, { EX: ttl }) : client.set(key, value)),
    del: (keyList) => client.del(keyList),
    incr: (key) => client.incr(key),
    expire: (key, seconds) => client.expire(key, seconds),
    ping: () => client.ping(),
    flush: () => client.flushDb(),
  };
}

function upstashDriver(url, token) {
  // automaticDeserialization off: values come back exactly as stored (strings).
  const client = new UpstashRedis({ url, token, automaticDeserialization: false });
  console.log(`[cache] Upstash Redis (REST) at ${new URL(url).hostname}`);
  return {
    name: "upstash",
    ready: Promise.resolve(true), // HTTP: nothing to connect
    get: (key) => client.get(key),
    mget: (keyList) => client.mget(...keyList),
    set: (key, value, ttl) => (ttl ? client.set(key, value, { ex: ttl }) : client.set(key, value)),
    del: (keyList) => client.del(...keyList),
    incr: (key) => client.incr(key),
    expire: (key, seconds) => client.expire(key, seconds),
    ping: () => client.ping(),
  };
}

const driver = env.redis.tcpUrl
  ? tcpDriver(env.redis.tcpUrl)
  : env.redis.url && env.redis.token
    ? upstashDriver(env.redis.url, env.redis.token)
    : null;

if (!driver) console.log("[cache] Redis not configured — reading straight from Postgres");

export const cacheEnabled = Boolean(driver);

// In development, log cache traffic so you can see Redis working.
const trace = (what, key) => isDev && console.log(`[cache] ${what} ${key}`);

// ---------------------------------------------------------------- read cache

const tagKey = (tag) => `${PREFIX}tag:${tag}`;

/**
 * Read `key` from Redis, or run `load`, store the result for `ttl` seconds and
 * return it. `tags` = the data it depends on; bump() any of them and this key
 * is never served again.
 */
export async function cached(key, ttl, load, { tags = [] } = {}) {
  if (!driver) return load();
  let fullKey = PREFIX + key;
  try {
    if (tags.length) {
      const versions = await driver.mget(tags.map(tagKey));
      fullKey += `@${tags.map((t, i) => `${t}.${versions[i] ?? 0}`).join(",")}`;
    }
    const hit = await driver.get(fullKey);
    if (hit !== null && hit !== undefined) {
      trace("HIT ", fullKey);
      return JSON.parse(hit);
    }
  } catch {
    return load();
  }
  trace("MISS", fullKey);
  const value = await load();
  try {
    await driver.set(fullKey, JSON.stringify(value), ttl);
  } catch {
    // Not cached this time; the next read tries again.
  }
  // Same shape whether it came from Redis or Postgres (dates as strings, Decimals as strings).
  return JSON.parse(JSON.stringify(value));
}

/** After a write: everything cached under these tags is stale from now on. */
export async function bump(...tags) {
  if (!driver || tags.length === 0) return;
  try {
    await Promise.all(tags.map((t) => driver.incr(tagKey(t))));
    trace("BUMP", tags.join(", "));
  } catch {
    // Redis unreachable: its entries can't be read either, and TTLs end them.
  }
}

// Migrations write roles and catalog rows straight in SQL (e.g. the Manager
// role), so no app write bumps their tags, and their long TTLs would keep
// serving the old list. Every deploy runs migrations and then restarts the
// server, so a bump on start clears whatever a migration changed.
driver?.ready.then((ok) => ok && bump(TAG.ROLES, TAG.CATALOG));

// ---------------------------------------------------------------- sessions

/**
 * better-auth `secondaryStorage`. Sessions are also kept in Postgres
 * (storeSessionInDatabase), so if Redis is down or empty, sign-in still works
 * from the database: errors here become "not found", never a failed login.
 */
export const sessionStore = driver
  ? {
      async get(key) {
        try {
          return (await driver.get(`${PREFIX}auth:${key}`)) ?? null;
        } catch {
          return null;
        }
      },
      async set(key, value, ttl) {
        try {
          await driver.set(`${PREFIX}auth:${key}`, value, ttl);
        } catch {
          /* falls back to the database copy */
        }
      },
      async delete(key) {
        try {
          await driver.del([`${PREFIX}auth:${key}`]);
        } catch {
          /* see cacheStatus(): deactivation refuses to run while Redis is down */
        }
      },
      // Rate limiting (better-auth turns it on in production and keeps its
      // counters here): count one hit in a window of `ttl` seconds, return the
      // count so far. The first hit starts the window.
      async increment(key, ttl) {
        const k = `${PREFIX}auth:rl:${key}`;
        try {
          const count = Number(await driver.incr(k));
          if (count === 1) await driver.expire(k, Math.max(1, Math.ceil(ttl)));
          return count;
        } catch {
          return 0; // Redis down: let the request through rather than lock everyone out
        }
      },
    }
  : undefined;

/**
 * Local development only (dev:seed --reset): empty the local Redis, sessions
 * included, so nothing cached survives a wiped database. Only the local TCP
 * driver supports it; Upstash (production) never does.
 */
export async function flushLocalCache() {
  if (driver?.flush) await driver.flush();
}

/** For /api/health, and for writes that must reach Redis (ending sessions). */
export async function cacheStatus() {
  if (!driver) return { enabled: false, driver: null, ok: false };
  try {
    const ping = await Promise.race([driver.ping(), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 1500))]);
    return { enabled: true, driver: driver.name, ok: ping === "PONG" };
  } catch (err) {
    return { enabled: true, driver: driver.name, ok: false, error: err.message };
  }
}
