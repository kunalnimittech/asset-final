import { prisma } from "./prisma-client.js";
import { TAG, cached } from "./cache.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES, USER_STATUS } from "../constants/roles.js";
import { EFFECT, PERMISSION_KEYS, roleDefaults } from "../constants/permissions.js";





const TTL = 600; 


const overridesFor = (userId) =>
  cached(
    `perms:user:${userId}`,
    TTL,
    () => prisma.userPermission.findMany({ where: { userId }, select: { permission: true, effect: true, expiresAt: true } }),
    { tags: [TAG.PERMISSIONS] },
  );

const live = (o, now = Date.now()) => !o.expiresAt || new Date(o.expiresAt).getTime() > now;


export function combine(role, overrides) {
  if (role === ROLES.ADMIN) return [...PERMISSION_KEYS];
  const set = new Set(roleDefaults(role));
  for (const o of overrides) {
    if (!live(o) || !PERMISSION_KEYS.includes(o.permission)) continue;
    if (o.effect === EFFECT.GRANT) set.add(o.permission);
    else if (o.effect === EFFECT.REVOKE) set.delete(o.permission);
  }
  return PERMISSION_KEYS.filter((k) => set.has(k));
}


export async function permissionsFor(user) {
  if (!user || (user.status && user.status !== USER_STATUS.ACTIVE)) return [];
  if (user.role === ROLES.ADMIN) return [...PERMISSION_KEYS];
  return combine(user.role, await overridesFor(user.id));
}


export function can(user, key) {
  if (!user) return false;
  if (user.role === ROLES.ADMIN) return true;
  return (user.permissions ?? roleDefaults(user.role)).includes(key);
}

export const canAny = (user, ...keys) => keys.some((k) => can(user, k));


export const requirePermission =
  (...keys) =>
  (req, _res, next) => {
    if (!canAny(req.user, ...keys)) throw ApiError.forbidden("You don't have permission to do this");
    next();
  };
