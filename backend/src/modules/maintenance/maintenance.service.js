import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { clean, num, text } from "../../lib/gst.js";




export const KINDS = Object.freeze(["amc", "warranty", "inhouse", "vendor"]);
export const KIND_LABEL = Object.freeze({
  amc: "AMC",
  warranty: "Warranty service",
  inhouse: "In-house",
  vendor: "Vendor visit",
});

export const PLAN = Object.freeze({ ACTIVE: "Active", ENDED: "Ended", CANCELLED: "Cancelled" });

export const VISIT = Object.freeze({ DUE: "Due", DONE: "Done", SKIPPED: "Skipped" });

export const SOURCES = Object.freeze(["grn", "workorder", "manual"]);


const MAX_MONTHS = 120;

const MAX_VISITS = 120;

const SOON_DAYS = 60;

const TTL = 120;
const TAGS = [TAG.MAINTENANCE, TAG.INVENTORY, TAG.WORK_ORDERS, TAG.USERS];

const views = (user) => can(user, "maintenance.view") || can(user, "maintenance.manage");
const manages = (user) => can(user, "maintenance.manage");

const person = { select: { id: true, name: true, image: true } };

export function toId(value, what = "Maintenance plan") {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}




export const startOfDay = (d) => {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
};






export function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d;
}






export function dueDates(startsOn, endsOn, intervalMonths) {
  const out = [];
  const end = startOfDay(endsOn);
  for (let n = 1; n <= MAX_VISITS; n++) {
    const when = startOfDay(addMonths(startsOn, intervalMonths * n));
    if (when > end) break;
    out.push(when);
  }
  return out;
}


const isLate = (v) => v.status === VISIT.DUE && startOfDay(v.dueOn) < startOfDay(new Date());

const visitState = (v) => (v.status === VISIT.DUE && isLate(v) ? "Late" : v.status);


export const daysAway = (date) => Math.round((startOfDay(date).getTime() - startOfDay(new Date()).getTime()) / 86_400_000);




function readPlanBody(body, { creating }) {
  const data = {};

  if (creating || body.kind !== undefined) {
    const kind = text(body.kind);
    if (!KINDS.includes(kind)) throw ApiError.badRequest(`Pick what kind of maintenance it is: ${KINDS.map((k) => KIND_LABEL[k]).join(", ")}`);
    data.kind = kind;
  }

  if (creating || body.startsOn !== undefined || body.months !== undefined || body.endsOn !== undefined) {
    const startsOn = body.startsOn ? startOfDay(new Date(body.startsOn)) : startOfDay(new Date());
    if (Number.isNaN(startsOn.getTime())) throw ApiError.badRequest("That start date doesn't look right");

    let endsOn;
    if (body.endsOn) {
      endsOn = startOfDay(new Date(body.endsOn));
      if (Number.isNaN(endsOn.getTime())) throw ApiError.badRequest("That end date doesn't look right");
    } else {
      const months = Number(body.months);
      if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) {
        throw ApiError.badRequest(`How long it runs has to be 1 to ${MAX_MONTHS} months`);
      }
      endsOn = addMonths(startsOn, months);
    }
    if (endsOn <= startsOn) throw ApiError.badRequest("The end date has to be after the start date");
    data.startsOn = startsOn;
    data.endsOn = endsOn;
  }

  if (creating || body.intervalMonths !== undefined) {
    const every = Number(body.intervalMonths);
    if (!Number.isInteger(every) || every < 1 || every > 60) throw ApiError.badRequest("Service every 1 to 60 months");
    data.intervalMonths = every;
  }

  if (body.notes !== undefined) {
    const notes = clean(body.notes);
    if (notes && notes.length > 1000) throw ApiError.badRequest("Keep the notes under 1000 characters");
    data.notes = notes;
  }


  if (data.startsOn && data.intervalMonths) {
    const span = dueDates(data.startsOn, data.endsOn, data.intervalMonths);
    if (!span.length) {
      throw ApiError.badRequest("Nothing would ever fall due — the gap between services is longer than the whole plan");
    }
  }
  return data;
}




