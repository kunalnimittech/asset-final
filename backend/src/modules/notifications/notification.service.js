import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump } from "../../lib/cache.js";

// What the bell shows: this person's recent notifications, newest first.
// Read straight from Postgres on an index ([userId, createdAt]); there is
// nothing to cache usefully, since each person's list is their own and
// changes the moment they open it.

const PAGE = 30;

const fields = { id: true, kind: true, title: true, body: true, link: true, readAt: true, createdAt: true, actor: { select: { id: true, name: true } } };

export async function list(user) {
  const [rows, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { id: "desc" }, take: PAGE, select: fields }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  return { rows, unread };
}

/**
 * Mark as read: the ids given, everything pointing at one page (`link`, used
 * when they open that request or complaint), or all of them when neither.
 */
export async function markRead(user, { ids, link } = {}) {
  const picked = Array.isArray(ids) && ids.length ? { id: { in: ids.map(Number).filter(Number.isInteger) } } : null;
  const page = typeof link === "string" && link.startsWith("/") ? { link } : null;
  const where = { userId: user.id, readAt: null, ...(picked ?? page ?? {}) };
  await prisma.notification.updateMany({ where, data: { readAt: new Date() } });
  await bump(TAG.NOTIFICATIONS);
  return list(user);
}
