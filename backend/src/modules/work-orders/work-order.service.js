import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { STATUS as BILL_STATUS, LIVE as BILL_LIVE } from "../bills/bill.service.js";
import { closeVisitForWorkOrder } from "../maintenance/maintenance.service.js";



















export const STATUS = Object.freeze({
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  DONE: "Done",
  CANCELLED: "Cancelled",
});
const STATUSES = Object.values(STATUS);

export const LIVE = [STATUS.OPEN, STATUS.IN_PROGRESS, STATUS.ON_HOLD];

const FINISHED = [STATUS.DONE, STATUS.CANCELLED];

export const KINDS = Object.freeze(["repair", "maintenance"]);
const KIND_LABEL = Object.freeze({ repair: "Repair", maintenance: "Servicing" });
export const PRIORITIES = ["Low", "Medium", "High"];




export const ROUTES = Object.freeze({ INTERNAL: "internal", WARRANTY: "warranty", OFFICIAL: "official", UNOFFICIAL: "unofficial" });
const ROUTE_KIND = Object.freeze({ warranty: "company", official: "official", unofficial: "unofficial" });
export const ROUTE_LABEL = Object.freeze({
  internal: "someone in-house",
  warranty: "the brand's service (under warranty)",
  official: "an authorised service centre",
  unofficial: "a local repair shop",
});
const TTL = 120;
const TAGS = [TAG.WORK_ORDERS, TAG.COMPLAINTS, TAG.USERS, TAG.REPAIR];


const manages = (user) => can(user, "workorders.manage");

const works = (user) => can(user, "workorders.work");

const seesAll = (user) => manages(user) || can(user, "workorders.view_all");


const raisesFromComplaint = (user) => manages(user) || can(user, "complaints.assign");

const person = { select: { id: true, name: true, email: true, image: true } };
const contact = { select: { id: true, name: true, kind: true, brand: true, company: true, phone: true, email: true, status: true } };

