import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump } from "../../lib/cache.js";
import { combine } from "../../lib/permissions.js";
import { ApiError } from "../../utils/ApiError.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";
import { ADMIN_ONLY, EFFECT, PERMISSIONS, ROLE_PERMISSIONS, isPermission, roleDefaults } from "../../constants/permissions.js";

// One person's permissions, as Setup → Users shows and changes them.
//
//   role default + "grant" row  -> they have it, given to them
//   role default + "revoke" row -> they don't, taken from them
//   no row                       -> whatever their role says
//
// Rules: admins always have everything (nothing to change); nobody changes
// their own; "permissions.manage" is never handed to one person; every
// change is written to PERMISSION_LOG.

const LOG_SIZE = 20;

/** The list and each role's defaults, for the screen. */
export const catalog = () => ({ permissions: PERMISSIONS, roles: ROLE_PERMISSIONS, adminOnly: ADMIN_ONLY });

async function loadUser(id) {
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, role: true, status: true } });
  if (!user) throw ApiError.notFound("User not found");
  return user;
}

/** What they have, where each one comes from, and the recent changes. */
export async function forUser(id) {
  const user = await loadUser(id);
  const [overrides, log] = await Promise.all([
    prisma.userPermission.findMany({
      where: { userId: id },
      select: { permission: true, effect: true, expiresAt: true, createdAt: true, grantedBy: { select: { id: true, name: true } } },
    }),
    prisma.permissionLog.findMany({
      where: { userId: id },
      orderBy: { at: "desc" },
      take: LOG_SIZE,
      select: { id: true, permission: true, action: true, expiresAt: true, at: true, by: { select: { id: true, name: true } } },
    }),
  ]);
  return {
    user,
    defaults: user.role === ROLES.ADMIN ? PERMISSIONS.map((p) => p.key) : roleDefaults(user.role),
    overrides,
    effective: user.status === USER_STATUS.ACTIVE ? combine(user.role, overrides) : [],
    log,
  };
}

function checkChange(actor, user, key) {
  if (!isPermission(key)) throw ApiError.badRequest("No such permission");
  if (actor.id === user.id) throw ApiError.forbidden("You can't change your own permissions");
  if (user.role === ROLES.ADMIN) throw ApiError.badRequest("Admins always have every permission");
  if (ADMIN_ONLY.includes(key)) throw ApiError.badRequest("Only admins have this one. Make them an admin instead.");
}

function parseExpiry(value) {
  if (value === undefined || value === null || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw ApiError.badRequest("Until must be a date");
  if (date.getTime() <= Date.now()) throw ApiError.badRequest("Until must be in the future");
  return date;
}

/**
 * Turn one permission on or off for this person. On = their role's default,
 * or a "grant" if the role doesn't have it; off = no row if the role doesn't
 * have it, or a "revoke" if it does. `until` (optional) ends the change.
 */
export async function set(id, key, { on, until } = {}, actor) {
  if (typeof on !== "boolean") throw ApiError.badRequest("Say on: true or on: false");
  const user = await loadUser(id);
  checkChange(actor, user, key);
  const expiresAt = parseExpiry(until);
  const byRole = roleDefaults(user.role).includes(key);

  // Matches the role again: drop the person's own row.
  if (on === byRole) {
    const removed = await prisma.userPermission.deleteMany({ where: { userId: id, permission: key } });
    if (removed.count) {
      await prisma.permissionLog.create({ data: { userId: id, permission: key, action: "reset", byId: actor.id } });
      await bump(TAG.PERMISSIONS);
    }
    return forUser(id);
  }

  const effect = on ? EFFECT.GRANT : EFFECT.REVOKE;
  await prisma.$transaction([
    prisma.userPermission.upsert({
      where: { userId_permission: { userId: id, permission: key } },
      create: { userId: id, permission: key, effect, expiresAt, grantedById: actor.id },
      update: { effect, expiresAt, grantedById: actor.id },
    }),
    prisma.permissionLog.create({ data: { userId: id, permission: key, action: on ? "granted" : "revoked", expiresAt, byId: actor.id } }),
  ]);
  await bump(TAG.PERMISSIONS);
  return forUser(id);
}

/** Back to exactly what their role gives: remove all their own changes. */
export async function reset(id, actor) {
  const user = await loadUser(id);
  if (actor.id === user.id) throw ApiError.forbidden("You can't change your own permissions");
  const rows = await prisma.userPermission.findMany({ where: { userId: id }, select: { permission: true } });
  if (rows.length) {
    await prisma.$transaction([
      prisma.userPermission.deleteMany({ where: { userId: id } }),
      prisma.permissionLog.createMany({ data: rows.map((r) => ({ userId: id, permission: r.permission, action: "reset", byId: actor.id })) }),
    ]);
    await bump(TAG.PERMISSIONS);
  }
  return forUser(id);
}
