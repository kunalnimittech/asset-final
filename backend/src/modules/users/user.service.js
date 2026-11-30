import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma-client.js";
import { auth } from "../../lib/auth.js";
import { cached, invalidate, keys } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { ALL_ROLES, DEFAULT_ROLE, USER_STATUS } from "../../constants/roles.js";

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
const USERS_TTL = 60; // seconds; every write below clears it anyway

// The admin's Setup → Users list. Cached in Redis: it's read on every visit
// to Setup and changes only when an admin edits someone.
export const findAll = () =>
  cached(keys.users(), USERS_TTL, () => prisma.user.findMany({ select: publicFields, orderBy: { createdAt: "asc" } }));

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
  const manager = await prisma.user.findUnique({ where: { id: reportingToId }, select: { status: true } });
  if (!manager) throw ApiError.badRequest("The chosen manager doesn't exist");
  if (manager.status !== USER_STATUS.ACTIVE) throw ApiError.badRequest("The chosen manager is deactivated");
}

// Creates a user who can sign in with email + password (same format better-auth uses).
export async function create(data = {}) {
  validate(data);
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
  await invalidate(keys.users());
  return user;
}

export async function update(id, data = {}, currentUserId) {
  const current = await getById(id);
  validate(data, { partial: true });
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

  const deactivating = data.status === USER_STATUS.INACTIVE && current.status !== USER_STATUS.INACTIVE;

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
    // Deactivated: end every session now, so they're signed out everywhere.
    ...(deactivating ? [prisma.session.deleteMany({ where: { userId: id } })] : []),
  ]);
  await invalidate(keys.users());
  return user;
}

export async function remove(id, currentUserId) {
  if (id === currentUserId) throw ApiError.badRequest("You can't delete your own account");
  await getById(id);
  // Requests keep their requester for the record, so such a user is
  // deactivated instead of deleted.
  const requests = await prisma.assetRequest.count({ where: { requestedById: id } });
  if (requests > 0) {
    throw ApiError.conflict("This person has requests on record. Deactivate them instead of deleting.");
  }
  await prisma.user.delete({ where: { id } }); // sessions/accounts cascade
  await invalidate(keys.users());
}
