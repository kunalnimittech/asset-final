import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma-client.js";
import { auth } from "../../lib/auth.js";
import { TAG, bump, cacheEnabled, cacheStatus, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { ALL_ROLES, DEFAULT_ROLE, ROLES, USER_STATUS } from "../../constants/roles.js";
import { restoreToUser, returnAllFromUser } from "../assets/stock.js";
import { handOffWorkOrders } from "../work-orders/work-order.service.js";
import { handOffBills } from "../bills/bill.service.js";
import { closeVendorPortal, handOffOrders } from "../procurement/po.service.js";
import { can } from "../../lib/permissions.js";
import { notifyPermission } from "../../lib/notify.js";
import { EFFECT, roleDefaults } from "../../constants/permissions.js";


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
const USERS_TTL = 600; 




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


async function assertManager(reportingToId, userId) {
  if (!reportingToId) return;
  if (reportingToId === userId) throw ApiError.badRequest("A person can't report to themselves");
  const manager = await prisma.user.findUnique({ where: { id: reportingToId }, select: { status: true, role: true, name: true } });
  if (!manager) throw ApiError.badRequest("The chosen manager doesn't exist");
  if (manager.role !== ROLES.MANAGER) throw ApiError.badRequest(`${manager.name} isn't a manager. Give them the Manager role first.`);
  if (manager.status !== USER_STATUS.ACTIVE) throw ApiError.badRequest("The chosen manager is deactivated");
}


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
  
  
  if (self && data.role !== undefined && data.role !== current.role) {
    throw ApiError.badRequest("You can't change your own role");
  }
  if (self && data.status === USER_STATUS.INACTIVE) {
    throw ApiError.badRequest("You can't deactivate your own account");
  }
  const email = data.email?.toLowerCase();
  if (email) await assertEmailFree(email, id);
  if (data.reportingToId !== undefined) await assertManager(data.reportingToId, id);
  
  
  
  const demotingManager = current.role === ROLES.MANAGER && data.role !== undefined && data.role !== ROLES.MANAGER;
  const deactivating = data.status === USER_STATUS.INACTIVE && current.status !== USER_STATUS.INACTIVE;
  const reactivating = data.status === USER_STATUS.ACTIVE && current.status === USER_STATUS.INACTIVE;
  const handedOff = demotingManager || (deactivating && current.role === ROLES.MANAGER);
  
  
  
  
  const movingRole = data.role !== undefined && data.role !== current.role;
  const dropsWork = deactivating || (movingRole && !(await stillHas(id, data.role, "workorders.work")));
  
  
  const dropsBills = deactivating || (movingRole && !(await stillHas(id, data.role, "bills.manage")));
  
  
  const dropsOrders = deactivating || (movingRole && !(await stillHas(id, data.role, "po.create")));
  
  
  if (deactivating && cacheEnabled && !(await cacheStatus()).ok) {
    throw new ApiError(503, "Can't reach Redis right now, so their sessions can't be ended. Try again in a moment.");
  }

  let returned = { assets: 0, seats: 0 };
  let handedBackJobs = 0;
  let handedBackBills = 0;
  let handedBackOrders = 0;
  let portalClosed = null;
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
    if (dropsOrders) handedBackOrders = await handOffOrders(tx, id, currentUserId);
    
    
    if (deactivating || (movingRole && data.role !== ROLES.VENDOR)) portalClosed = await closeVendorPortal(tx, id);
    
    if (deactivating) returned = await returnAllFromUser(tx, id, currentUserId);
    
    if (reactivating) returned = await restoreToUser(tx, id, currentUserId);
    return updated;
  });

  const ctx = await auth.$context;
  if (deactivating) {
    
    await ctx.internalAdapter.deleteUserSessions(id);
  } else {
    
    
    const full = await prisma.user.findUnique({ where: { id } });
    await ctx.internalAdapter.refreshUserSessions(full);
  }
  await bump(TAG.USERS);
  if (handedOff) await bump(TAG.REQUESTS, TAG.TEAM_INVITES);
  if (handedBackJobs) await bump(TAG.WORK_ORDERS);
  if (handedBackBills) await bump(TAG.BILLS);
  if (handedBackOrders) await bump(TAG.ORDERS);
  if (portalClosed) await bump(TAG.VENDORS, TAG.ORDERS);
  if (returned.assets || returned.seats) await bump(TAG.INVENTORY);
  
  
  if (handedBackJobs) {
    const what = handedBackJobs === 1 ? "A work order is" : `${handedBackJobs} work orders are`;
    await notifyPermission("workorders.manage", {
      kind: "work_order",
      title: `${what} nobody's job now`,
      body: `${current.name} ${deactivating ? "was deactivated" : "changed role"}, so ${handedBackJobs === 1 ? "it" : "they"} went back to the admin. Hand ${handedBackJobs === 1 ? "it" : "them"} to somebody in Work orders.`,
      link: "/work-orders",
      actorId: currentUserId,
    });
  }
  if (handedBackBills) {
    const what = handedBackBills === 1 ? "A bill is" : `${handedBackBills} bills are`;
    await notifyPermission("bills.manage", {
      kind: "bill",
      title: `${what} back with accounts`,
      body: `${current.name} ${deactivating ? "was deactivated" : "changed role"}, so ${handedBackBills === 1 ? "the bill they raised needs" : "the bills they raised need"} somebody to carry on.`,
      link: "/bills",
      actorId: currentUserId,
    });
  }
  if (handedBackOrders) {
    const what = handedBackOrders === 1 ? "A purchase order is" : `${handedBackOrders} purchase orders are`;
    await notifyPermission("po.create", {
      kind: "request",
      title: `${what} nobody's now`,
      body: `${current.name} ${deactivating ? "was deactivated" : "changed role"}, so ${handedBackOrders === 1 ? "the order they raised needs" : "the orders they raised need"} somebody to carry on.`,
      link: "/procurements",
      actorId: currentUserId,
    });
  }
  if (handedOff && orphaned.team > 0 && !orphaned.successorName) {
    const who = orphaned.team === 1 ? "1 person has" : `${orphaned.team} people have`;
    await notifyPermission("users.manage", {
      kind: "notice",
      title: `${who} no manager now`,
      body: `${current.name} was their manager and there was nobody above to take them on. Give them a manager in Setup → Users: until then an admin reviews their requests, and no manager can see their complaints.`,
      link: "/setup",
      
      
      
    });
  }
  return user;
}


