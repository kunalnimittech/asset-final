import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { STATUS as COMPLAINT } from "../complaints/complaint.service.js";
import { STATUS as REQUEST } from "../requests/request.service.js";
import { LIVE as JOBS_LIVE } from "../work-orders/work-order.service.js";

// My team: what a manager sees about the people who report to them.
//
// Nothing new is recorded here. It is a read of what the rest of the app
// already holds, gathered per person, so a manager has one place to look
// instead of four lists filtered four ways:
//
//   roster(me)      one row per person: what they hold, what's open for them
//   member(me, id)  one person in full: their items, complaints, jobs, requests
//
// Read only, and only downwards: a manager sees their own reports and nobody
// else's. Prices never come down here, the same as the Assets lists.
// Managers only — nobody else has people reporting to them (user.service.js
// refuses a reportingTo that isn't an active manager).

const TTL = 60;
const TAGS = [TAG.USERS, TAG.INVENTORY, TAG.COMPLAINTS, TAG.WORK_ORDERS, TAG.REQUESTS];

/** Complaints and requests that are still somebody's problem. */
const COMPLAINTS_OPEN = [COMPLAINT.OPEN, COMPLAINT.IN_PROGRESS];
const REQUESTS_OPEN = [REQUEST.SUBMITTED, REQUEST.IN_REVIEW, REQUEST.AWAITING_STOCK];

/**
 * Roles that have no business in a team: an admin answers to nobody here, a
 * manager's own requests go to an admin whatever their reportingTo says
 * (request.service.js, adminHandles), and a vendor is somebody outside.
 */
const NOT_INVITABLE = [ROLES.ADMIN, ROLES.MANAGER, ROLES.VENDOR];

const text = (v) => (typeof v === "string" ? v.trim() : "");

function toId(value, what) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

const person = { select: { id: true, name: true, email: true, image: true } };
const productBrief = { select: { brand: true, productName: true, subcategory: { select: { name: true } } } };

const memberSelect = { id: true, name: true, email: true, image: true, role: true, status: true, createdAt: true };

/** id -> count, from a groupBy result keyed on `field`. */
const tally = (rows, field) => new Map(rows.map((r) => [r[field], r._count._all]));

/**
 * One row per person reporting to this manager, each with the numbers that
 * say whether they need attention: what they hold, what's open, and what is
 * sitting in this manager's own review queue.
 */
export function roster(user) {
  return cached(
    `team:roster:${user.id}`,
    TTL,
    async () => {
      const people = await prisma.user.findMany({ where: { reportingToId: user.id }, orderBy: [{ name: "asc" }], select: memberSelect });
      if (!people.length) return [];
      const ids = people.map((p) => p.id);

      const [hardware, seats, complaints, requests, toReview, jobs] = await Promise.all([
        prisma.asset.groupBy({ by: ["assignedToId"], where: { assignedToId: { in: ids } }, _count: { _all: true } }),
        prisma.licenseSeat.groupBy({ by: ["userId"], where: { userId: { in: ids }, revokedOn: null }, _count: { _all: true } }),
        prisma.complaint.groupBy({ by: ["raisedById"], where: { raisedById: { in: ids }, status: { in: COMPLAINTS_OPEN } }, _count: { _all: true } }),
        prisma.assetRequest.groupBy({ by: ["requestedById"], where: { requestedById: { in: ids }, status: { in: REQUESTS_OPEN } }, _count: { _all: true } }),
        prisma.assetRequest.groupBy({
          by: ["requestedById"],
          where: { requestedById: { in: ids }, reportingToId: user.id, status: REQUEST.IN_REVIEW },
          _count: { _all: true },
        }),
        // A job hangs off a complaint, so it can't be grouped by its owner in
        // one query: fetch the live ones and tally them here. There are few.
        prisma.workOrder.findMany({
          where: { status: { in: JOBS_LIVE }, complaint: { raisedById: { in: ids } } },
          select: { complaint: { select: { raisedById: true } } },
        }),
      ]);

      const held = tally(hardware, "assignedToId");
      const seated = tally(seats, "userId");
      const open = tally(complaints, "raisedById");
      const asked = tally(requests, "requestedById");
      const mine = tally(toReview, "requestedById");
      const live = new Map();
      for (const j of jobs) {
        const id = j.complaint?.raisedById;
        if (id) live.set(id, (live.get(id) ?? 0) + 1);
      }

      return people.map((p) => ({
        ...p,
        since: p.createdAt,
        hardware: held.get(p.id) ?? 0,
        seats: seated.get(p.id) ?? 0,
        openComplaints: open.get(p.id) ?? 0,
        liveJobs: live.get(p.id) ?? 0,
        openRequests: asked.get(p.id) ?? 0,
        toReview: mine.get(p.id) ?? 0,
      }));
    },
    { tags: TAGS },
  );
}

