import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { HW_STATUS, addHardware, addSeats, availability, takeHardware, takeSeat } from "../assets/stock.js";

// The request workflow:
//
//   Employee raises it ............................... Submitted     "With admin"
//   Admin sends it to a manager ...................... In review     "With manager"
//   (A manager raises it: no one above them, so it skips that step and the
//    admin reviews it directly ....................... In review     "With admin")
//   Manager (or admin), line by line:
//     in stock  -> assigns it (laptop / seat) ........ line Assigned
//     no stock  -> asks the asset manager, with a note line Awaiting stock
//   Asset manager gets the stock and assigns it ...... line Assigned
//   Every line assigned .............................. Fulfilled     "Closed"
//   Manager or admin can reject (before anything is handed out) .. Rejected

export const STATUS = Object.freeze({
  SUBMITTED: "Submitted",
  IN_REVIEW: "In review",
  AWAITING_STOCK: "Awaiting stock",
  FULFILLED: "Fulfilled",
  REJECTED: "Rejected",
});
export const ITEM = Object.freeze({ PENDING: "Pending", AWAITING_STOCK: "Awaiting stock", ASSIGNED: "Assigned" });
const STAGE = {
  [STATUS.SUBMITTED]: "With admin",
  [STATUS.IN_REVIEW]: "With manager",
  [STATUS.AWAITING_STOCK]: "With asset manager",
  [STATUS.FULFILLED]: "Closed",
  [STATUS.REJECTED]: "Closed",
};
const OPEN = [STATUS.IN_REVIEW, STATUS.AWAITING_STOCK];

const MAX_LINES = 20;
const MAX_QTY = 50;
const MAX_UNITS = 25; // in-stock units listed per line
const TTL = 600; // safety net; every write bumps the REQUESTS tag
const TAGS_LIST = [TAG.REQUESTS, TAG.USERS];
const TAGS_DETAIL = [TAG.REQUESTS, TAG.USERS, TAG.INVENTORY];

const seesAll = (user) => can(user, "requests.view_all") || can(user, "requests.route") || can(user, "requests.review");
// Acts on any open request (the admin, or someone given "requests.review").
const reviewsAny = (user) => can(user, "requests.review");
const routes = (user) => can(user, "requests.route");
const seesPrices = (user) => can(user, "prices.view");
// A manager's own request has no manager above it: the admin reviews it.
const adminHandles = (requester) => requester?.role === ROLES.MANAGER;
// Lines can be acted on while a request is open. A "Submitted" request (not yet
// sent to a manager) can also be acted on directly by whoever reviews any
// request — the admin, or someone given "requests.review" — so an employee
// request is never stuck when there's no manager to route it to. (A manager's
// own request is Submitted-and-adminHandled for the same reason.)
const actionable = (status, requester, actor) =>
  OPEN.includes(status) || (status === STATUS.SUBMITTED && (adminHandles(requester) || (actor && reviewsAny(actor))));
const isAdmin = (user) => user.role === ROLES.ADMIN;
const stocksUp = (user) => can(user, "requests.restock");

function toId(value, what) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

// ---------------------------------------------------------------- reads

const listSelect = {
  id: true,
  requestNo: true,
  requestedDate: true,
  expectedDate: true,
  status: true,
  stage: true,
  requestedBy: { select: { id: true, name: true, email: true, image: true, role: true, reportingTo: { select: { id: true, name: true } } } },
  reportingTo: { select: { id: true, name: true } },
  items: { select: { quantity: true, price: true, itemStatus: true, product: { select: { brand: true, productName: true } } } },
};