const planSelect = {
  id: true,
  planNo: true,
  kind: true,
  startsOn: true,
  endsOn: true,
  intervalMonths: true,
  source: true,
  status: true,
  notes: true,
  createdAt: true,
  createdBy: person,
  vendor: { select: { id: true, name: true, company: true, phone: true } },
  purchaseOrder: { select: { id: true, poNo: true } },
  grn: { select: { id: true, grnNo: true } },
  asset: {
    select: {
      id: true,
      assetNo: true,
      barcode: true,
      serialNumber: true,
      status: true,
      assignedTo: person,
      product: { select: { id: true, brand: true, productName: true, model: true } },
    },
  },
  visits: {
    orderBy: { dueOn: "asc" },
    select: {
      id: true,
      dueOn: true,
      doneOn: true,
      status: true,
      note: true,
      cost: true,
      workOrder: { select: { id: true, workOrderNo: true, status: true } },
    },
  },
};

const shapeVisit = (v) => ({ ...v, cost: num(v.cost), state: visitState(v), daysAway: daysAway(v.dueOn) });

function shapePlan(p) {
  const visits = p.visits.map(shapeVisit);
  const done = visits.filter((v) => v.status === VISIT.DONE).length;
  const late = visits.filter((v) => v.state === "Late").length;
  const next = visits.find((v) => v.status === VISIT.DUE) ?? null;
  return {
    ...p,
    kindLabel: KIND_LABEL[p.kind] ?? p.kind,
    label: `${p.asset.product.brand} ${p.asset.product.productName}`,
    visits,
    total: visits.length,
    done,
    late,
    next,
    endsInDays: daysAway(p.endsOn),
    expiringSoon: p.status === PLAN.ACTIVE && daysAway(p.endsOn) >= 0 && daysAway(p.endsOn) <= SOON_DAYS,
  };
}






export async function calendar(user, { from, to } = {}) {
  if (!views(user)) throw ApiError.forbidden("You can't see the maintenance calendar");

  const start = from ? startOfDay(new Date(from)) : startOfDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  if (Number.isNaN(start.getTime())) throw ApiError.badRequest("That from date doesn't look right");
  const end = to ? startOfDay(new Date(to)) : addMonths(start, 1);
  if (Number.isNaN(end.getTime())) throw ApiError.badRequest("That to date doesn't look right");
  if (end <= start) throw ApiError.badRequest("The to date has to be after the from date");

  const key = `maintenance:calendar:${start.toISOString().slice(0, 10)}:${end.toISOString().slice(0, 10)}`;
  return cached(
    key,
    TTL,
    async () => {
      const rows = await prisma.maintenanceVisit.findMany({
        where: {
          plan: { status: PLAN.ACTIVE },

          OR: [{ dueOn: { gte: start, lt: end } }, { status: VISIT.DUE, dueOn: { lt: startOfDay(new Date()) } }],
        },
        orderBy: [{ dueOn: "asc" }, { id: "asc" }],
        select: {
          id: true,
          dueOn: true,
          doneOn: true,
          status: true,
          workOrder: { select: { id: true, workOrderNo: true, status: true } },
          plan: {
            select: {
              id: true,
              planNo: true,
              kind: true,
              vendor: { select: { id: true, name: true } },
            },
          },
          asset: {
            select: {
              id: true,
              assetNo: true,
              status: true,
              assignedTo: person,
              product: { select: { id: true, brand: true, productName: true } },
            },
          },
        },
      });

      return rows.map((v) => ({
        id: v.id,
        dueOn: v.dueOn,
        doneOn: v.doneOn,
        status: v.status,
        state: visitState(v),
        daysAway: daysAway(v.dueOn),
        planId: v.plan.id,
        planNo: v.plan.planNo,
        kind: v.plan.kind,
        kindLabel: KIND_LABEL[v.plan.kind] ?? v.plan.kind,
        vendor: v.plan.vendor?.name ?? null,
        workOrder: v.workOrder,
        assetId: v.asset.id,
        assetNo: v.asset.assetNo,
        assetStatus: v.asset.status,
        holder: v.asset.assignedTo?.name ?? null,
        productId: v.asset.product.id,
        label: `${v.asset.product.brand} ${v.asset.product.productName}`,
      }));
    },
    { tags: TAGS },
  );
}




