import { createClient } from "redis";
import { Redis as UpstashRedis } from "@upstash/redis";
import { env, isDev } from "../config/env.js";



























const PREFIX = "assets:";


export const TAG = Object.freeze({
  CATALOG: "catalog", 
  ROLES: "roles",
  USERS: "users", 
  REQUESTS: "requests", 
  INVENTORY: "inventory", 
  COMPLAINTS: "complaints", 
  PERMISSIONS: "permissions", 
  REPAIR: "repair", 
  WORK_ORDERS: "work-orders", 
  NOTIFICATIONS: "notifications", 
  TEAM_INVITES: "team-invites", 
  BILLS: "bills", 
});




function tcpDriver(url) {
  let warned = false;
  const client = createClient({
    url,
    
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
  
  const client = new UpstashRedis({ url, token, automaticDeserialization: false });
  console.log(`[cache] Upstash Redis (REST) at ${new URL(url).hostname}`);
  return {
    name: "upstash",
    ready: Promise.resolve(true), 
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


const trace = (what, key) => isDev && console.log(`[cache] ${what} ${key}`);



const tagKey = (tag) => `${PREFIX}tag:${tag}`;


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
    
  }
  
  return JSON.parse(JSON.stringify(value));
}


export async function bump(...tags) {
  if (!driver || tags.length === 0) return;
  try {
    await Promise.all(tags.map((t) => driver.incr(tagKey(t))));
    trace("BUMP", tags.join(", "));
  } catch {
    
  }
}





driver?.ready.then((ok) => ok && bump(TAG.ROLES, TAG.CATALOG));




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
          
        }
      },
      async delete(key) {
        try {
          await driver.del([`${PREFIX}auth:${key}`]);
        } catch {
          
        }
      },
      
      
      
      async increment(key, ttl) {
        const k = `${PREFIX}auth:rl:${key}`;
        try {
          const count = Number(await driver.incr(k));
          if (count === 1) await driver.expire(k, Math.max(1, Math.ceil(ttl)));
          return count;
        } catch {
          return 0; 
        }
      },
    }
  : undefined;


export async function flushLocalCache() {
  if (driver?.flush) await driver.flush();
}


export async function cacheStatus() {
  if (!driver) return { enabled: false, driver: null, ok: false };
  try {
    const ping = await Promise.race([driver.ping(), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 1500))]);
    return { enabled: true, driver: driver.name, ok: ping === "PONG" };
  } catch (err) {
    return { enabled: true, driver: driver.name, ok: false, error: err.message };
  }
}