// One row per request with its counts and total, for lists and the dashboard.
const toRow = ({ items, ...r }) => ({
  ...r,
  adminHandles: adminHandles(r.requestedBy),
  // "Dell Latitude 5440, Logitech MX Master 3S" — what was asked for, at a glance.
  summary: items.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.product.brand} ${i.product.productName}`).join(", "),
  itemCount: items.reduce((n, i) => n + i.quantity, 0),
  waitingOnStock: items.filter((i) => i.itemStatus === ITEM.AWAITING_STOCK).length,
  total: items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0),
});

const withoutPrices = (user, rows) => (seesPrices(user) ? rows : rows.map(({ total: _total, ...r }) => r));

const findRows = (where) => prisma.assetRequest.findMany({ where, select: listSelect, orderBy: { id: "desc" } }).then((rs) => rs.map(toRow));

/** Everyone's requests (admin, procurer, asset manager) or your own. */
export async function list(user) {
  const rows = seesAll(user)
    ? await cached("requests:list:v2:all", TTL, () => findRows({}), { tags: TAGS_LIST })
    : await cached(`requests:list:v2:user:${user.id}`, TTL, () => findRows({ requestedById: user.id }), { tags: TAGS_LIST });
  return withoutPrices(user, rows);
}

/** Requests an admin sent to you to review (you're their manager). */
export async function reviewQueue(user) {
  const rows = await cached(`requests:list:v2:review:${user.id}`, TTL, () => findRows({ reportingToId: user.id }), { tags: TAGS_LIST });
  return withoutPrices(user, rows);
}

const detailSelect = {
  id: true,
  requestNo: true,
  requestedDate: true,
  expectedDate: true,
  remarks: true,
  status: true,
  stage: true,
  rejectReason: true,
  routedAt: true,
  closedAt: true,
  requestedBy: { select: { id: true, name: true, email: true, image: true, role: true, reportingTo: { select: { id: true, name: true } } } },
  reportingTo: { select: { id: true, name: true } },
  items: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      quantity: true,
      price: true,
      itemStatus: true,
      forwardNote: true,
      forwardedAt: true,
      forwardedBy: { select: { id: true, name: true } },
      product: {
        select: { id: true, brand: true, productName: true, model: true, subcategory: { select: { name: true } }, category: { select: { kind: true } } },
      },
      assets: { select: { id: true, assetNo: true, barcode: true, serialNumber: true }, orderBy: { id: "asc" } },
      seats: { where: { revokedOn: null }, select: { id: true, license: { select: { id: true, expiresOn: true } } } },
    },
  },
  timeline: { orderBy: { eventTime: "asc" }, select: { id: true, event: true, eventTime: true, eventBy: { select: { id: true, name: true } } } },
};

async function loadDetail(id) {
  const r = await prisma.assetRequest.findUnique({ where: { id }, select: detailSelect });
  if (!r) return null;
  const hardwareIds = r.items.filter((i) => i.product.category.kind === "HARDWARE").map((i) => i.product.id);
  const [stock, inStock] = await Promise.all([
    availability(),
    // The actual units on the shelf, so the manager can open each one's history
    // (scan card) and pick which to hand over.
    hardwareIds.length
      ? prisma.asset.findMany({
          where: { productId: { in: hardwareIds }, status: HW_STATUS.IN_STOCK },
          orderBy: { id: "asc" },
          select: { id: true, productId: true, assetNo: true, barcode: true, serialNumber: true, warrantyTill: true },
        })
      : [],
  ]);
  return {
    ...r,
    items: r.items.map((i) => ({
      ...i,
      given: i.assets.length + i.seats.length,
      // How many could be handed out right now (shown to the people who act on it).
      available: stock[i.product.id] ?? 0,
      units: inStock.filter((a) => a.productId === i.product.id).slice(0, MAX_UNITS).map(({ productId: _p, ...a }) => a),
    })),
  };
}

/** One request, if you're allowed to see it: yours, the one you manage, or (staff) any. */
export async function getById(id, user) {
  const requestId = toId(id, "Request");
  const r = await cached(`requests:detail:v3:${requestId}`, TTL, () => loadDetail(requestId), { tags: TAGS_DETAIL });
  const manager = r?.reportingTo?.id === user.id;
  // Someone else's request is "not found", not "forbidden": don't confirm it exists.
  if (!r || (!seesAll(user) && r.requestedBy.id !== user.id && !manager)) throw ApiError.notFound("Request not found");

  const actsOnStock = manager || stocksUp(user) || reviewsAny(user);
  const items = r.items.map(({ price, available, units, ...i }) => ({
    ...i,
    ...(seesPrices(user) && { price }),
    ...(actsOnStock && { available, units }),
  }));
  return {
    ...r,
    items,
    adminHandles: adminHandles(r.requestedBy),
    ...(seesPrices(user) && { total: r.items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0) }),
    // What this person may do here (the server checks again on every action).
    can: {
      route: routes(user) && !adminHandles(r.requestedBy) && [STATUS.SUBMITTED, STATUS.IN_REVIEW].includes(r.status),
      review: (manager || reviewsAny(user)) && (r.requestedBy.id !== user.id || isAdmin(user)) && actionable(r.status, r.requestedBy, user),
      restock: stocksUp(user) && OPEN.includes(r.status),
      reject: (manager || reviewsAny(user)) && (r.requestedBy.id !== user.id || isAdmin(user)) && [STATUS.SUBMITTED, ...OPEN].includes(r.status) && r.items.every((i) => i.given === 0),
    },
  };
}

/**
 * The asset manager's queue: lines a manager asked for stock on, oldest first,
 * with how many are still needed.
 */
export function stockQueue() {
  return cached(
    "requests:stock-queue",
    TTL,
    async () => {
      const items = await prisma.requestItem.findMany({
        where: { itemStatus: ITEM.AWAITING_STOCK, request: { status: { in: OPEN } } },
        orderBy: { forwardedAt: "asc" },
        select: {
          id: true,
          quantity: true,
          forwardNote: true,
          forwardedAt: true,
          forwardedBy: { select: { id: true, name: true } },
          product: { select: { id: true, brand: true, productName: true, subcategory: { select: { name: true } }, category: { select: { kind: true } } } },
          request: { select: { id: true, requestNo: true, requestedBy: { select: { id: true, name: true, email: true, image: true } } } },
          _count: { select: { assets: true, seats: { where: { revokedOn: null } } } },
        },
      });
      return items.map(({ _count, ...i }) => ({ ...i, still: i.quantity - _count.assets - _count.seats }));
    },
    { tags: [TAG.REQUESTS, TAG.USERS, TAG.INVENTORY] },
  );
}

// ---------------------------------------------------------------- raise

function validateNew({ items, expectedDate, remarks }) {
  const errors = [];
  if (!Array.isArray(items) || items.length === 0) {
    errors.push("add at least one product");
  } else {
    if (items.length > MAX_LINES) errors.push(`at most ${MAX_LINES} products per request`);
    const ids = new Set();
    for (const item of items) {
      if (!Number.isInteger(item?.productId)) errors.push("each line needs a productId");
      else if (ids.has(item.productId)) errors.push("each product can appear only once");
      else ids.add(item.productId);
      if (!Number.isInteger(item?.quantity) || item.quantity < 1 || item.quantity > MAX_QTY) {
        errors.push(`quantity must be a whole number from 1 to ${MAX_QTY}`);
      }
    }
  }
  if (expectedDate !== undefined && expectedDate !== null && expectedDate !== "") {
    const date = new Date(expectedDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (Number.isNaN(date.getTime())) errors.push("expectedDate must be a date");
    else if (date < today) errors.push("expectedDate can't be in the past");
  }
  if (remarks !== undefined && remarks !== null && (typeof remarks !== "string" || remarks.length > 1000)) {
    errors.push("remarks must be text of at most 1000 characters");
  }
  if (errors.length) throw ApiError.badRequest("Validation failed", [...new Set(errors)]);
}

/**
 * Raise a request. It goes to the admin first, who picks the manager; a
 * manager's own request goes straight into review, by the admin.
 */
export async function create(user, data = {}) {
  const direct = adminHandles(user);
  validateNew(data);

  const productIds = data.items.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, status: "Active" },
    select: { id: true, unitPrice: true, productName: true, category: { select: { kind: true } } },
  });
  if (products.length !== productIds.length) throw ApiError.badRequest("One or more products are no longer available");
  const byId = new Map(products.map((p) => [p.id, p]));
  // One person holds one seat of a piece of software.
  const extraSeats = data.items.find((i) => byId.get(i.productId).category.kind === "SOFTWARE" && i.quantity > 1);
  if (extraSeats) throw ApiError.badRequest(`${byId.get(extraSeats.productId).productName}: one seat per person, so the quantity must be 1`);

  const created = await prisma.$transaction(async (tx) => {
    const request = await tx.assetRequest.create({
      data: {
        requestedById: user.id,
        expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
        remarks: data.remarks?.trim() || null,
        status: direct ? STATUS.IN_REVIEW : STATUS.SUBMITTED,
        stage: STAGE[STATUS.SUBMITTED], // "With admin" either way
        ...(direct && { routedAt: new Date() }),
        items: {
          create: data.items.map((i) => ({ productId: i.productId, quantity: i.quantity, price: byId.get(i.productId).unitPrice })),
        },
        timeline: {
          create: [
            { event: "Request raised", eventById: user.id },
            ...(direct ? [{ event: "Raised by a manager — the admin reviews it", eventById: user.id }] : []),
          ],
        },
      },
      select: { id: true },
    });
    // The number comes from the id, so it's unique and in order: REQ-00001.
    return tx.assetRequest.update({
      where: { id: request.id },
      data: { requestNo: `REQ-${String(request.id).padStart(5, "0")}` },
      select: { id: true, requestNo: true },
    });
  });

  await bump(TAG.REQUESTS);
  // The admin picks the manager, so they're the ones who need to know.
  await notifyPermission("requests.route", {
    kind: "request",
    title: direct ? `${created.requestNo} from ${user.name} is with you` : `${created.requestNo} needs a manager`,
    body: direct ? "A manager raised this, so there's nobody above them: review it yourself." : `Raised by ${user.name}.`,
    link: `/requests/${created.id}`,
    actorId: user.id,
  });
  return created;
}

// ---------------------------------------------------------------- admin

/** Admin: send a request to a manager to review (or hand it to a different one). */
export async function route(id, managerId, actor) {
  if (!routes(actor)) throw ApiError.forbidden("You can't send requests to managers");
  const requestId = toId(id, "Request");
  if (typeof managerId !== "string" || !managerId) throw ApiError.badRequest("Choose a manager");
  const r = await prisma.assetRequest.findUnique({
    where: { id: requestId },
    select: { status: true, requestNo: true, requestedById: true, reportingToId: true, requestedBy: { select: { role: true } } },
  });
  if (!r) throw ApiError.notFound("Request not found");
  if (adminHandles(r.requestedBy)) throw ApiError.conflict("A manager raised this, so there's no manager above them. Review it yourself.");
  if (![STATUS.SUBMITTED, STATUS.IN_REVIEW].includes(r.status)) throw ApiError.conflict(`This request is ${r.status.toLowerCase()} and can't be re-routed`);
  if (managerId === r.requestedById) throw ApiError.badRequest("Someone can't review their own request");
  if (managerId === r.reportingToId) throw ApiError.conflict("It's already with that manager");
  const manager = await prisma.user.findUnique({ where: { id: managerId }, select: { name: true, status: true, role: true } });
  if (!manager) throw ApiError.badRequest("That person doesn't exist");
  if (manager.role !== ROLES.MANAGER) throw ApiError.badRequest(`${manager.name} isn't a manager. Only managers review requests.`);
  if (manager.status !== USER_STATUS.ACTIVE) throw ApiError.badRequest("That person is deactivated");

  await prisma.assetRequest.update({
    where: { id: requestId },
    data: {
      reportingToId: managerId,
      status: STATUS.IN_REVIEW,
      stage: STAGE[STATUS.IN_REVIEW],
      routedAt: new Date(),
      timeline: { create: { event: `Sent to ${manager.name} for review`, eventById: actor.id } },
    },
  });
  await bump(TAG.REQUESTS);
  await notify([managerId], {
    kind: "request",
    title: `${r.requestNo} is with you to review`,
    body: `${actor.name} sent it to you.`,
    link: `/requests/${requestId}`,
    actorId: actor.id,
  });
}