export async function overview(user) {
  if (!views(user)) throw ApiError.forbidden("You can't see the maintenance calendar");
  return cached(
    "maintenance:overview",
    TTL,
    async () => {
      const today = startOfDay(new Date());
      const soon = new Date(today.getTime() + SOON_DAYS * 86_400_000);
      const [late, dueSoon, plans, expiring, noPlan] = await Promise.all([
        prisma.maintenanceVisit.count({ where: { status: VISIT.DUE, dueOn: { lt: today }, plan: { status: PLAN.ACTIVE } } }),
        prisma.maintenanceVisit.count({ where: { status: VISIT.DUE, dueOn: { gte: today, lte: soon }, plan: { status: PLAN.ACTIVE } } }),
        prisma.maintenancePlan.count({ where: { status: PLAN.ACTIVE } }),
        prisma.maintenancePlan.count({ where: { status: PLAN.ACTIVE, endsOn: { gte: today, lte: soon } } }),
        prisma.asset.count({ where: { pmPlans: { none: { status: PLAN.ACTIVE } } } }),
      ]);
      return { late, dueSoon, plans, expiring, noPlan };
    },
    { tags: TAGS },
  );
}


export const openCount = async (user) => {
  if (!views(user)) return 0;
  return cached(
    "maintenance:open",
    60,
    () =>
      prisma.maintenanceVisit.count({
        where: { status: VISIT.DUE, dueOn: { lte: startOfDay(new Date()) }, plan: { status: PLAN.ACTIVE } },
      }),
    { tags: TAGS },
  );
};




export async function list(user) {
  if (!views(user)) throw ApiError.forbidden("You can't see maintenance plans");
  const rows = await cached(
    "maintenance:plans",
    TTL,
    () => prisma.maintenancePlan.findMany({ select: planSelect, orderBy: { id: "desc" } }).then((p) => p.map(shapePlan)),
    { tags: TAGS },
  );
  return rows;
}


export async function getById(idParam, user) {
  if (!views(user)) throw ApiError.forbidden("You can't see maintenance plans");
  const id = toId(idParam);
  const p = await cached(`maintenance:plan:${id}`, TTL, () => prisma.maintenancePlan.findUnique({ where: { id }, select: planSelect }), { tags: TAGS });
  if (!p) throw ApiError.notFound("Maintenance plan not found");
  return {
    ...shapePlan(p),
    can: {
      edit: manages(user) && p.status === PLAN.ACTIVE,
      cancel: manages(user) && p.status === PLAN.ACTIVE,
      addVisit: manages(user) && p.status === PLAN.ACTIVE,
    },
  };
}


export async function forAsset(assetIdParam, user) {
  if (!views(user)) return null;
  const assetId = toId(assetIdParam, "Asset");
  const rows = await cached(
    `maintenance:asset:${assetId}`,
    TTL,
    () => prisma.maintenancePlan.findMany({ where: { assetId }, select: planSelect, orderBy: { id: "desc" } }).then((p) => p.map(shapePlan)),
    { tags: TAGS },
  );
  return { plans: rows, can: { add: manages(user) } };
}




async function makePlan(tx, { assetId, data, source, vendorId = null, purchaseOrderId = null, grnId = null, createdById = null }) {
  const plan = await tx.maintenancePlan.create({
    data: { assetId, ...data, source, vendorId, purchaseOrderId, grnId, createdById, status: PLAN.ACTIVE },
    select: { id: true },
  });
  const planNo = `PM-${String(plan.id).padStart(5, "0")}`;
  await tx.maintenancePlan.update({ where: { id: plan.id }, data: { planNo } });

  const dates = dueDates(data.startsOn, data.endsOn, data.intervalMonths);
  if (dates.length) {
    await tx.maintenanceVisit.createMany({
      data: dates.map((dueOn) => ({ planId: plan.id, assetId, dueOn, status: VISIT.DUE })),
      skipDuplicates: true,
    });
  }
  return { id: plan.id, planNo, visits: dates.length };
}






