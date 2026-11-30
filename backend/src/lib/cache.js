import { createClient } from "redis";
import { Redis as UpstashRedis } from "@upstash/redis";
import { env, isDev } from "../config/env.js";

// Redis read cache. Postgres stays the source of truth: the cache only keeps
// copies of lists that are read often and change rarely (the catalog, roles,
// the users list, request lists). Every write that changes one of them
// deletes its key, so the next read rebuilds it.
//
// Two ways to connect (set one in .env):
//   REDIS_URL=redis://localhost:6379           local Redis (Docker), or any
//   REDIS_URL=rediss://default:pw@host:6379    Upstash / Redis Cloud over TCP
//   UPSTASH_REDIS_REST_URL + _TOKEN            Upstash over HTTPS (serverless-friendly)
// Neither set: the cache is off and every read goes straight to Postgres.
// Redis down: reads fall back to Postgres; the app never fails because of it.

const PREFIX = "assets:";

/** Keys used across the app, in one place so writes can clear the right ones. */
export const keys = {
  products: () => `${PREFIX}products:v2`, // v2: hardware + software, with category kind
  roles: () => `${PREFIX}roles`,
  users: () => `${PREFIX}users`,
  // Bump the version when the cached shape changes, so old copies are never served.
  myRequests: (userId) => `${PREFIX}requests:v2:user:${userId}`,
  allRequests: () => `${PREFIX}requests:v2:all`,
  allHardware: () => `${PREFIX}hardware:all`,
  licenses: () => `${PREFIX}licenses`,
};

// One small interface over both clients: get / set / del / ping.
function tcpDriver(url) {
  let warned = false;
  const client = createClient({
    url,
    // Fail fast while disconnected instead of queueing, so reads fall back to Postgres.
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
  client.connect().catch(() => {}); // errors are reported by the handler above
  return {
    name: "redis",
    get: async (key) => {
      const raw = await client.get(key);
      return raw === null ? null : JSON.parse(raw);
    },
    set: (key, value, ttl) => client.set(key, JSON.stringify(value), { EX: ttl }),
    del: (keyList) => client.del(keyList),
    ping: () => client.ping(),
  };
}

function upstashDriver(url, token) {
  const client = new UpstashRedis({ url, token });
  console.log(`[cache] Upstash Redis (REST) at ${new URL(url).hostname}`);
  return {
    name: "upstash",
    get: (key) => client.get(key),
    // JSON round trip so Dates/Decimals are stored as the API sends them.
    set: (key, value, ttl) => client.set(key, JSON.parse(JSON.stringify(value)), { ex: ttl }),
    del: (keyList) => client.del(...keyList),
    ping: () => client.ping(),
  };
}

const driver = env.redis.tcpUrl
  ? tcpDriver(env.redis.tcpUrl)
  : env.redis.url && env.redis.token
    ? upstashDriver(env.redis.url, env.redis.token)
    : null;

if (!driver) console.log("[cache] Redis not configured — reading straight from Postgres");

// In development, log each cache read so you can see Redis working.
const trace = (what, key) => isDev && console.log(`[cache] ${what} ${key}`);

/**
 * Read `key` from Redis, or run `load`, store its result for `ttl` seconds
 * and return it. If Redis is off or down, it just runs `load`.
 */
export async function cached(key, ttl, load) {
  if (!driver) return load();
  try {
    const hit = await driver.get(key);
    if (hit !== null && hit !== undefined) {
      trace("HIT ", key);
      return hit;
    }
  } catch {
    return load();
  }
  trace("MISS", key);
  const value = await load();
  try {
    await driver.set(key, value, ttl);
  } catch {
    // Not cached this time; the next read tries again.
  }
  return value;
}

/** Forget one or more keys after a write. Never throws. */
export async function invalidate(...keyList) {
  if (!driver || keyList.length === 0) return;
  try {
    await driver.del(keyList);
    trace("CLEAR", keyList.join(", "));
  } catch {
    // Keys expire on their own (short TTLs), so a missed delete heals itself.
  }
}

/** For /api/health: is the cache configured, and does Redis answer? */
export async function cacheStatus() {
  if (!driver) return { enabled: false, driver: null, ok: false };
  try {
    const ping = await Promise.race([driver.ping(), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 1500))]);
    return { enabled: true, driver: driver.name, ok: ping === "PONG" };
  } catch (err) {
    return { enabled: true, driver: driver.name, ok: false, error: err.message };
  }
}