// ---------------------------------------------------------------- manager / asset manager

/** Loads a line with what's needed to act on it, and checks the actor may. */
async function lineFor(itemId, actor, { allowAssetManager = false } = {}) {
  const item = await prisma.requestItem.findUnique({
    where: { id: toId(itemId, "Line") },
    select: {
      id: true,
      quantity: true,
      itemStatus: true,
      requestId: true,
      product: { select: { id: true, productName: true, brand: true, unitPrice: true, category: { select: { kind: true } } } },
      request: { select: { status: true, requestedById: true, reportingToId: true, requestedBy: { select: { role: true } } } },
      _count: { select: { assets: true, seats: { where: { revokedOn: null } } } },
    },
  });
  if (!item) throw ApiError.notFound("Line not found");
  const manager = item.request.reportingToId === actor.id;
  if (item.request.requestedById === actor.id && !isAdmin(actor)) throw ApiError.forbidden("You can't act on your own request");
  const allowed = manager || reviewsAny(actor) || (allowAssetManager && stocksUp(actor) && item.itemStatus === ITEM.AWAITING_STOCK);
  if (!allowed) throw ApiError.forbidden("Only the request's manager (or an admin) can do this");
  if (!actionable(item.request.status, item.request.requestedBy, actor)) throw ApiError.conflict(`This request is ${item.request.status.toLowerCase()}`);
  const still = item.quantity - item._count.assets - item._count.seats;
  if (still <= 0) throw ApiError.conflict("This line is already fully assigned");
  return { ...item, still, name: `${item.product.brand} ${item.product.productName}` };
}