async function stillHas(id, role, permission) {
  if (role === ROLES.ADMIN || roleDefaults(role).includes(permission)) return true;
  const now = new Date();
  const own = await prisma.userPermission.findFirst({
    where: { userId: id, permission, effect: EFFECT.GRANT, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    select: { id: true },
  });
  return Boolean(own);
}



async function handOffManagerWork(tx, managerId, actorId) {
  const departing = await tx.user.findUnique({ where: { id: managerId }, select: { reportingToId: true } });
  let successor = null;
  if (departing?.reportingToId && departing.reportingToId !== managerId) {
    const up = await tx.user.findUnique({
      where: { id: departing.reportingToId },
      select: { id: true, name: true, role: true, status: true },
    });
    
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
    
    
    const inReview = open.filter((r) => r.status === "In review").map((r) => r.id);
    if (inReview.length && !successorId) await tx.assetRequest.updateMany({ where: { id: { in: inReview } }, data: { stage: "With admin" } });
    await tx.requestTimeline.createMany({
      data: ids.map((requestId) => ({ requestId, event: `Manager stepped down — now with ${wentTo}`, eventById: actorId })),
    });
  }

  
  
  
  
  
  const invites = await tx.teamInvite.updateMany({ where: { managerId, status: "Pending" }, data: { status: "Lapsed", respondedAt: new Date() } });

  return { team, successorName: successor?.name ?? null, invites: invites.count };
}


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

  const [raised, approved, invoices, photos, contacts, gaveSeats, poRaised, poApproved, vendorFor, vendorsAdded, budgetsMade, dispatches, goodsIn, ...trail] =
    await Promise.all([
    prisma.bill.count({ where: { raisedById: id } }),
    prisma.bill.count({ where: { approvedById: id } }),
    prisma.billAttachment.count({ where: { uploadedById: id } }),
    prisma.complaintAttachment.count({ where: { uploadedById: id } }),
    prisma.repairContact.count({ where: { createdById: id } }),
    prisma.licenseSeat.count({ where: { assignedById: id } }),
    
    prisma.purchaseOrder.count({ where: { raisedById: id } }),
    prisma.purchaseOrder.count({ where: { approvedById: id } }),
    prisma.vendor.count({ where: { userId: id } }),
    prisma.vendor.count({ where: { createdById: id } }),
    prisma.budget.count({ where: { createdById: id } }),
    prisma.delivery.count({ where: { filledById: id } }),
    prisma.grn.count({ where: { receivedById: id } }),
    prisma.requestTimeline.count({ where: { eventById: id } }),
    prisma.complaintTimeline.count({ where: { eventById: id } }),
    prisma.workOrderTimeline.count({ where: { eventById: id } }),
    prisma.billTimeline.count({ where: { eventById: id } }),
    prisma.poTimeline.count({ where: { eventById: id } }),
    prisma.assetHistory.count({ where: { eventById: id } }),
  ]);
  const entries = trail.reduce((n, c) => n + c, 0);

  const one = (n, singular, plural) => `${n} ${n === 1 ? singular : plural}`;
  const found = [
    [requests, one(requests, "request they raised", "requests they raised")],
    [complaints, one(complaints, "complaint they reported", "complaints they reported")],
    [holding, one(holding, "asset in their hands", "assets in their hands")],
    [owed, one(owed, "asset waiting to go back to them", "assets waiting to go back to them")],
    [seats, one(seats, "licence seat", "licence seats")],
    [gaveSeats, one(gaveSeats, "licence seat they handed out", "licence seats they handed out")],
    [jobs, one(jobs, "work order handed to them", "work orders handed to them")],
    [opened, one(opened, "work order they raised", "work orders they raised")],
    [reviews, one(reviews, "request sent to them to review", "requests sent to them to review")],
    [team, one(team, "person reporting to them", "people reporting to them")],
    [received, one(received, "handover on record", "handovers on record")],
    [raised, one(raised, "bill they raised", "bills they raised")],
    [approved, one(approved, "bill they approved", "bills they approved")],
    [invoices, one(invoices, "invoice copy they filed", "invoice copies they filed")],
    [photos, one(photos, "photo they uploaded", "photos they uploaded")],
    [contacts, one(contacts, "repair contact they added", "repair contacts they added")],
    [poRaised, one(poRaised, "purchase order they raised", "purchase orders they raised")],
    [poApproved, one(poApproved, "purchase order they approved", "purchase orders they approved")],
    [vendorFor, one(vendorFor, "vendor who signs in with this account", "vendors who sign in with this account")],
    [vendorsAdded, one(vendorsAdded, "vendor they added", "vendors they added")],
    [budgetsMade, one(budgetsMade, "budget they created", "budgets they created")],
    [dispatches, one(dispatches, "dispatch they filled in", "dispatches they filled in")],
    [goodsIn, one(goodsIn, "goods receipt in their name", "goods receipts in their name")],
    [entries, one(entries, "entry in the history with their name on it", "entries in the history with their name on them")],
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
  await ctx.internalAdapter.deleteUserSessions(id); 
  await prisma.user.delete({ where: { id } }); 
  await bump(TAG.USERS);
}