function toId(value, what = "Work order") {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

const text = (v) => (typeof v === "string" ? v.trim() : "");


const canSee = (w, user) =>
  seesAll(user) ||
  w.assignee?.id === user.id ||
  (user.role === ROLES.MANAGER && Boolean(w.complaint?.raisedBy?.reportingToId) && w.complaint.raisedBy.reportingToId === user.id);



const listSelect = {
  id: true,
  workOrderNo: true,
  kind: true,
  itemLabel: true,
  title: true,
  priority: true,
  status: true,
  route: true,
  dueOn: true,
  createdAt: true,
  updatedAt: true,
  closedAt: true,
  assignee: person,
  repairContact: { select: { id: true, name: true, company: true, phone: true } },
  complaint: { select: { id: true, complaintNo: true, status: true, raisedBy: { select: { id: true, name: true, reportingToId: true } } } },
  asset: { select: { id: true, assetNo: true, barcode: true } },
};

const findRows = (where) => prisma.workOrder.findMany({ where, select: listSelect, orderBy: { id: "desc" } });


function scope(user) {
  if (seesAll(user)) return {};
  const or = [{ assigneeId: user.id }];
  if (user.role === ROLES.MANAGER) or.push({ complaint: { raisedBy: { reportingToId: user.id } } });
  return { OR: or };
}


export async function list(user) {
  if (seesAll(user)) return cached("work-orders:list:all", TTL, () => findRows({}), { tags: TAGS });
  const key = user.role === ROLES.MANAGER ? `work-orders:list:manager:${user.id}` : `work-orders:list:mine:${user.id}`;
  return cached(key, TTL, () => findRows(scope(user)), { tags: TAGS });
}

const loadDetail = (id) =>
  prisma.workOrder.findUnique({
    where: { id },
    select: {
      ...listSelect,
      details: true,
      workNote: true,
      cost: true,
      startedAt: true,
      sentToAccountsAt: true,
      openedBy: person,
      repairContact: contact,
      
      
      complaint: {
        select: {
          id: true,
          complaintNo: true,
          kind: true,
          status: true,
          title: true,
          description: true,
          priority: true,
          createdAt: true,
          raisedBy: { select: { id: true, name: true, email: true, image: true, reportingToId: true } },
          attachments: { orderBy: { id: "asc" }, select: { id: true, url: true, thumbnailUrl: true, fileType: true, mimeType: true, name: true } },
        },
      },
      asset: {
        select: { id: true, assetNo: true, barcode: true, serialNumber: true, warrantyTill: true, product: { select: { brand: true, productName: true } } },
      },
      licenseSeat: { select: { id: true, license: { select: { product: { select: { brand: true, productName: true } } } } } },
      timeline: { orderBy: { id: "asc" }, select: { id: true, event: true, eventTime: true, eventBy: { select: { id: true, name: true } } } },
    },
  });


export async function getById(idParam, user) {
  const id = toId(idParam);
  const w = await cached(`work-orders:detail:${id}`, TTL, () => loadDetail(id), { tags: TAGS });
  
  if (!w || !canSee(w, user)) throw ApiError.notFound("Work order not found");
  const mine = w.assignee?.id === user.id;
  const live = LIVE.includes(w.status);
  
  
  const drives = live && ((mine && works(user)) || manages(user));
  return {
    ...w,
    cost: w.cost === null ? null : Number(w.cost),
    can: {
      manage: manages(user),
      work: Boolean(drives),
      cancel: manages(user) && live,
      mine,
      
      sendToAccounts: manages(user) && w.route !== ROUTES.INTERNAL && w.status !== STATUS.CANCELLED && !w.sentToAccountsAt,
      unsendFromAccounts: manages(user) && Boolean(w.sentToAccountsAt),
    },
  };
}


export const openCount = (user) =>
  cached(
    `work-orders:open:${seesAll(user) ? "all" : user.id}`,
    60,
    () => prisma.workOrder.count({ where: { ...scope(user), status: { in: LIVE } } }),
    { tags: TAGS },
  );




async function fixer({ route, assigneeId, repairContactId }, { warrantyTill } = {}) {
  if (!Object.values(ROUTES).includes(route)) throw ApiError.badRequest(`Choose how it gets fixed: ${Object.values(ROUTES).join(", ")}`);
  if (route === ROUTES.INTERNAL) {
    const u = await prisma.user.findFirst({
      where: { id: typeof assigneeId === "string" ? assigneeId : "", status: USER_STATUS.ACTIVE },
      select: { id: true, name: true },
    });
    if (!u) throw ApiError.badRequest("Choose who in-house is doing it");
    return { data: { route, assigneeId: u.id, repairContactId: null }, who: u.name };
  }
  
  if (route === ROUTES.WARRANTY && !(warrantyTill && new Date(warrantyTill) > new Date())) {
    throw ApiError.badRequest("This isn't under warranty, so the brand won't cover it. Pick an authorised centre or a local shop.");
  }
  const t = await prisma.repairContact.findUnique({
    where: { id: Number(repairContactId) || 0 },
    select: { id: true, name: true, kind: true, company: true, status: true },
  });
  if (!t) throw ApiError.badRequest("Choose a repair contact");
  if (t.status !== "Active") throw ApiError.badRequest(`${t.name} is marked inactive. Pick someone else, or make them active again.`);
  if (t.kind !== ROUTE_KIND[route]) throw ApiError.badRequest(`${t.name} isn't ${ROUTE_LABEL[route]}. Pick someone from that list.`);
  return { data: { route, repairContactId: t.id, assigneeId: null }, who: t.company ? `${t.name} (${t.company})` : t.name };
}


export async function create(user, body = {}) {
  const complaintId = body.complaintId === undefined || body.complaintId === null || body.complaintId === "" ? null : toId(body.complaintId, "Complaint");
  if (complaintId ? !raisesFromComplaint(user) : !manages(user)) throw ApiError.forbidden("You can't raise a work order");

  const kind = body.kind ?? "repair";
  if (!KINDS.includes(kind)) throw ApiError.badRequest(`Kind must be one of: ${KINDS.join(", ")}`);
  const details = text(body.details);
  if (details.length > 2000) throw ApiError.badRequest("Keep the instructions under 2000 characters");
  const dueOn = body.dueOn ? new Date(body.dueOn) : null;
  if (dueOn && Number.isNaN(dueOn.getTime())) throw ApiError.badRequest("That due date doesn't look right");

  let complaint = null;
  let assetId = null;
  let licenseSeatId = null;
  let itemLabel = null;
  let title = text(body.title);
  let priority = body.priority ?? "Medium";
  let warrantyTill = null;

  if (complaintId) {
    complaint = await prisma.complaint.findUnique({
      where: { id: complaintId },
      select: {
        id: true,
        complaintNo: true,
        status: true,
        title: true,
        priority: true,
        itemLabel: true,
        assetId: true,
        licenseSeatId: true,
        raisedById: true,
        asset: { select: { warrantyTill: true } },
      },
    });
    if (!complaint) throw ApiError.notFound("Complaint not found");
    if (complaint.status === "Closed") throw ApiError.conflict("That complaint is closed");
    ({ assetId, licenseSeatId, itemLabel } = complaint);
    title = title || complaint.title;
    priority = body.priority ?? complaint.priority;
    warrantyTill = complaint.asset?.warrantyTill ?? null;
  } else {
    
    const other = text(body.other);
    if (body.assetId) {
      const a = await prisma.asset.findUnique({
        where: { id: Number(body.assetId) || 0 },
        select: { id: true, assetNo: true, warrantyTill: true, product: { select: { brand: true, productName: true } } },
      });
      if (!a) throw ApiError.badRequest("That asset doesn't exist");
      [assetId, itemLabel, warrantyTill] = [a.id, `${a.assetNo} · ${a.product.brand} ${a.product.productName}`, a.warrantyTill];
    } else if (body.licenseSeatId) {
      const s = await prisma.licenseSeat.findUnique({
        where: { id: Number(body.licenseSeatId) || 0 },
        select: { id: true, license: { select: { product: { select: { brand: true, productName: true } } } } },
      });
      if (!s) throw ApiError.badRequest("That software seat doesn't exist");
      [licenseSeatId, itemLabel] = [s.id, `${s.license.product.brand} ${s.license.product.productName}`];
    } else if (other.length >= 2 && other.length <= 80) {
      itemLabel = `Other: ${other}`;
    } else {
      throw ApiError.badRequest("Pick the item, or name it under Other (2 to 80 characters)");
    }
    if (title.length < 3 || title.length > 120) throw ApiError.badRequest("Give it a short title (3 to 120 characters)");
  }
  if (!PRIORITIES.includes(priority)) throw ApiError.badRequest(`Priority must be one of: ${PRIORITIES.join(", ")}`);

  const { data, who } = await fixer(body, { warrantyTill });

  const created = await prisma.$transaction(async (tx) => {
    const w = await tx.workOrder.create({
      data: {
        complaintId,
        assetId,
        licenseSeatId,
        itemLabel,
        kind,
        title,
        details: details || null,
        priority,
        status: STATUS.OPEN,
        ...data,
        dueOn,
        openedById: user.id,
        timeline: { create: { event: `Raised and sent to ${ROUTE_LABEL[data.route]}: ${who}`, eventById: user.id } },
      },
      select: { id: true },
    });
    
    const numbered = await tx.workOrder.update({
      where: { id: w.id },
      data: { workOrderNo: `WO-${String(w.id).padStart(5, "0")}` },
      select: { id: true, workOrderNo: true },
    });
    
    if (complaint && complaint.status === "Open") {
      await tx.complaint.update({
        where: { id: complaint.id },
        data: { status: "In progress", timeline: { create: { event: `Status Open → In progress (${numbered.workOrderNo})`, eventById: user.id } } },
      });
    }
    if (complaint) {
      await tx.complaintTimeline.create({
        data: { complaintId: complaint.id, event: `${numbered.workOrderNo} raised: ${ROUTE_LABEL[data.route]} — ${who}`, eventById: user.id },
      });
    }
    return numbered;
  });
  await bump(TAG.WORK_ORDERS, TAG.COMPLAINTS);

  const link = `/work-orders/${created.id}`;
  
  if (data.assigneeId) {
    await notify([data.assigneeId], {
      kind: "work_order",
      title: `${created.workOrderNo} is yours: ${title}`,
      body: `${user.name} sent it to you · ${itemLabel}`,
      link,
      actorId: user.id,
    });
  }
  
  if (complaint) {
    await notify([complaint.raisedById], {
      kind: "complaint",
      title: "Someone is on your complaint",
      body: `Sent to ${ROUTE_LABEL[data.route]}: ${who}.`,
      link: `/complaints/${complaint.id}`,
      actorId: user.id,
    });
  } else {
    
    await notifyPermission("workorders.manage", {
      kind: "work_order",
      title: `${created.workOrderNo} raised: ${KIND_LABEL[kind]}`,
      body: `${itemLabel} → ${who}`,
      link,
      actorId: user.id,
    });
  }
  return created;
}




async function settle(tx, complaintId, actor) {
  if (!complaintId) return null;
  const c = await tx.complaint.findUnique({ where: { id: complaintId }, select: { id: true, status: true, raisedById: true } });
  if (!c || c.status === "Closed") return null;

  const jobs = await tx.workOrder.findMany({
    where: { complaintId },
    select: { id: true, workOrderNo: true, status: true, workNote: true },
    orderBy: { id: "desc" },
  });
  const live = jobs.filter((j) => LIVE.includes(j.status));
  const done = jobs.filter((j) => j.status === STATUS.DONE);

  let status = c.status;
  let note;
  if (live.length) status = "In progress";
  else if (done.length) [status, note] = ["Resolved", done[0].workNote];
  else if (jobs.length) status = "Open"; 

  if (status === c.status) return null;
  const resolved = status === "Resolved";
  await tx.complaint.update({
    where: { id: c.id },
    data: {
      status,
      ...(resolved && { resolutionNote: note || null, resolvedAt: new Date() }),
      ...(!resolved && { resolvedAt: null }),
      timeline: {
        create: {
          event: resolved
            ? `Resolved by ${done[0].workOrderNo}: ${note || "no note"}`
            : status === "Open"
              ? "Back to Open: every work order on it was cancelled"
              : `Status ${c.status} → ${status}`,
          eventById: actor.id,
        },
      },
    },
  });
  return { status, note: note || null, raisedById: c.raisedById, workOrderNo: done[0]?.workOrderNo ?? null };
}




export async function update(idParam, user, body = {}) {
  const id = toId(idParam);
  const w = await prisma.workOrder.findUnique({
    where: { id },
    select: {
      id: true,
      workOrderNo: true,
      status: true,
      priority: true,
      route: true,
      title: true,
      itemLabel: true,
      workNote: true,
      dueOn: true,
      details: true,
      cost: true,
      complaintId: true,
      openedById: true,
      assignee: { select: { id: true, name: true } },
      complaint: { select: { id: true, raisedBy: { select: { id: true, reportingToId: true } } } },
    },
  });
  if (!w || !canSee(w, user)) throw ApiError.notFound("Work order not found");

  const mine = w.assignee?.id === user.id;
  const runs = manages(user);
  
  
  if (!runs && !(mine && works(user))) throw ApiError.forbidden("This isn't your work order");
  if (FINISHED.includes(w.status)) throw ApiError.conflict(`${w.workOrderNo} is already ${w.status.toLowerCase()}`);

  const status = body.status ?? w.status;
  if (!STATUSES.includes(status)) throw ApiError.badRequest(`Status must be one of: ${STATUSES.join(", ")}`);
  if (status === STATUS.CANCELLED) throw ApiError.badRequest("Use the cancel action to cancel a work order");

  const note = body.workNote === undefined ? undefined : text(body.workNote);
  if (note !== undefined && note.length > 1000) throw ApiError.badRequest("Keep the note under 1000 characters");
  if (status === STATUS.DONE && !(note ?? w.workNote)) throw ApiError.badRequest("Say what you did before marking it done");

  const priority = body.priority ?? w.priority;
  if (!PRIORITIES.includes(priority)) throw ApiError.badRequest(`Priority must be one of: ${PRIORITIES.join(", ")}`);
  if (!runs && (body.priority !== undefined || body.dueOn !== undefined || body.details !== undefined)) {
    throw ApiError.forbidden("Only whoever runs work orders can change the priority, the due date or the instructions");
  }
  let cost;
  if (body.cost !== undefined) {
    if (body.cost === null || body.cost === "") cost = null;
    else {
      const n = Number(body.cost);
      if (!Number.isFinite(n) || n < 0 || n > 9_999_999_999) throw ApiError.badRequest("That cost doesn't look right");
      cost = n;
    }
  }
  let dueOn;
  if (body.dueOn !== undefined) {
    dueOn = body.dueOn ? new Date(body.dueOn) : null;
    if (dueOn && Number.isNaN(dueOn.getTime())) throw ApiError.badRequest("That due date doesn't look right");
  }
  const details = body.details === undefined ? undefined : text(body.details) || null;

  const events = [];
  if (status !== w.status) events.push(status === STATUS.DONE ? `Done: ${note ?? w.workNote}` : `Status ${w.status} → ${status}`);
  else if (note !== undefined && note !== (w.workNote ?? "")) events.push(`Note: ${note}`);
  if (priority !== w.priority) events.push(`Priority ${w.priority} → ${priority}`);
  if (cost !== undefined && Number(cost ?? -1) !== Number(w.cost ?? -1)) events.push(cost === null ? "Cost cleared" : `Cost ₹${cost}`);
  if (dueOn !== undefined && String(dueOn) !== String(w.dueOn)) events.push(dueOn ? `Due ${dueOn.toISOString().slice(0, 10)}` : "Due date cleared");
  if (details !== undefined && details !== w.details) events.push("Instructions updated");
  if (!events.length) return getById(id, user);

  const done = status === STATUS.DONE && w.status !== STATUS.DONE;
  const started = status === STATUS.IN_PROGRESS && w.status === STATUS.OPEN;

  const after = await prisma.$transaction(async (tx) => {
    await tx.workOrder.update({
      where: { id },
      data: {
        status,
        priority,
        ...(note !== undefined && { workNote: note || null }),
        ...(cost !== undefined && { cost }),
        ...(dueOn !== undefined && { dueOn }),
        ...(details !== undefined && { details }),
        ...(started && { startedAt: new Date() }),
        ...(done && { closedAt: new Date() }),
        timeline: { create: events.map((event) => ({ event, eventById: user.id })) },
      },
    });
    
    
    if (done) await closeVisitForWorkOrder(tx, id, { cost: cost ?? null });
    return settle(tx, w.complaintId, user);
  });
  await bump(TAG.WORK_ORDERS, TAG.COMPLAINTS, TAG.MAINTENANCE);

  const link = `/work-orders/${id}`;
  if (done) {
    
    await notifyPermission("workorders.manage", {
      kind: "work_order",
      title: `${w.workOrderNo} done: ${w.title}`,
      body: `${user.name} · ${note ?? w.workNote ?? ""}`.trim(),
      link,
      actorId: user.id,
    });
    
    if (after?.status === "Resolved") {
      await notify([after.raisedById], {
        kind: "complaint",
        title: "Your complaint is fixed",
        body: after.note,
        link: `/complaints/${w.complaintId}`,
        actorId: user.id,
      });
    }
  } else if (status !== w.status && w.assignee && !mine) {
    
    await notify([w.assignee.id], { kind: "work_order", title: `${w.workOrderNo} is now ${status.toLowerCase()}`, body: w.itemLabel, link, actorId: user.id });
  }
  return getById(id, user);
}


export async function reassign(idParam, user, body = {}) {
  const id = toId(idParam);
  if (!manages(user)) throw ApiError.forbidden("You can't hand a work order over");
  const w = await prisma.workOrder.findUnique({
    where: { id },
    select: {
      id: true,
      workOrderNo: true,
      status: true,
      title: true,
      itemLabel: true,
      route: true,
      assigneeId: true,
      repairContactId: true,
      asset: { select: { warrantyTill: true } },
    },
  });
  if (!w) throw ApiError.notFound("Work order not found");
  if (FINISHED.includes(w.status)) throw ApiError.conflict(`${w.workOrderNo} is already ${w.status.toLowerCase()}`);

  const { data, who } = await fixer(body, { warrantyTill: w.asset?.warrantyTill ?? null });
  
  const same = data.route === w.route && (data.assigneeId ?? null) === w.assigneeId && (data.repairContactId ?? null) === w.repairContactId;
  if (same) return getById(id, user);

  await prisma.workOrder.update({
    where: { id },
    data: { ...data, timeline: { create: { event: `Handed over to ${ROUTE_LABEL[data.route]}: ${who}`, eventById: user.id } } },
  });
  await bump(TAG.WORK_ORDERS);

  const link = `/work-orders/${id}`;
  if (data.assigneeId) {
    await notify([data.assigneeId], {
      kind: "work_order",
      title: `${w.workOrderNo} is yours: ${w.title}`,
      body: `${user.name} handed it to you · ${w.itemLabel}`,
      link,
      actorId: user.id,
    });
  }
  if (w.assigneeId && w.assigneeId !== data.assigneeId) {
    await notify([w.assigneeId], { kind: "work_order", title: `${w.workOrderNo} went to someone else`, body: `Now with ${who}.`, link, actorId: user.id });
  }
  return getById(id, user);
}


export async function cancel(idParam, user, body = {}) {
  const id = toId(idParam);
  if (!manages(user)) throw ApiError.forbidden("You can't cancel a work order");
  const w = await prisma.workOrder.findUnique({
    where: { id },
    select: { id: true, workOrderNo: true, status: true, title: true, complaintId: true, assigneeId: true },
  });
  if (!w) throw ApiError.notFound("Work order not found");
  if (FINISHED.includes(w.status)) throw ApiError.conflict(`${w.workOrderNo} is already ${w.status.toLowerCase()}`);
  const why = text(body.reason);
  if (why.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  const bills = await prisma.bill.findMany({
    where: { workOrderId: id, status: { in: [...BILL_LIVE, BILL_STATUS.PAID] } },
    select: { id: true, billNo: true, status: true },
  });
  const paid = bills.filter((b) => b.status === BILL_STATUS.PAID);
  if (paid.length) {
    const names = paid.map((b) => b.billNo).filter(Boolean).join(", ");
    throw ApiError.conflict(
      `${w.workOrderNo} has already been paid for${names ? ` on ${names}` : ""}, so it can't be cancelled. Close it as done instead.`,
    );
  }
  const openBills = bills.filter((b) => b.status !== BILL_STATUS.PAID);

  await prisma.$transaction(async (tx) => {
    await tx.workOrder.update({
      where: { id },
      data: {
        status: STATUS.CANCELLED,
        closedAt: new Date(),
        timeline: { create: { event: why ? `Cancelled: ${why}` : "Cancelled", eventById: user.id } },
      },
    });
    if (openBills.length) {
      await tx.billTimeline.createMany({
        data: openBills.map((b) => ({
          billId: b.id,
          event: why ? `${w.workOrderNo} was cancelled: ${why}` : `${w.workOrderNo} was cancelled`,
          eventById: user.id,
        })),
      });
    }
    await settle(tx, w.complaintId, user);
  });
  await bump(TAG.WORK_ORDERS, TAG.COMPLAINTS);
  if (openBills.length) {
    await bump(TAG.BILLS);
    const names = openBills.map((b) => b.billNo).filter(Boolean).join(", ");
    const count = openBills.length === 1 ? "A bill" : `${openBills.length} bills`;
    await notifyPermission("bills.manage", {
      kind: "bill",
      title: `${w.workOrderNo} was cancelled with a bill still on it`,
      body: `${count} for ${w.title}${names ? ` (${names})` : ""} is still open. Cancel it if we are not paying for this one.`,
      link: `/work-orders/${id}`,
      actorId: user.id,
    });
  }
  if (w.assigneeId) {
    await notify([w.assigneeId], {
      kind: "work_order",
      title: `${w.workOrderNo} was cancelled`,
      body: why || `${user.name} called it off.`,
      link: `/work-orders/${id}`,
      actorId: user.id,
    });
  }
  
  if (w.complaintId) {
    const still = await prisma.workOrder.count({ where: { complaintId: w.complaintId, status: { in: LIVE } } });
    const settled = await prisma.complaint.findUnique({ where: { id: w.complaintId }, select: { complaintNo: true, status: true } });
    if (!still && settled?.status === "Open") {
      await notifyPermission("complaints.assign", {
        kind: "complaint",
        title: `${settled.complaintNo} needs somebody again`,
        body: `${w.workOrderNo} was cancelled, so nothing is running on it.`,
        link: `/complaints/${w.complaintId}`,
        actorId: user.id,
      });
    }
  }
  return getById(id, user);
}




export async function sendToAccounts(idParam, user, body = {}) {
  const id = toId(idParam);
  if (!manages(user)) throw ApiError.forbidden("You can't send a work order to accounts");

  const w = await prisma.workOrder.findUnique({
    where: { id },
    select: {
      id: true,
      workOrderNo: true,
      status: true,
      route: true,
      title: true,
      itemLabel: true,
      sentToAccountsAt: true,
      repairContact: { select: { name: true, company: true } },
    },
  });
  if (!w) throw ApiError.notFound("Work order not found");
  if (w.route === ROUTES.INTERNAL) {
    throw ApiError.badRequest(`${w.workOrderNo} is being done in-house, so there is nothing to bill — our own people are on salary.`);
  }
  if (w.status === STATUS.CANCELLED) throw ApiError.conflict(`${w.workOrderNo} was cancelled`);
  if (w.sentToAccountsAt) throw ApiError.conflict(`${w.workOrderNo} is already with accounts`);

  const note = text(body.note);
  if (note.length > 500) throw ApiError.badRequest("Keep the note under 500 characters");

  const who = w.repairContact ? (w.repairContact.company ? `${w.repairContact.name} (${w.repairContact.company})` : w.repairContact.name) : ROUTE_LABEL[w.route];

  await prisma.workOrder.update({
    where: { id },
    data: {
      sentToAccountsAt: new Date(),
      timeline: { create: { event: note ? `Sent to accounts: ${note}` : "Sent to accounts", eventById: user.id } },
    },
  });
  await bump(TAG.WORK_ORDERS, TAG.BILLS);

  await notifyPermission("bills.manage", {
    kind: "bill",
    title: `${w.workOrderNo} is coming to you: ${w.title}`,
    body: `${w.itemLabel} · ${ROUTE_LABEL[w.route]} — ${who}${note ? ` · ${note}` : ""}`,
    link: `/work-orders/${id}`,
    actorId: user.id,
  });

  return getById(id, user);
}


export async function unsendFromAccounts(idParam, user, body = {}) {
  const id = toId(idParam);
  if (!manages(user)) throw ApiError.forbidden("You can't take a work order back from accounts");

  const w = await prisma.workOrder.findUnique({
    where: { id },
    select: { id: true, workOrderNo: true, title: true, sentToAccountsAt: true },
  });
  if (!w) throw ApiError.notFound("Work order not found");
  if (!w.sentToAccountsAt) throw ApiError.conflict(`${w.workOrderNo} was never sent to accounts`);

  const bills = await prisma.bill.findMany({
    where: { workOrderId: id, status: { in: [...BILL_LIVE, BILL_STATUS.PAID] } },
    select: { billNo: true },
  });
  if (bills.length) {
    const names = bills.map((b) => b.billNo).filter(Boolean).join(", ");
    throw ApiError.conflict(
      `Accounts have already started on ${w.workOrderNo}${names ? ` (${names})` : ""}, so it can't be taken back. Ask them to cancel the bill first.`,
    );
  }

  const note = text(body.note);
  if (note.length > 500) throw ApiError.badRequest("Keep the note under 500 characters");

  await prisma.workOrder.update({
    where: { id },
    data: {
      sentToAccountsAt: null,
      timeline: { create: { event: note ? `Taken back from accounts: ${note}` : "Taken back from accounts", eventById: user.id } },
    },
  });
  await bump(TAG.WORK_ORDERS, TAG.BILLS);

  await notifyPermission("bills.manage", {
    kind: "bill",
    title: `${w.workOrderNo} is off your list again`,
    body: `${user.name} took it back${note ? ` · ${note}` : ""}. Nothing to bill for ${w.title} for now.`,
    link: `/work-orders/${id}`,
    actorId: user.id,
  });

  return getById(id, user);
}


export async function handOffWorkOrders(tx, userId, actorId) {
  const jobs = await tx.workOrder.findMany({ where: { assigneeId: userId, status: { in: LIVE } }, select: { id: true } });
  if (!jobs.length) return 0;
  const ids = jobs.map((j) => j.id);
  await tx.workOrder.updateMany({ where: { id: { in: ids } }, data: { assigneeId: null } });
  await tx.workOrderTimeline.createMany({
    data: ids.map((workOrderId) => ({ workOrderId, event: "Back with the admin: whoever was on it is no longer available", eventById: actorId ?? null })),
  });
  return ids.length;
}