/**
 * After a line changes: work out the request's status. Any line still with the
 * manager -> In review; else any waiting on stock -> Awaiting stock; else Fulfilled.
 */
async function settle(tx, requestId, actorId) {
  const items = await tx.requestItem.findMany({ where: { requestId }, select: { itemStatus: true } });
  const status = items.some((i) => i.itemStatus === ITEM.PENDING)
    ? STATUS.IN_REVIEW
    : items.some((i) => i.itemStatus === ITEM.AWAITING_STOCK)
      ? STATUS.AWAITING_STOCK
      : STATUS.FULFILLED;
  const before = await tx.assetRequest.findUnique({ where: { id: requestId }, select: { status: true, reportingToId: true } });
  if (before.status === status) return;
  await tx.assetRequest.update({
    where: { id: requestId },
    data: {
      status,
      // In review with no manager = a manager's own request, with the admin.
      stage: status === STATUS.IN_REVIEW && !before.reportingToId ? STAGE[STATUS.SUBMITTED] : STAGE[status],
      ...(status === STATUS.FULFILLED && {
        closedAt: new Date(),
        timeline: { create: { event: "Everything handed over — request fulfilled", eventById: actorId } },
      }),
    },
  });
}

/** Tell the person who asked, once everything on their request has been handed over. */
async function tellIfFulfilled(requestId, actorId) {
  const r = await prisma.assetRequest.findUnique({ where: { id: requestId }, select: { status: true, requestNo: true, requestedById: true } });
  if (r?.status !== STATUS.FULFILLED) return;
  await notify([r.requestedById], {
    kind: "request",
    title: `${r.requestNo} is ready`,
    body: "Everything you asked for has been handed over.",
    link: `/requests/${requestId}`,
    actorId,
  });
}