export async function create(user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't plan maintenance");

  const assetId = toId(body.assetId, "Asset");
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    select: { id: true, assetNo: true, vendorId: true, product: { select: { brand: true, productName: true } }, pmPlans: { where: { status: PLAN.ACTIVE }, select: { planNo: true } } },
  });
  if (!asset) throw ApiError.notFound("Asset not found");
  if (asset.pmPlans.length) {
    throw ApiError.conflict(`${asset.assetNo} is already on ${asset.pmPlans[0].planNo}. Add a visit to that plan, or cancel it first.`);
  }

  const data = readPlanBody(body, { creating: true });

  let vendorId = null;
  if (body.vendorId !== undefined && body.vendorId !== null && body.vendorId !== "") {
    vendorId = toId(body.vendorId, "Vendor");
    const v = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
    if (!v) throw ApiError.badRequest("That vendor doesn't exist");
  } else if (data.kind !== "inhouse") {

    vendorId = asset.vendorId;
  }

  const made = await prisma.$transaction((tx) => makePlan(tx, { assetId, data, source: "manual", vendorId, createdById: user.id }));

  await bump(TAG.MAINTENANCE);
  return { ...made, assetNo: asset.assetNo };
}






export async function fromWorkOrder(workOrderIdParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't plan maintenance");
  const workOrderId = toId(workOrderIdParam, "Work order");

  const w = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    select: {
      id: true,
      workOrderNo: true,
      assigneeId: true,
      assetId: true,
      itemLabel: true,
      asset: { select: { id: true, assetNo: true, vendorId: true, pmPlans: { where: { status: PLAN.ACTIVE }, select: { id: true, planNo: true, endsOn: true } } } },
    },
  });
  if (!w) throw ApiError.notFound("Work order not found");
  if (!w.assetId || !w.asset) throw ApiError.badRequest("This work order isn't against a particular asset, so there is nothing to put on a schedule");

  const existing = w.asset.pmPlans[0] ?? null;



  if (existing) {
    const dueOn = startOfDay(new Date(body.dueOn ?? Date.now()));
    if (Number.isNaN(dueOn.getTime())) throw ApiError.badRequest("That date doesn't look right");
    if (dueOn < startOfDay(new Date())) throw ApiError.badRequest("Pick a date from today onwards");
    const note = clean(body.note);
    if (note && note.length > 500) throw ApiError.badRequest("Keep the note under 500 characters");

    const visit = await prisma.maintenanceVisit.upsert({
      where: { planId_dueOn: { planId: existing.id, dueOn } },
      update: { note },
      create: { planId: existing.id, assetId: w.assetId, dueOn, status: VISIT.DUE, note },
      select: { id: true, dueOn: true },
    });
    await prisma.workOrderTimeline.create({
      data: { workOrderId, event: `Added a service on ${dueOn.toISOString().slice(0, 10)} to ${existing.planNo}`, eventById: user.id },
    });
    await bump(TAG.MAINTENANCE, TAG.WORK_ORDERS);
    return { planId: existing.id, planNo: existing.planNo, visitId: visit.id, added: true };
  }


  const data = readPlanBody({ kind: body.kind ?? "inhouse", ...body }, { creating: true });
  const made = await prisma.$transaction(async (tx) => {
    const plan = await makePlan(tx, {
      assetId: w.assetId,
      data,
      source: "workorder",
      vendorId: data.kind === "inhouse" ? null : w.asset.vendorId,
      createdById: user.id,
    });
    await tx.workOrderTimeline.create({
      data: { workOrderId, event: `Put ${w.asset.assetNo} on ${plan.planNo}: ${KIND_LABEL[data.kind]}, every ${data.intervalMonths} month${data.intervalMonths === 1 ? "" : "s"}`, eventById: user.id },
    });
    return plan;
  });

  await bump(TAG.MAINTENANCE, TAG.WORK_ORDERS);

  await notifyPermission("maintenance.manage", {
    kind: "work_order",
    title: `${w.asset.assetNo} is on a service schedule`,
    body: `${made.planNo}: ${KIND_LABEL[data.kind]}, ${made.visits} visit${made.visits === 1 ? "" : "s"} — raised off ${w.workOrderNo}.`,
    link: `/maintenance/${made.id}`,
    actorId: user.id,
  });
  return { ...made, added: false };
}






