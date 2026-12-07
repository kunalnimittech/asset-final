import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma-client.js";
import { auth } from "../../lib/auth.js";
import { TAG, bump, cacheEnabled, cacheStatus, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { ALL_ROLES, DEFAULT_ROLE, ROLES, USER_STATUS } from "../../constants/roles.js";
import { can } from "../../lib/permissions.js";

// Never return session/account rows (they hold tokens and password hashes).
const publicFields = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  role: true,
  status: true,
  reportingToId: true,
  reportingTo: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
};

const MIN_PASSWORD = 8;
const STATUSES = Object.values(USER_STATUS);
const USERS_TTL = 600; // seconds; a safety net, every write bumps the users tag

// The admin's Setup → Users list. Cached in Redis: it's read on every visit
// to Setup and changes only when an admin edits someone.
// Each person's own permission changes come along, so Setup can show "+2".
export const findAll = () =>
  cached(
    "users:all:v2",
    USERS_TTL,
    () =>
      prisma.user.findMany({
        select: { ...publicFields, permissions: { select: { permission: true, effect: true, expiresAt: true } } },
        orderBy: { createdAt: "asc" },
      }),
    { tags: [TAG.USERS, TAG.PERMISSIONS] },
  );

// Making someone an admin (or changing an admin) hands out every permission,
// so it takes "permissions.manage", not just "users.manage".
function assertMayTouchAdmins(actor, { from, to }) {
  if (!actor || can(actor, "permissions.manage")) return;
  if (to === ROLES.ADMIN) throw ApiError.forbidden("Only someone who manages permissions can make a person an admin");
  if (from === ROLES.ADMIN) throw ApiError.forbidden("Only someone who manages permissions can change an admin");
}

export async function getById(id) {
  const user = await prisma.user.findUnique({ where: { id }, select: publicFields });
  if (!user) throw ApiError.notFound(`User ${id} not found`);
  return user;
}

function validate({ name, email, role, password, status, reportingToId }, { partial = false } = {}) {
  const errors = [];
  if (!partial || name !== undefined) {
    if (typeof name !== "string" || !name.trim()) errors.push("name is required");
  }
  if (!partial || email !== undefined) {
    if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email)) errors.push("valid email is required");
  }
  if (!partial && (typeof password !== "string" || password.length < MIN_PASSWORD)) {
    errors.push(`password must be at least ${MIN_PASSWORD} characters`);
  }
  if (role !== undefined && !ALL_ROLES.includes(role)) {
    errors.push(`role must be one of: ${ALL_ROLES.join(", ")}`);
  }
  if (status !== undefined && !STATUSES.includes(status)) {
    errors.push(`status must be one of: ${STATUSES.join(", ")}`);
  }
  if (reportingToId !== undefined && reportingToId !== null && typeof reportingToId !== "string") {
    errors.push("reportingToId must be a user id or null");
  }
  if (errors.length) throw ApiError.badRequest("Validation failed", errors);
}

async function assertEmailFree(email, exceptId) {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing && existing.id !== exceptId) throw ApiError.conflict("Email already in use");
}

// The manager must be a real, active user, and not the person themselves.
async function assertManager(reportingToId, userId) {
  if (!reportingToId) return;
  if (reportingToId === userId) throw ApiError.badRequest("A person can't report to themselves");
  const manager = await prisma.user.findUnique({ where: { id: reportingToId }, select: { status: true, role: true, name: true } });
  if (!manager) throw ApiError.badRequest("The chosen manager doesn't exist");
  if (manager.role !== ROLES.MANAGER) throw ApiError.badRequest(`${manager.name} isn't a manager. Give them the Manager role first.`);
  if (manager.status !== USER_STATUS.ACTIVE) throw ApiError.badRequest("The chosen manager is deactivated");
}

