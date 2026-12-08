import { prisma } from "./prisma-client.js";
import { TAG, bump, cached } from "./cache.js";
import { ALL_ROLES, ROLES, USER_STATUS } from "../constants/roles.js";
import { EFFECT, roleDefaults } from "../constants/permissions.js";

// The bell. One row per person per thing worth telling them about.
//
// Nothing here is allowed to break the action that caused it: if writing a
// notification fails, the request or complaint still went through, so the
// error is logged and swallowed.

const WHO_TTL = 300; // seconds; bumped by any user or permission change

/**
 * Everyone who has this permission right now: their role's default, plus
 * anyone given it, minus anyone it was taken from. Active people only.
 */
export const usersWithPermission = (key) =>
  cached(
    `perms:who:${key}`,
    WHO_TTL,
    async () => {
      const roles = ALL_ROLES.filter((r) => r === ROLES.ADMIN || roleDefaults(r).includes(key));
      const now = new Date();
      const rows = await prisma.user.findMany({
        where: {
          status: USER_STATUS.ACTIVE,
          OR: [
            { role: { in: roles } },
            { permissions: { some: { permission: key, effect: EFFECT.GRANT, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } } },
          ],
        },
        select: { id: true, role: true, permissions: { where: { permission: key }, select: { effect: true, expiresAt: true } } },
      });
      return rows
        .filter((u) => {
          if (u.role === ROLES.ADMIN) return true; // admins have everything
          const own = u.permissions.find((p) => !p.expiresAt || p.expiresAt > now);
          return own ? own.effect === EFFECT.GRANT : roles.includes(u.role);
        })
        .map((u) => u.id);
    },
    { tags: [TAG.USERS, TAG.PERMISSIONS] },
  );

/**
 * Tell these people something happened. The person who did it is never told
 * about their own action, and nobody is told twice.
 *
 *   notify(ids, { kind: "request", title, body, link, actorId })
 */
export async function notify(userIds, { kind, title, body = null, link, actorId = null }) {
  try {
    const ids = [...new Set((userIds ?? []).filter(Boolean))].filter((id) => id !== actorId);
    if (!ids.length) return 0;
    await prisma.notification.createMany({ data: ids.map((userId) => ({ userId, kind, title, body, link, actorId })) });
    await bump(TAG.NOTIFICATIONS);
    return ids.length;
  } catch (err) {
    console.warn(`[notify] couldn't write notifications: ${err.message}`);
    return 0;
  }
}

/** The same, for everyone who holds a permission (e.g. who routes requests). */
export async function notifyPermission(key, payload) {
  try {
    return await notify(await usersWithPermission(key), payload);
  } catch (err) {
    console.warn(`[notify] couldn't find who has ${key}: ${err.message}`);
    return 0;
  }
}
