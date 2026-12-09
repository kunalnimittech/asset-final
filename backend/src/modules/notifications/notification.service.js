import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { USER_STATUS } from "../../constants/roles.js";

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

/**
 * An announcement: one message, straight into everybody's bell. Only people
 * who can sign in get it, and the person sending it is left out — they know
 * what they wrote.
 *
 * `link` is optional. Without one the bell just marks it read when opened,
 * instead of taking them somewhere.
 */
export async function announce(user, { title, body, link } = {}) {
  const text = typeof title === "string" ? title.trim() : "";
  const note = typeof body === "string" ? body.trim() : "";
  const to = typeof link === "string" && link.startsWith("/") ? link.trim() : "";
  const errors = [];
  if (text.length < 3 || text.length > 120) errors.push("Give it a short title (3 to 120 characters)");
  if (note.length > 500) errors.push("Keep the message under 500 characters");
  if (link && !to) errors.push("A link has to start with / — like /requests");
  if (errors.length) throw ApiError.badRequest("Validation failed", errors);

  const people = await prisma.user.findMany({
    where: { status: USER_STATUS.ACTIVE, NOT: { id: user.id } },
    select: { id: true },
  });
  if (!people.length) throw ApiError.conflict("There's nobody else to tell");

  await prisma.notification.createMany({
    data: people.map((p) => ({ userId: p.id, kind: "notice", title: text, body: note || null, link: to, actorId: user.id })),
  });
  await bump(TAG.NOTIFICATIONS);
  return { sent: people.length };
}