/**
 * Manager (or the asset manager, once stock is in): hand out what's in stock
 * for this line. Hardware: the units picked (`assetIds`), or else as many as
 * are available; the rest stays open.
 */
export async function assignFromStock(itemId, actor, assetIds) {
  const line = await lineFor(itemId, actor, { allowAssetManager: true });
  const picked = pickedUnits(assetIds, line);
  const result = await prisma.$transaction(async (tx) => {
    let given = [];
    if (line.product.category.kind === "SOFTWARE") {
      const ok = await takeSeat(tx, { productId: line.product.id, userId: line.request.requestedById, assignedById: actor.id, requestItemId: line.id });
      if (ok) given = ["seat"];
    } else {
      given = await takeHardware(tx, {
        productId: line.product.id,
        count: line.still,
        assetIds: picked,
        userId: line.request.requestedById,
        requestItemId: line.id,
        requestId: line.requestId,
        byId: actor.id,
      });
    }
    if (given.length === 0) throw ApiError.conflict(`None in stock. Ask the asset manager for ${line.name}.`);

    const done = given.length >= line.still;
    if (done) await tx.requestItem.update({ where: { id: line.id }, data: { itemStatus: ITEM.ASSIGNED } });
    await tx.requestTimeline.create({
      data: {
        requestId: line.requestId,
        eventById: actor.id,
        event:
          line.product.category.kind === "SOFTWARE"
            ? `Gave a ${line.name} seat`
            : `Assigned ${given.join(", ")} (${line.name})${done ? "" : ` — ${line.still - given.length} more still needed`}`,
      },
    });
    await settle(tx, line.requestId, actor.id);
    return { given: given.length, still: line.still - given.length };
  });
  await bump(TAG.REQUESTS, TAG.INVENTORY);
  await tellIfFulfilled(line.requestId, actor.id);
  return result;
}