export async function fromGrn({ grnId, grnNo, poId, poNo, vendorId, vendorName, assets, userId }) {
  if (!assets.length) return { plans: 0, visits: 0 };


  const products = await prisma.product.findMany({
    where: { id: { in: [...new Set(assets.map((a) => a.productId))] } },
    select: { id: true, pmMonths: true, pmIntervalMonths: true },
  });
  const rule = new Map(products.map((p) => [p.id, p]));

  let plans = 0;
  let visits = 0;
  for (const asset of assets) {
    const r = rule.get(asset.productId);

    if (!r || r.pmMonths < 1 || r.pmIntervalMonths < 1) continue;
    const data = {
      kind: "warranty",
      startsOn: startOfDay(asset.receivedOn),
      endsOn: addMonths(startOfDay(asset.receivedOn), r.pmMonths),
      intervalMonths: r.pmIntervalMonths,
      notes: `Set up automatically when ${grnNo} was received from ${vendorName} (${poNo}).`,
    };
    if (!dueDates(data.startsOn, data.endsOn, data.intervalMonths).length) continue;

    const made = await prisma.$transaction((tx) =>
      makePlan(tx, { assetId: asset.id, data, source: "grn", vendorId, purchaseOrderId: poId, grnId, createdById: userId }),
    );
    plans += 1;
    visits += made.visits;
  }

  if (plans) await bump(TAG.MAINTENANCE);
  return { plans, visits };
}




export async function update(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't change a maintenance plan");
  const id = toId(idParam);
  const p = await prisma.maintenancePlan.findUnique({
    where: { id },
    select: { id: true, planNo: true, assetId: true, status: true, startsOn: true, endsOn: true, intervalMonths: true, kind: true },
  });
  if (!p) throw ApiError.notFound("Maintenance plan not found");
  if (p.status !== PLAN.ACTIVE) throw ApiError.conflict(`${p.planNo} is ${p.status.toLowerCase()}`);

  const data = readPlanBody(body, { creating: false });
  if (!Object.keys(data).length) return getById(id, user);

  const reschedule = data.startsOn !== undefined || data.intervalMonths !== undefined;

  await prisma.$transaction(async (tx) => {
    await tx.maintenancePlan.update({ where: { id }, data });
    if (!reschedule) return;


    const merged = {
      startsOn: data.startsOn ?? p.startsOn,
      endsOn: data.endsOn ?? p.endsOn,
      intervalMonths: data.intervalMonths ?? p.intervalMonths,
    };
    await tx.maintenanceVisit.deleteMany({ where: { planId: id, status: VISIT.DUE, workOrderId: null } });
    const kept = await tx.maintenanceVisit.findMany({ where: { planId: id }, select: { dueOn: true } });
    const taken = new Set(kept.map((v) => startOfDay(v.dueOn).getTime()));
    const fresh = dueDates(merged.startsOn, merged.endsOn, merged.intervalMonths).filter((d) => !taken.has(d.getTime()));
    if (fresh.length) {
      await tx.maintenanceVisit.createMany({
        data: fresh.map((dueOn) => ({ planId: id, assetId: p.assetId, dueOn, status: VISIT.DUE })),
        skipDuplicates: true,
      });
    }
  });

  await bump(TAG.MAINTENANCE);
  return getById(id, user);
}


