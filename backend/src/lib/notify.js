import { prisma } from "./prisma-client.js";
import { TAG, bump, cached } from "./cache.js";
import { ALL_ROLES, ROLES, USER_STATUS } from "../constants/roles.js";
import { EFFECT, roleDefaults } from "../constants/permissions.js";







const WHO_TTL = 300; 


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
          if (u.role === ROLES.ADMIN) return true; 
          const own = u.permissions.find((p) => !p.expiresAt || p.expiresAt > now);
          return own ? own.effect === EFFECT.GRANT : roles.includes(u.role);
        })
        .map((u) => u.id);
    },
    { tags: [TAG.USERS, TAG.PERMISSIONS] },
  );


const activeUserIds = () =>
  cached(
    "users:active",
    WHO_TTL,
    async () => (await prisma.user.findMany({ where: { status: USER_STATUS.ACTIVE }, select: { id: true } })).map((u) => u.id),
    { tags: [TAG.USERS] },
  );


export async function notify(userIds, { kind, title, body = null, link, actorId = null }) {
  try {
    const wanted = [...new Set((userIds ?? []).filter(Boolean))].filter((id) => id !== actorId);
    if (!wanted.length) return 0;
    const active = new Set(await activeUserIds());
    const ids = wanted.filter((id) => active.has(id));
    if (!ids.length) return 0;
    await prisma.notification.createMany({ data: ids.map((userId) => ({ userId, kind, title, body, link, actorId })) });
    await bump(TAG.NOTIFICATIONS);
    return ids.length;
  } catch (err) {
    console.warn(`[notify] couldn't write notifications: ${err.message}`);
    return 0;
  }
}


export async function notifyPermission(key, payload) {
  try {
    return await notify(await usersWithPermission(key), payload);
  } catch (err) {
    console.warn(`[notify] couldn't find who has ${key}: ${err.message}`);
    return 0;
  }
}