/** Validates the units a manager picked: unique ids, no more than still needed. */
function pickedUnits(assetIds, line) {
  if (assetIds === undefined || assetIds === null) return null;
  if (line.product.category.kind === "SOFTWARE") throw ApiError.badRequest("Software seats can't be picked");
  if (!Array.isArray(assetIds) || assetIds.length === 0 || !assetIds.every((n) => Number.isInteger(n) && n > 0)) {
    throw ApiError.badRequest("Pick at least one unit");
  }
  if (new Set(assetIds).size !== assetIds.length) throw ApiError.badRequest("Each unit can be picked once");
  if (assetIds.length > line.still) throw ApiError.badRequest(`Only ${line.still} more needed on this line`);
  return assetIds;
}

/** Manager: not in stock -> ask the asset manager for it, with a note. */
export async function askForStock(itemId, note, actor) {
  const text = typeof note === "string" ? note.trim() : "";
  if (text.length < 3 || text.length > 500) throw ApiError.badRequest("Add a short note for the asset manager (3 to 500 characters)");
  const line = await lineFor(itemId, actor);
  if (line.itemStatus === ITEM.AWAITING_STOCK) throw ApiError.conflict("The asset manager already has this one");

  await prisma.$transaction(async (tx) => {
    await tx.requestItem.update({
      where: { id: line.id },
      data: { itemStatus: ITEM.AWAITING_STOCK, forwardNote: text, forwardedAt: new Date(), forwardedById: actor.id },
    });
    await tx.requestTimeline.create({
      data: { requestId: line.requestId, eventById: actor.id, event: `Asked the asset manager for ${line.still} × ${line.name}: "${text}"` },
    });
    await settle(tx, line.requestId, actor.id);
  });
  await bump(TAG.REQUESTS);
  await notifyPermission("requests.restock", {
    kind: "request",
    title: `Stock needed: ${line.still} × ${line.name}`,
    body: text,
    link: `/requests/${line.requestId}`,
    actorId: actor.id,
  });
}