// Creates a user who can sign in with email + password (same format better-auth uses).
export async function create(data = {}, actor) {
  validate(data);
  assertMayTouchAdmins(actor, { to: data.role });
  const email = data.email.toLowerCase();
  await assertEmailFree(email);
  await assertManager(data.reportingToId);

  const ctx = await auth.$context;
  const hash = await ctx.password.hash(data.password);
  const id = randomUUID();

  const user = await prisma.user.create({
    data: {
      id,
      name: data.name.trim(),
      email,
      role: data.role ?? DEFAULT_ROLE,
      reportingToId: data.reportingToId || null,
      accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: hash } },
    },
    select: publicFields,
  });
  await bump(TAG.USERS);
  return user;
}

export async function update(id, data = {}, actor) {
  const currentUserId = actor?.id;
  const current = await getById(id);
  validate(data, { partial: true });
  assertMayTouchAdmins(actor, { from: current.role, to: data.role });
  const self = id === currentUserId;
  // An admin can't take away their own admin role or switch themselves off:
  // either would lock them out.
  if (self && data.role !== undefined && data.role !== current.role) {
    throw ApiError.badRequest("You can't change your own role");
  }
  if (self && data.status === USER_STATUS.INACTIVE) {
    throw ApiError.badRequest("You can't deactivate your own account");
  }
  const email = data.email?.toLowerCase();
  if (email) await assertEmailFree(email, id);
  if (data.reportingToId !== undefined) await assertManager(data.reportingToId, id);
  // Stops being a manager: only once nobody reports to them and no request is
  // waiting on them, so nothing is left without a reviewer.
  if (current.role === ROLES.MANAGER && data.role !== undefined && data.role !== ROLES.MANAGER) {
    const [reports, open] = await Promise.all([
      prisma.user.count({ where: { reportingToId: id } }),
      prisma.assetRequest.count({ where: { reportingToId: id, status: { in: ["In review", "Awaiting stock"] } } }),
    ]);
    if (reports || open) {
      const why = [reports && `${reports} ${reports === 1 ? "person reports" : "people report"} to them`, open && `${open} open request${open === 1 ? " is" : "s are"} with them`]
        .filter(Boolean)
        .join(" and ");
      throw ApiError.conflict(`${current.name} is still a manager: ${why}. Move those to another manager first.`);
    }
  }

  const deactivating = data.status === USER_STATUS.INACTIVE && current.status !== USER_STATUS.INACTIVE;
  // Sessions live in Redis too. Ending them must reach Redis, or a cached
  // session would keep a deactivated person signed in: refuse while it's down.
  if (deactivating && cacheEnabled && !(await cacheStatus()).ok) {
    throw new ApiError(503, "Can't reach Redis right now, so their sessions can't be ended. Try again in a moment.");
  }

  const [user] = await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(email !== undefined && { email }),
        ...(data.role !== undefined && { role: data.role }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.reportingToId !== undefined && { reportingToId: data.reportingToId || null }),
      },
      select: publicFields,
    }),
  ]);

  const ctx = await auth.$context;
  if (deactivating) {
    // Signed out everywhere: removes the sessions from Redis and Postgres.
    await ctx.internalAdapter.deleteUserSessions(id);
  } else {
    // Sessions cached in Redis carry a copy of the user (role, status, name):
    // rewrite it so a new role applies on their very next request.
    const full = await prisma.user.findUnique({ where: { id } });
    await ctx.internalAdapter.refreshUserSessions(full);
  }
  await bump(TAG.USERS);
  return user;
}

export async function remove(id, currentUserId) {
  if (id === currentUserId) throw ApiError.badRequest("You can't delete your own account");
  await getById(id);
  // Requests keep their requester for the record, so such a user is
  // deactivated instead of deleted.
  const [requests, complaints] = await Promise.all([
    prisma.assetRequest.count({ where: { requestedById: id } }),
    prisma.complaint.count({ where: { raisedById: id } }),
  ]);
  if (requests > 0 || complaints > 0) {
    throw ApiError.conflict(`This person has ${requests > 0 ? "requests" : "complaints"} on record. Deactivate them instead of deleting.`);
  }
  const ctx = await auth.$context;
  await ctx.internalAdapter.deleteUserSessions(id); // also clears them from Redis
  await prisma.user.delete({ where: { id } }); // accounts cascade
  await bump(TAG.USERS);
}
