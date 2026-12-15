import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma-client.js";
import { auth } from "../../lib/auth.js";
import { TAG, bump, cacheEnabled, cacheStatus, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { ALL_ROLES, DEFAULT_ROLE, ROLES, USER_STATUS } from "../../constants/roles.js";
import { restoreToUser, returnAllFromUser } from "../assets/stock.js";
import { handOffWorkOrders } from "../work-orders/work-order.service.js";
import { handOffBills } from "../bills/bill.service.js";
import { can } from "../../lib/permissions.js";
import { notifyPermission } from "../../lib/notify.js";
import { EFFECT, roleDefaults } from "../../constants/permissions.js";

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
  // Stepping down as a manager (role changed away), or a manager being switched
  // off: their team and open requests go to the admin (done in the transaction
  // below). Nothing is blocked — the admin is always the fallback reviewer.
  const demotingManager = current.role === ROLES.MANAGER && data.role !== undefined && data.role !== ROLES.MANAGER;
  const deactivating = data.status === USER_STATUS.INACTIVE && current.status !== USER_STATUS.INACTIVE;
  const reactivating = data.status === USER_STATUS.ACTIVE && current.status === USER_STATUS.INACTIVE;
  const handedOff = demotingManager || (deactivating && current.role === ROLES.MANAGER);
  // Someone who fixes things is switched off, or moves to a role that doesn't:
  // their live work orders go back to the admin, unassigned. The jobs stay, with
  // their history and the complaints they belong to. A role change that keeps
  // the job (or a permission granted to them by hand) leaves their work alone.
  const movingRole = data.role !== undefined && data.role !== current.role;
  const dropsWork = deactivating || (movingRole && !(await stillHas(id, data.role, "workorders.work")));
  // The same for an accountant: their unfinished bills lose their owner but
  // keep their place, so nothing waiting to be paid goes missing.
  const dropsBills = deactivating || (movingRole && !(await stillHas(id, data.role, "bills.manage")));
  // Sessions live in Redis too. Ending them must reach Redis, or a cached
  // session would keep a deactivated person signed in: refuse while it's down.
  if (deactivating && cacheEnabled && !(await cacheStatus()).ok) {
    throw new ApiError(503, "Can't reach Redis right now, so their sessions can't be ended. Try again in a moment.");
  }

  let returned = { assets: 0, seats: 0 };
  let handedBackJobs = 0;
  let handedBackBills = 0;
  let orphaned = { team: 0, successorName: null, invites: 0 };
  const user = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(email !== undefined && { email }),
        ...(data.role !== undefined && { role: data.role }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.reportingToId !== undefined && { reportingToId: data.reportingToId || null }),
      },
      select: publicFields,
    });
    if (handedOff) orphaned = await handOffManagerWork(tx, id, currentUserId);
    if (dropsWork) handedBackJobs = await handOffWorkOrders(tx, id, currentUserId);
    if (dropsBills) handedBackBills = await handOffBills(tx, id, currentUserId);
    // Switched off: everything they hold goes back to stock; history stays.
    if (deactivating) returned = await returnAllFromUser(tx, id, currentUserId);
    // Switched on again: whatever came off them, and is still in stock, goes back.
    if (reactivating) returned = await restoreToUser(tx, id, currentUserId);
    return updated;
  });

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
  if (handedOff) await bump(TAG.REQUESTS, TAG.TEAM_INVITES);
  if (handedBackJobs) await bump(TAG.WORK_ORDERS);
  if (handedBackBills) await bump(TAG.BILLS);
  if (returned.assets || returned.seats) await bump(TAG.INVENTORY);
  // Nobody above them to take the team: say so, or those people keep working
  // with no manager and no manager can see what they report.
  if (handedOff && orphaned.team > 0 && !orphaned.successorName) {
    const who = orphaned.team === 1 ? "1 person has" : `${orphaned.team} people have`;
    await notifyPermission("users.manage", {
      kind: "notice",
      title: `${who} no manager now`,
      body: `${current.name} was their manager and there was nobody above to take them on. Give them a manager in Setup → Users: until then an admin reviews their requests, and no manager can see their complaints.`,
      link: "/setup",
      // No actorId on purpose. This is a job left to do, not news about
      // somebody's action, and whoever switched the manager off is usually the
      // only person who can fix it — notify() would filter them out.
    });
  }
  return user;
}

/**
 * Would this person still be allowed to work on work orders in that role?
 * Their role's defaults, or a permission an admin gave them by hand.
 */