/**
 * Asset manager: the stock arrived. Hardware: one serial number per item
 * (blanks allowed); software: the licence grows by the seats needed. Either
 * way it goes straight to the employee.
 */
export async function restock(itemId, body, actor) {
  if (!stocksUp(actor)) throw ApiError.forbidden("You can't add stock");
  const line = await lineFor(itemId, actor, { allowAssetManager: true });
  if (line.itemStatus !== ITEM.AWAITING_STOCK) throw ApiError.conflict("The manager hasn't asked for stock on this line");

  await prisma.$transaction(async (tx) => {
    let event;
    if (line.product.category.kind === "SOFTWARE") {
      await addSeats(tx, { product: line.product, seats: line.still });
      const ok = await takeSeat(tx, { productId: line.product.id, userId: line.request.requestedById, assignedById: actor.id, requestItemId: line.id });
      if (!ok) throw ApiError.conflict("Couldn't give the new seat. Try again.");
      event = `Added a ${line.name} seat and gave it`;
    } else {
      const serials = Array.isArray(body?.serialNumbers) ? body.serialNumbers : [];
      if (serials.length !== line.still) throw ApiError.badRequest(`Enter ${line.still} serial number${line.still === 1 ? "" : "s"} (blank if unknown)`);
      const numbers = await addHardware(tx, {
        product: line.product,
        serialNumbers: serials,
        userId: line.request.requestedById,
        requestItemId: line.id,
        requestId: line.requestId,
        byId: actor.id,
      });
      event = `New stock: ${numbers.join(", ")} (${line.name}) assigned`;
    }
    await tx.requestItem.update({ where: { id: line.id }, data: { itemStatus: ITEM.ASSIGNED } });
    await tx.requestTimeline.create({ data: { requestId: line.requestId, eventById: actor.id, event } });
    await settle(tx, line.requestId, actor.id);
  });
  await bump(TAG.REQUESTS, TAG.INVENTORY);
  await tellIfFulfilled(line.requestId, actor.id);
}

/** Manager or admin: say no, with a reason. Only before anything is handed out. */
export async function reject(id, reason, actor) {
  const requestId = toId(id, "Request");
  const text = typeof reason === "string" ? reason.trim() : "";
  if (text.length < 3 || text.length > 500) throw ApiError.badRequest("Give a reason (3 to 500 characters)");
  const r = await prisma.assetRequest.findUnique({
    where: { id: requestId },
    select: { status: true, requestNo: true, reportingToId: true, requestedById: true, items: { select: { _count: { select: { assets: true, seats: { where: { revokedOn: null } } } } } } },
  });
  if (!r) throw ApiError.notFound("Request not found");
  if (r.reportingToId !== actor.id && !reviewsAny(actor)) throw ApiError.forbidden("Only the request's manager (or an admin) can reject it");
  if (r.requestedById === actor.id && !isAdmin(actor)) throw ApiError.forbidden("You can't reject your own request");
  if (![STATUS.SUBMITTED, ...OPEN].includes(r.status)) throw ApiError.conflict(`This request is already ${r.status.toLowerCase()}`);
  if (r.items.some((i) => i._count.assets + i._count.seats > 0)) throw ApiError.conflict("Some items were already handed over, so it can't be rejected");

  await prisma.assetRequest.update({
    where: { id: requestId },
    data: {
      status: STATUS.REJECTED,
      stage: STAGE[STATUS.REJECTED],
      rejectReason: text,
      closedAt: new Date(),
      timeline: { create: { event: `Rejected: "${text}"`, eventById: actor.id } },
    },
  });
  await bump(TAG.REQUESTS);
  await notify([r.requestedById], { kind: "request", title: `${r.requestNo} was turned down`, body: text, link: `/requests/${requestId}`, actorId: actor.id });
}