/** Nobody reads another manager's team: it isn't a 403, it simply isn't theirs. */
async function assertMine(user, id) {
  const p = await prisma.user.findUnique({ where: { id: String(id) }, select: { ...memberSelect, reportingToId: true } });
  if (!p || p.reportingToId !== user.id) throw ApiError.notFound("That person isn't on your team");
  const { reportingToId: _manager, ...rest } = p;
  return rest;
}

/**
 * One person in full: everything they hold now, and every record of theirs
 * that a manager is already allowed to open. Read only — the actions stay on
 * the complaint, the request and the job.
 */
export async function member(user, idParam) {
  const found = await assertMine(user, idParam);
  const id = found.id;
  return cached(
    `team:member:${user.id}:${id}`,
    TTL,
    async () => {
      const [hardware, seats, complaints, requests, jobs] = await Promise.all([
        prisma.asset.findMany({
          where: { assignedToId: id },
          orderBy: [{ assignedOn: "desc" }, { id: "desc" }],
          select: { id: true, assetNo: true, barcode: true, serialNumber: true, status: true, assignedOn: true, warrantyTill: true, product: productBrief },
        }),
        prisma.licenseSeat.findMany({
          where: { userId: id, revokedOn: null },
          orderBy: { assignedOn: "desc" },
          select: { id: true, assignedOn: true, license: { select: { type: true, expiresOn: true, product: productBrief } } },
        }),
        prisma.complaint.findMany({
          where: { raisedById: id },
          orderBy: { id: "desc" },
          select: { id: true, complaintNo: true, kind: true, itemLabel: true, title: true, priority: true, status: true, createdAt: true, updatedAt: true },
        }),
        prisma.assetRequest.findMany({
          where: { requestedById: id },
          orderBy: { id: "desc" },
          select: {
            id: true,
            requestNo: true,
            status: true,
            stage: true,
            requestedDate: true,
            reportingTo: { select: { id: true, name: true } },
            items: { select: { quantity: true, product: { select: { brand: true, productName: true } } } },
          },
        }),
        prisma.workOrder.findMany({
          where: { complaint: { raisedById: id } },
          orderBy: { id: "desc" },
          select: {
            id: true,
            workOrderNo: true,
            kind: true,
            title: true,
            itemLabel: true,
            status: true,
            priority: true,
            route: true,
            dueOn: true,
            assignee: person,
            repairContact: { select: { id: true, name: true, company: true } },
            complaint: { select: { id: true, complaintNo: true } },
          },
        }),
      ]);

      return {
        person: { ...found, since: found.createdAt },
        items: [
          ...hardware.map((a) => ({
            key: `hw-${a.id}`,
            kind: "HARDWARE",
            assetNo: a.assetNo,
            barcode: a.barcode,
            serialNumber: a.serialNumber,
            status: a.status,
            warrantyTill: a.warrantyTill,
            product: a.product,
            since: a.assignedOn,
          })),
          ...seats.map((s) => ({
            key: `sw-${s.id}`,
            kind: "SOFTWARE",
            status: "With them",
            licenseType: s.license.type,
            expiresOn: s.license.expiresOn,
            product: s.license.product,
            since: s.assignedOn,
          })),
        ].sort((x, y) => new Date(y.since ?? 0) - new Date(x.since ?? 0)),
        complaints,
        // What was asked for, at a glance — the same line the Requests list shows.
        requests: requests.map(({ items, ...r }) => ({
          ...r,
          summary: items.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.product.brand} ${i.product.productName}`).join(", "),
          itemCount: items.reduce((n, i) => n + i.quantity, 0),
        })),
        jobs,
      };
    },
    { tags: TAGS },
  );
}

// ---------------------------------------------------------------- invitations
//
// An admin setting USER.reportingTo in Setup → Users is untouched and is still
// the way somebody is moved between teams. This is the other direction: the
// manager asks, and the person themselves says yes, because accepting changes
// where their own work goes — their requests come to that manager to review,
// and their complaints become theirs to follow.
//
// Only somebody with no manager yet can be asked. A manager cannot pull anyone
// off another manager's team; that stays an admin's call.

export const INVITE = Object.freeze({
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn", // the manager took it back
  LAPSED: "Lapsed", // it stopped being possible before it was answered
});

const NOTE_MAX = 300;

const inviteSelect = {
  id: true,
  status: true,
  note: true,
  createdAt: true,
  respondedAt: true,
  manager: person,
  user: { select: { ...person.select, role: true } },
};

/** Who this manager may ask: active, no manager yet, and in a role that has one. */
export function invitable(user) {
  return cached(
    `team:invitable:${user.id}`,
    TTL,
    () =>
      prisma.user.findMany({
        where: {
          status: USER_STATUS.ACTIVE,
          reportingToId: null,
          role: { notIn: NOT_INVITABLE },
          id: { not: user.id },
          // Somebody already asked by this manager and still waiting is not
          // offered again — the Send would only be refused.
          invitesGot: { none: { managerId: user.id, status: INVITE.PENDING } },
        },
        orderBy: { name: "asc" },
        select: { id: true, name: true, email: true, role: true },
      }),
    { tags: [TAG.USERS, TAG.TEAM_INVITES] },
  );
}

/** What this manager has asked, newest first: waiting, and what was answered. */
export function sent(user) {
  return cached(
    `team:invites:sent:${user.id}`,
    TTL,
    () => prisma.teamInvite.findMany({ where: { managerId: user.id }, orderBy: { id: "desc" }, select: inviteSelect }),
    { tags: [TAG.USERS, TAG.TEAM_INVITES] },
  );
}

/**
 * What is waiting on me. Anybody signed in has this; almost always empty.
 *
 * An invitation that can no longer be accepted is left out rather than shown
 * and then refused: once they have a manager — by accepting somebody else's
 * invitation, or because an admin set it — nothing is still waiting on them.
 * accept() checks the same thing again, for a POST that skips this list.
 */
export function waitingFor(user) {
  return cached(
    `team:invites:mine:${user.id}`,
    TTL,
    () =>
      prisma.teamInvite.findMany({
        where: {
          userId: user.id,
          status: INVITE.PENDING,
          manager: { status: USER_STATUS.ACTIVE, role: ROLES.MANAGER },
          // Their own role can change while it waits, and three roles don't
          // report to a manager at all.
          user: { reportingToId: null, role: { notIn: NOT_INVITABLE } },
        },
        orderBy: { id: "desc" },
        select: inviteSelect,
      }),
    { tags: [TAG.USERS, TAG.TEAM_INVITES] },
  );
}

/** A manager asks somebody to join. Nothing about them changes until they accept. */
export async function invite(user, { userId, note } = {}) {
  const id = text(userId);
  if (!id) throw ApiError.badRequest("Say who you're inviting");
  if (id === user.id) throw ApiError.badRequest("You can't invite yourself");
  const line = text(note);
  if (line.length > NOTE_MAX) throw ApiError.badRequest(`Keep the note under ${NOTE_MAX} characters`);

  const them = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, role: true, status: true, reportingToId: true } });
  if (!them) throw ApiError.notFound("That person wasn't found");
  if (them.status !== USER_STATUS.ACTIVE) throw ApiError.conflict(`${them.name}'s account is switched off, so there is nothing to invite them to yet`);
  if (them.reportingToId === user.id) throw ApiError.conflict(`${them.name} is already on your team`);
  if (them.reportingToId) {
    throw ApiError.conflict(`${them.name} already has a manager. Moving somebody between teams is an admin's call — ask in Setup → Users.`);
  }
  if (NOT_INVITABLE.includes(them.role)) {
    throw ApiError.conflict(`${them.name} is ${them.role === ROLES.VENDOR ? "an outside vendor" : `an ${them.role}`}, so they don't report to a manager`);
  }

  let row;
  try {
    row = await prisma.teamInvite.create({ data: { managerId: user.id, userId: id, note: line || null }, select: inviteSelect });
  } catch (err) {
    // team_invite_one_pending_per_pair: two tabs both pressed Send.
    if (err?.code === "P2002") throw ApiError.conflict(`You've already asked ${them.name}. They haven't answered yet.`);
    throw err;
  }
  await bump(TAG.TEAM_INVITES);

  // No actorId: this is news for them about something the manager did, and
  // they are not the manager, so nothing is filtered out.
  await notify([id], {
    kind: "team",
    title: `${user.name} invited you to join their team`,
    body: line || "Accept and your requests go to them to review, and your complaints become theirs to follow.",
    link: "/dashboard",
    actorId: user.id,
  });
  return row;
}

/** Only the one who asked can take it back, and only while it is unanswered. */
export async function withdraw(user, idParam) {
  const id = toId(idParam, "Invitation");
  const row = await prisma.teamInvite.findUnique({ where: { id }, select: { id: true, managerId: true, status: true, user: { select: { name: true } } } });
  if (!row || row.managerId !== user.id) throw ApiError.notFound("Invitation not found");
  if (row.status !== INVITE.PENDING) throw ApiError.conflict(`That invitation was already ${row.status.toLowerCase()}`);
  const out = await prisma.teamInvite.update({ where: { id }, data: { status: INVITE.WITHDRAWN, respondedAt: new Date() }, select: inviteSelect });
  await bump(TAG.TEAM_INVITES);
  return out;
}

/**
 * The person says yes. This is the only place outside Setup → Users that
 * writes USER.reportingTo.
 *
 * Either side may have changed while the invitation sat there — an admin may
 * have given them a manager, or the manager's account may be switched off — so
 * it is checked again here. Marking the invitation Lapsed has to happen
 * outside the transaction that writes reportingTo: a throw inside it rolls
 * back, and the Lapsed would be rolled back with it, leaving the invitation
 * Pending and the next one blocked by the one-pending-per-pair index.
 */
export async function accept(user, idParam) {
  const id = toId(idParam, "Invitation");
  const row = await load(user, id);

  const [me, manager] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { role: true, reportingToId: true } }),
    prisma.user.findUnique({ where: { id: row.managerId }, select: { name: true, role: true, status: true } }),
  ]);

  const why =
    me?.reportingToId === row.managerId
      ? `You are already on ${manager?.name ?? "that manager"}'s team`
      : me?.reportingToId
        ? "You have a manager now, so this invitation no longer applies. An admin can move you in Setup → Users."
        : // Accepting writes a reporting line, and an admin, a manager or a
          // vendor having one is not something the rest of the app expects.
          NOT_INVITABLE.includes(me?.role)
          ? `Your role changed to ${me.role}, which doesn't report to a manager, so this invitation no longer applies.`
          : !manager || manager.status !== USER_STATUS.ACTIVE
            ? "That manager's account has been switched off, so this invitation no longer applies."
            : manager.role !== ROLES.MANAGER
              ? "Whoever sent this is no longer a manager, so this invitation no longer applies."
              : null;
  if (why) {
    await prisma.teamInvite.update({ where: { id }, data: { status: INVITE.LAPSED, respondedAt: new Date() } });
    await bump(TAG.TEAM_INVITES);
    throw ApiError.conflict(why);
  }

  const result = await prisma.$transaction(async (tx) => {
    // Two accepts at once, or an admin assigning them in the same moment: the
    // last word is this read, inside the transaction.
    const fresh = await tx.user.findUnique({ where: { id: user.id }, select: { reportingToId: true } });
    if (fresh?.reportingToId) throw ApiError.conflict("You have a manager now, so this invitation no longer applies.");

    await tx.user.update({ where: { id: user.id }, data: { reportingToId: row.managerId } });
    const out = await tx.teamInvite.update({ where: { id }, data: { status: INVITE.ACCEPTED, respondedAt: new Date() }, select: inviteSelect });
    // Anything else still waiting on them is moot now.
    await tx.teamInvite.updateMany({ where: { userId: user.id, status: INVITE.PENDING }, data: { status: INVITE.LAPSED, respondedAt: new Date() } });
    return out;
  });

  // Their manager is part of many cached lists (requests, complaints, jobs),
  // and every one of those depends on the USERS tag.
  await bump(TAG.USERS, TAG.TEAM_INVITES);

  await notify([row.managerId], {
    kind: "team",
    title: `${user.name} joined your team`,
    body: "Their requests now come to you to review, and their complaints are yours to follow.",
    link: "/team",
    actorId: user.id,
  });
  // The org chart is the admin's to keep straight, so they are told it moved.
  await notifyPermission("users.manage", {
    kind: "notice",
    title: `${user.name} now reports to ${result.manager.name}`,
    body: `${result.manager.name} invited them and they accepted. Change it in Setup → Users if that isn't right.`,
    link: "/setup",
    actorId: user.id,
  });
  return result;
}

/** The person says no. The manager is told, and may ask again later. */
export async function decline(user, idParam) {
  const id = toId(idParam, "Invitation");
  const row = await load(user, id);
  const out = await prisma.teamInvite.update({ where: { id }, data: { status: INVITE.DECLINED, respondedAt: new Date() }, select: inviteSelect });
  await bump(TAG.TEAM_INVITES);
  await notify([row.managerId], {
    kind: "team",
    title: `${user.name} turned down your invitation`,
    body: "Nothing has changed. You can ask again, or an admin can set it in Setup → Users.",
    link: "/team",
    actorId: user.id,
  });
  return out;
}

/** An invitation that is mine to answer, or nothing at all. */
async function load(user, id) {
  const row = await prisma.teamInvite.findUnique({ where: { id }, select: { id: true, userId: true, managerId: true, status: true } });
  if (!row || row.userId !== user.id) throw ApiError.notFound("Invitation not found");
  if (row.status !== INVITE.PENDING)
    throw ApiError.conflict(`You already ${row.status === INVITE.ACCEPTED ? "accepted" : row.status.toLowerCase()} that invitation`);
  return row;
}