async function stillHas(id, role, permission) {
  if (role === ROLES.ADMIN || roleDefaults(role).includes(permission)) return true;
  const now = new Date();
  const own = await prisma.userPermission.findFirst({
    where: { userId: id, permission, effect: EFFECT.GRANT, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    select: { id: true },
  });
  return Boolean(own);
}

/**
 * A manager steps down (demoted or switched off): detach their team and move
 * their open requests to the admin (reportingTo = null shows as "With admin"),
 * so no request is left without a reviewer. Employees with no manager also go
 * to the admin — the request service lets an admin act on them directly.
 */
/**
 * A manager steps down or is switched off. Their team and their open reviews
 * move up the chain to their own manager when they have one; otherwise the
 * team has nobody and the admin reviews what no manager can.
 *
 * Leaving the team with nobody used to be silent, and because a manager only
 * ever sees a complaint or a job through `raisedBy.reportingToId`, it quietly
 * cut those people off from having a manager at all. Nothing is blocked — the
 * admin is always the fallback — but whoever manages users is now told, so
 * somebody can give them a manager again.
 *
 * Returns { team, successorName } for the caller to act on after the commit.
 */
async function handOffManagerWork(tx, managerId, actorId) {
  const departing = await tx.user.findUnique({ where: { id: managerId }, select: { reportingToId: true } });
  let successor = null;
  if (departing?.reportingToId && departing.reportingToId !== managerId) {
    const up = await tx.user.findUnique({
      where: { id: departing.reportingToId },
      select: { id: true, name: true, role: true, status: true },
    });
    // Only somebody who could have been chosen as a manager in the first place.
    if (up && up.role === ROLES.MANAGER && up.status === USER_STATUS.ACTIVE) successor = up;
  }
  const successorId = successor?.id ?? null;
  const wentTo = successor ? successor.name : "the admin";

  const team = await tx.user.count({ where: { reportingToId: managerId } });
  if (team) await tx.user.updateMany({ where: { reportingToId: managerId }, data: { reportingToId: successorId } });

  const open = await tx.assetRequest.findMany({
    where: { reportingToId: managerId, status: { in: ["In review", "Awaiting stock"] } },
    select: { id: true, status: true },
  });
  if (open.length) {
    const ids = open.map((r) => r.id);
    await tx.assetRequest.updateMany({ where: { id: { in: ids } }, data: { reportingToId: successorId } });
    // "In review" with no manager is shown as "With admin"; with a successor it
    // stays with a manager, so the stage is already right.
    const inReview = open.filter((r) => r.status === "In review").map((r) => r.id);
    if (inReview.length && !successorId) await tx.assetRequest.updateMany({ where: { id: { in: inReview } }, data: { stage: "With admin" } });
    await tx.requestTimeline.createMany({
      data: ids.map((requestId) => ({ requestId, event: `Manager stepped down — now with ${wentTo}`, eventById: actorId })),
    });
  }

  // Anybody they had asked to join their team. An invitation from somebody who
  // is no longer a manager can never be accepted (team.service.js checks both
  // sides), so leaving it Pending would show it to them as still waiting while
  // the person it was sent to cannot see it at all — and the one-pending-per-
  // pair index would then refuse asking again if they came back.
  const invites = await tx.teamInvite.updateMany({ where: { managerId, status: "Pending" }, data: { status: "Lapsed", respondedAt: new Date() } });

  return { team, successorName: successor?.name ?? null, invites: invites.count };
}

/**
 * Delete an account outright. This is for one made by mistake, nothing else.
 *
 * Anybody who has actually used the app leaves records that must not quietly
 * lose their owner. The database would delete their licence seats outright
 * (that relation cascades), and leave behind an asset still marked Assigned
 * with no holder, a live work order with nobody on it, a request sitting
 * "With manager" with no reviewer, and their team with no manager — every one
 * of them a state the rest of the app treats as impossible.
 *
 * Switching somebody off does all of that properly (see `update`): assets and
 * seats go back to stock, live jobs go back to the admin, the team and open
 * reviews move up the chain, sessions end, and the record stays. So anything
 * on record sends the admin there instead.
 */
export async function remove(id, currentUserId) {
  if (id === currentUserId) throw ApiError.badRequest("You can't delete your own account");
  const person = await getById(id);

  const [requests, reviews, complaints, seats, holding, owed, jobs, opened, team, received] = await Promise.all([
    prisma.assetRequest.count({ where: { requestedById: id } }),
    prisma.assetRequest.count({ where: { reportingToId: id } }),
    prisma.complaint.count({ where: { raisedById: id } }),
    prisma.licenseSeat.count({ where: { userId: id } }),
    prisma.asset.count({ where: { assignedToId: id } }),
    prisma.asset.count({ where: { heldBeforeId: id } }),
    prisma.workOrder.count({ where: { assigneeId: id } }),
    prisma.workOrder.count({ where: { openedById: id } }),
    prisma.user.count({ where: { reportingToId: id } }),
    prisma.assetHistory.count({ where: { toUserId: id } }),
  ]);

  const one = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;
  const found = [
    [requests, one(requests, "request they raised", "requests they raised")],
    [complaints, one(complaints, "complaint they reported", "complaints they reported")],
    [holding, one(holding, "asset in their hands", "assets in their hands")],
    [owed, one(owed, "asset waiting to go back to them", "assets waiting to go back to them")],
    [seats, one(seats, "licence seat", "licence seats")],
    [jobs, one(jobs, "work order handed to them", "work orders handed to them")],
    [opened, one(opened, "work order they raised", "work orders they raised")],
    [reviews, one(reviews, "request sent to them to review", "requests sent to them to review")],
    [team, one(team, "person reporting to them", "people reporting to them")],
    [received, one(received, "handover on record", "handovers on record")],
  ]
    .filter(([n]) => n > 0)
    .map(([, what]) => what);

  if (found.length) {
    throw new ApiError(
      409,
      `${person.name} has work on record, so deleting them would leave it pointing at nobody. Switch them off instead: everything they hold goes back, their live jobs go back to the admin, and the record stays.`,
      found,
    );
  }

  const ctx = await auth.$context;
  await ctx.internalAdapter.deleteUserSessions(id); // also clears them from Redis
  await prisma.user.delete({ where: { id } }); // accounts cascade
  await bump(TAG.USERS);
}