export async function cancel(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't cancel a maintenance plan");
  const id = toId(idParam);
  const p = await prisma.maintenancePlan.findUnique({ where: { id }, select: { id: true, planNo: true, status: true } });
  if (!p) throw ApiError.notFound("Maintenance plan not found");
  if (p.status !== PLAN.ACTIVE) throw ApiError.conflict(`${p.planNo} is already ${p.status.toLowerCase()}`);

  const why = clean(body.reason);
  if (why && why.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  await prisma.$transaction(async (tx) => {
    await tx.maintenancePlan.update({
      where: { id },
      data: { status: PLAN.CANCELLED, notes: why ? `${why}` : undefined },
    });

    await tx.maintenanceVisit.deleteMany({ where: { planId: id, status: VISIT.DUE, workOrderId: null } });
  });
  await bump(TAG.MAINTENANCE);
  return { id, status: PLAN.CANCELLED };
}




export async function addVisit(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't add a service");
  const id = toId(idParam);
  const p = await prisma.maintenancePlan.findUnique({ where: { id }, select: { id: true, planNo: true, assetId: true, status: true } });
  if (!p) throw ApiError.notFound("Maintenance plan not found");
  if (p.status !== PLAN.ACTIVE) throw ApiError.conflict(`${p.planNo} is ${p.status.toLowerCase()}`);

  const dueOn = startOfDay(new Date(body.dueOn ?? Date.now()));
  if (Number.isNaN(dueOn.getTime())) throw ApiError.badRequest("That date doesn't look right");
  const note = clean(body.note);
  if (note && note.length > 500) throw ApiError.badRequest("Keep the note under 500 characters");

  const already = await prisma.maintenanceVisit.findUnique({ where: { planId_dueOn: { planId: id, dueOn } }, select: { id: true } });
  if (already) throw ApiError.conflict("There is already a service on that date");

  const visit = await prisma.maintenanceVisit.create({
    data: { planId: id, assetId: p.assetId, dueOn, status: VISIT.DUE, note },
    select: { id: true, dueOn: true },
  });
  await bump(TAG.MAINTENANCE);
  return visit;
}




const visitWith = {
  id: true,
  dueOn: true,
  status: true,
  workOrderId: true,
  assetId: true,
  plan: { select: { id: true, planNo: true, kind: true, status: true, vendor: { select: { id: true, name: true } } } },
  asset: { select: { id: true, assetNo: true, product: { select: { brand: true, productName: true } } } },
};

async function liveVisit(visitIdParam) {
  const id = toId(visitIdParam, "Service");
  const v = await prisma.maintenanceVisit.findUnique({ where: { id }, select: visitWith });
  if (!v) throw ApiError.notFound("Service not found");
  if (v.plan.status !== PLAN.ACTIVE) throw ApiError.conflict(`${v.plan.planNo} is ${v.plan.status.toLowerCase()}`);
  return v;
}






export async function raiseWorkOrder(visitIdParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't raise a maintenance work order");
  const v = await liveVisit(visitIdParam);
  if (v.status !== VISIT.DUE) throw ApiError.conflict(`That service is already ${v.status.toLowerCase()}`);
  if (v.workOrderId) throw ApiError.conflict("A work order has already been raised for that service");

  const itemLabel = `${v.asset.assetNo} · ${v.asset.product.brand} ${v.asset.product.productName}`;
  const route = v.plan.kind === "inhouse" ? "internal" : v.plan.kind === "warranty" ? "warranty" : "official";


  let assigneeId = null;
  if (route === "internal") {
    const who = clean(body.assigneeId);
    if (!who) throw ApiError.badRequest("Choose who in-house is doing it");
    const u = await prisma.user.findUnique({ where: { id: who }, select: { id: true, status: true } });
    if (!u || u.status !== "Active") throw ApiError.badRequest("That person isn't available");
    assigneeId = u.id;
  }

  let repairContactId = null;
  if (route !== "internal") {
    if (body.repairContactId === undefined || body.repairContactId === null || body.repairContactId === "") {
      throw ApiError.badRequest("Choose who is coming to service it");
    }
    repairContactId = toId(body.repairContactId, "Repair contact");
    const t = await prisma.repairContact.findUnique({ where: { id: repairContactId }, select: { id: true, status: true, name: true } });
    if (!t) throw ApiError.badRequest("That repair contact doesn't exist");
    if (t.status !== "Active") throw ApiError.badRequest(`${t.name} is marked inactive`);
  }

  const made = await prisma.$transaction(async (tx) => {
    const w = await tx.workOrder.create({
      data: {
        assetId: v.assetId,
        itemLabel,
        kind: "maintenance",
        title: `Scheduled service — ${KIND_LABEL[v.plan.kind]}`,
        details: `Due on ${startOfDay(v.dueOn).toISOString().slice(0, 10)} under ${v.plan.planNo}.`,
        priority: "Medium",
        status: "Open",
        route,
        assigneeId,
        repairContactId,
        dueOn: v.dueOn,
        openedById: user.id,
      },
      select: { id: true },
    });
    const workOrderNo = `WO-${String(w.id).padStart(5, "0")}`;
    await tx.workOrder.update({ where: { id: w.id }, data: { workOrderNo } });
    await tx.workOrderTimeline.create({ data: { workOrderId: w.id, event: `Raised from ${v.plan.planNo} (scheduled service)`, eventById: user.id } });
    await tx.maintenanceVisit.update({ where: { id: v.id }, data: { workOrderId: w.id } });
    return { id: w.id, workOrderNo };
  });

  await bump(TAG.MAINTENANCE, TAG.WORK_ORDERS);

  if (assigneeId) {
    await notify([assigneeId], {
      kind: "work_order",
      title: `${made.workOrderNo}: scheduled service`,
      body: itemLabel,
      link: `/work-orders/${made.id}`,
      actorId: user.id,
    });
  }
  return made;
}






export async function completeVisit(visitIdParam, user, body = {}) {
  if (!manages(user) && !can(user, "workorders.work")) throw ApiError.forbidden("You can't close off a service");
  const v = await liveVisit(visitIdParam);
  if (v.status === VISIT.DONE) throw ApiError.conflict("That service is already done");

  const doneOn = body.doneOn ? startOfDay(new Date(body.doneOn)) : startOfDay(new Date());
  if (Number.isNaN(doneOn.getTime())) throw ApiError.badRequest("That date doesn't look right");
  if (doneOn > startOfDay(new Date())) throw ApiError.badRequest("That date is in the future");

  const note = clean(body.note);
  if (note && note.length > 500) throw ApiError.badRequest("Keep the note under 500 characters");

  let cost = null;
  if (body.cost !== undefined && body.cost !== null && body.cost !== "") {
    cost = Number(body.cost);
    if (!Number.isFinite(cost) || cost < 0 || cost > 9_999_999) throw ApiError.badRequest("That cost doesn't look right");
  }

  await prisma.maintenanceVisit.update({ where: { id: v.id }, data: { status: VISIT.DONE, doneOn, note, cost } });
  await bump(TAG.MAINTENANCE);
  return { id: v.id, status: VISIT.DONE, doneOn };
}


export async function skipVisit(visitIdParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't skip a service");
  const v = await liveVisit(visitIdParam);
  if (v.status !== VISIT.DUE) throw ApiError.conflict(`That service is already ${v.status.toLowerCase()}`);
  if (v.workOrderId) throw ApiError.conflict("A work order is open for that service — cancel it first");

  const note = clean(body.note);
  if (!note) throw ApiError.badRequest("Say why it's being skipped");
  if (note.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  await prisma.maintenanceVisit.update({ where: { id: v.id }, data: { status: VISIT.SKIPPED, note } });
  await bump(TAG.MAINTENANCE);
  return { id: v.id, status: VISIT.SKIPPED };
}






export async function closeVisitForWorkOrder(tx, workOrderId, { cost = null } = {}) {
  const v = await tx.maintenanceVisit.findUnique({ where: { workOrderId }, select: { id: true, status: true } });
  if (!v || v.status === VISIT.DONE) return null;
  await tx.maintenanceVisit.update({
    where: { id: v.id },
    data: { status: VISIT.DONE, doneOn: startOfDay(new Date()), ...(cost !== null && { cost }) },
  });
  return v.id;
}






export async function endLapsedPlans() {
  const today = startOfDay(new Date());
  const { count } = await prisma.maintenancePlan.updateMany({
    where: { status: PLAN.ACTIVE, endsOn: { lt: today }, visits: { none: { status: VISIT.DUE } } },
    data: { status: PLAN.ENDED },
  });
  if (count) await bump(TAG.MAINTENANCE);
  return count;
}




export async function expiring(user) {
  if (!views(user)) return [];
  const today = startOfDay(new Date());
  const soon = new Date(today.getTime() + SOON_DAYS * 86_400_000);
  return cached(
    "maintenance:expiring",
    TTL,
    () =>
      prisma.maintenancePlan
        .findMany({
          where: { status: PLAN.ACTIVE, endsOn: { gte: today, lte: soon } },
          orderBy: { endsOn: "asc" },
          select: {
            id: true,
            planNo: true,
            kind: true,
            endsOn: true,
            vendor: { select: { id: true, name: true } },
            asset: { select: { id: true, assetNo: true, product: { select: { brand: true, productName: true } } } },
          },
        })
        .then((rows) =>
          rows.map((r) => ({
            ...r,
            kindLabel: KIND_LABEL[r.kind] ?? r.kind,
            label: `${r.asset.product.brand} ${r.asset.product.productName}`,
            endsInDays: daysAway(r.endsOn),
          })),
        ),
    { tags: TAGS },
  );
}
