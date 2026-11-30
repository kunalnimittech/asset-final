import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { CAN_SCAN, MANAGES_ASSETS, SEES_ALL_ASSETS, USER_STATUS, seesPrices } from "../../constants/roles.js";
import { HW_STATUS, availability, recordHistory } from "./stock.js";

export { HW_STATUS };

// Hardware = ASSET rows (one serial number, one holder).
// Software = LICENSE rows with LICENSE_SEAT rows (many holders, up to totalSeats).
//
// Every read here is cached in Redis under tags (see lib/cache.js): it goes
// stale the moment stock (INVENTORY) or a person's name/role (USERS) changes.

const TTL = 600;
const seesAll = (user) => SEES_ALL_ASSETS.includes(user.role);
const manages = (user) => MANAGES_ASSETS.includes(user.role);
const person = { select: { id: true, name: true, email: true, image: true } };
const productBrief = {
  select: { id: true, brand: true, productName: true, subcategory: { select: { name: true } }, category: { select: { kind: true } } },
};

function toId(value, what) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

async function activeUser(userId) {
  if (typeof userId !== "string" || !userId) throw ApiError.badRequest("Choose a person");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  if (!user) throw ApiError.badRequest("That person doesn't exist");
  if (user.status !== USER_STATUS.ACTIVE) throw ApiError.badRequest("That person is deactivated");
}

/** Active people to hand things to (names and emails only). */
export const people = () =>
  cached(
    "users:people:v2", // v2: includes role (managers are picked from it)
    TTL,
    () => prisma.user.findMany({ where: { status: USER_STATUS.ACTIVE }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, role: true } }),
    { tags: [TAG.USERS] },
  );

// ---------------------------------------------------------------- Hardware

const hardwareSelect = {
  id: true,
  assetNo: true,
  barcode: true,
  serialNumber: true,
  status: true,
  assignedOn: true,
  purchaseCost: true,
  purchasedOn: true,
  warrantyTill: true,
  product: productBrief,
  assignedTo: person,
};

/** Everyone's hardware for asset staff; only what's assigned to you otherwise. */
export async function hardwareList(user) {
  const list = seesAll(user)
    ? await cached("inventory:hardware:all", TTL, () => prisma.asset.findMany({ select: hardwareSelect, orderBy: { id: "asc" } }), {
        tags: [TAG.INVENTORY, TAG.USERS],
      })
    : await cached(
        `inventory:hardware:user:${user.id}`,
        TTL,
        () => prisma.asset.findMany({ where: { assignedToId: user.id }, select: hardwareSelect, orderBy: { id: "asc" } }),
        { tags: [TAG.INVENTORY] },
      );
  return seesPrices(user) ? list : list.map(({ purchaseCost: _cost, ...a }) => a);
}

/** Hand a laptop/phone to someone (assignedToId) or take it back into stock (null). */
export async function assignHardware(id, assignedToId, actor) {
  const assetId = toId(id, "Asset");
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    select: { status: true, assignedToId: true, assignedTo: { select: { name: true } } },
  });
  if (!asset) throw ApiError.notFound("Asset not found");
  if (asset.status === HW_STATUS.RETIRED || asset.status === HW_STATUS.IN_REPAIR) {
    throw ApiError.badRequest(`This asset is ${asset.status.toLowerCase()} and can't be assigned`);
  }
  if (assignedToId) {
    await activeUser(assignedToId);
    if (asset.assignedToId === assignedToId) throw ApiError.conflict("Already assigned to that person");
  }
  if (!assignedToId && !asset.assignedToId) throw ApiError.conflict("It's already in stock");

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.asset.update({
      where: { id: assetId },
      data: assignedToId
        ? { assignedToId, assignedOn: new Date(), status: HW_STATUS.ASSIGNED }
        : { assignedToId: null, assignedOn: null, status: HW_STATUS.IN_STOCK, requestItemId: null },
      select: hardwareSelect,
    });
    const was = asset.assignedTo?.name;
    const event = !assignedToId
      ? `Returned to stock${was ? ` (was with ${was})` : ""}`
      : was
        ? `Moved from ${was} to ${row.assignedTo.name}`
        : `Assigned to ${row.assignedTo.name}`;
    await recordHistory(tx, [assetId], event, { byId: actor?.id ?? null });
    return row;
  });
  await bump(TAG.INVENTORY);
  return updated;
}

// ---------------------------------------------------------------- Software

const DAY = 86_400_000;
const daysLeft = (date) => (date ? Math.ceil((new Date(date).getTime() - Date.now()) / DAY) : null);

/** The licence seats you hold right now (your software). */
export async function mySoftware(user) {
  const seats = await cached(
    `inventory:software:user:${user.id}`,
    TTL,
    () =>
      prisma.licenseSeat.findMany({
        where: { userId: user.id, revokedOn: null },
        orderBy: { assignedOn: "desc" },
        select: { id: true, assignedOn: true, license: { select: { id: true, type: true, expiresOn: true, vendor: true, product: productBrief } } },
      }),
    { tags: [TAG.INVENTORY] },
  );
  // Worked out per request, so a cached copy never shows a stale day count.
  return seats.map((s) => ({ ...s, daysLeft: daysLeft(s.license.expiresOn) }));
}

/**
 * Every licence with its seat count and current holders, for asset staff.
 * The licence key and cost only go to the roles that manage licences / see prices.
 */
export async function licenseList(user) {
  const all = await cached(
    "inventory:licenses",
    TTL,
    async () =>
      (
        await prisma.license.findMany({
          orderBy: { id: "asc" },
          select: {
            id: true,
            type: true,
            totalSeats: true,
            licenseKey: true,
            vendor: true,
            purchasedOn: true,
            expiresOn: true,
            costPerSeat: true,
            status: true,
            product: productBrief,
            seats: { where: { revokedOn: null }, orderBy: { assignedOn: "asc" }, select: { id: true, assignedOn: true, user: person } },
          },
        })
      ).map((l) => ({ ...l, seatsUsed: l.seats.length })),
    { tags: [TAG.INVENTORY, TAG.USERS] },
  );
  return all.map(({ licenseKey, costPerSeat, ...l }) => ({
    ...l,
    daysLeft: daysLeft(l.expiresOn),
    ...(manages(user) && { licenseKey }),
    ...(seesPrices(user) && { costPerSeat }),
  }));
}

/** Give a person one seat of a licence (outside the request flow). */
export async function assignSeat(licenseIdParam, userId, actor) {
  const licenseId = toId(licenseIdParam, "Licence");
  await activeUser(userId);

  const seat = await prisma.$transaction(async (tx) => {
    // Lock the licence row: two people handing out the last seat at the same
    // moment can't both succeed.
    await tx.$queryRaw`SELECT "id" FROM "license" WHERE "id" = ${licenseId} FOR UPDATE`;
    const license = await tx.license.findUnique({
      where: { id: licenseId },
      select: { totalSeats: true, status: true, expiresOn: true, _count: { select: { seats: { where: { revokedOn: null } } } } },
    });
    if (!license) throw ApiError.notFound("Licence not found");
    if (license.status !== "Active") throw ApiError.badRequest(`This licence is ${license.status.toLowerCase()}`);
    if (license.expiresOn && license.expiresOn < new Date()) throw ApiError.badRequest("This licence has expired. Renew it first.");

    const holds = await tx.licenseSeat.findFirst({ where: { licenseId, userId, revokedOn: null }, select: { id: true } });
    if (holds) throw ApiError.conflict("That person already has a seat on this licence");
    if (license._count.seats >= license.totalSeats) {
      throw ApiError.conflict(`No seats left (${license.totalSeats} of ${license.totalSeats} in use). Buy more or free one up.`);
    }
    return tx.licenseSeat.create({ data: { licenseId, userId, assignedById: actor.id }, select: { id: true, assignedOn: true, user: person } });
  });
  await bump(TAG.INVENTORY);
  return seat;
}

/** Take a seat back. The row stays (revokedOn set) as history. */
export async function revokeSeat(seatIdParam) {
  const seatId = toId(seatIdParam, "Seat");
  const seat = await prisma.licenseSeat.findUnique({ where: { id: seatId }, select: { revokedOn: true } });
  if (!seat) throw ApiError.notFound("Seat not found");
  if (seat.revokedOn) throw ApiError.conflict("This seat was already taken back");
  await prisma.licenseSeat.update({ where: { id: seatId }, data: { revokedOn: new Date() } });
  await bump(TAG.INVENTORY);
}

// ---------------------------------------------------------------- Stock levels

/**
 * Per product: available, handed out, and still wanted by requests waiting on
 * stock. `low` = can't cover what's waiting, or nothing left. For the asset
 * manager's Inventory page.
 */
export function stockLevels() {
  return cached(
    "inventory:levels",
    TTL,
    async () => {
      const [products, available, assignedHw, seatsUsed, waiting] = await Promise.all([
        prisma.product.findMany({
          where: { status: "Active" },
          orderBy: [{ categoryId: "asc" }, { subcategoryId: "asc" }, { brand: "asc" }],
          select: { id: true, brand: true, productName: true, subcategory: { select: { name: true } }, category: { select: { kind: true } } },
        }),
        availability(),
        prisma.asset.groupBy({ by: ["productId"], where: { status: HW_STATUS.ASSIGNED }, _count: { _all: true } }),
        prisma.licenseSeat.findMany({ where: { revokedOn: null }, select: { license: { select: { productId: true } } } }),
        prisma.requestItem.findMany({
          where: { itemStatus: "Awaiting stock", request: { status: { notIn: ["Rejected", "Fulfilled"] } } },
          select: { productId: true, quantity: true, _count: { select: { assets: true, seats: { where: { revokedOn: null } } } } },
        }),
      ]);
      const inUse = {};
      for (const a of assignedHw) inUse[a.productId] = a._count._all;
      for (const s of seatsUsed) inUse[s.license.productId] = (inUse[s.license.productId] ?? 0) + 1;
      const wanted = {};
      for (const w of waiting) wanted[w.productId] = (wanted[w.productId] ?? 0) + Math.max(0, w.quantity - w._count.assets - w._count.seats);

      return products
        .map((p) => {
          const avail = available[p.id] ?? 0;
          const want = wanted[p.id] ?? 0;
          return { product: p, available: avail, inUse: inUse[p.id] ?? 0, waiting: want, low: want > avail || (avail === 0 && (inUse[p.id] ?? 0) > 0) };
        })
        // Only products the company actually holds or someone is waiting for.
        .filter((r) => r.available || r.inUse || r.waiting);
    },
    { tags: [TAG.INVENTORY, TAG.REQUESTS, TAG.CATALOG] },
  );
}

// ---------------------------------------------------------------- Scan

const WARRANTY_SOON = 60; // days: "ends soon" from here

/**
 * Everything about one asset, found by what's printed on its label: the
 * barcode (NT-…) or the asset number (AST-…). Only CAN_SCAN roles (the route
 * checks too); they can open any asset.
 */
export async function scan(code, user) {
  const key = String(code ?? "").trim().toUpperCase();
  if (!key || key.length > 40) throw ApiError.notFound("No asset with that code");

  const card = await cached(
    `inventory:asset:${key}`,
    TTL,
    () =>
      prisma.asset.findFirst({
        where: { OR: [{ barcode: key }, { assetNo: key }] },
        select: {
          id: true,
          assetNo: true,
          barcode: true,
          serialNumber: true,
          status: true,
          assignedOn: true,
          purchaseCost: true,
          purchasedOn: true,
          warrantyTill: true,
          createdAt: true,
          product: {
            select: {
              id: true,
              brand: true,
              productName: true,
              model: true,
              specifications: true,
              imageUrl: true,
              subcategory: { select: { name: true } },
              category: { select: { name: true, kind: true } },
            },
          },
          assignedTo: { select: { id: true, name: true, email: true, image: true } },
          requestItem: { select: { request: { select: { id: true, requestNo: true } } } },
          history: {
            orderBy: [{ eventTime: "asc" }, { id: "asc" }],
            select: { id: true, event: true, eventTime: true, eventBy: { select: { name: true } }, request: { select: { id: true, requestNo: true } } },
          },
        },
      }),
    { tags: [TAG.INVENTORY, TAG.USERS, TAG.REQUESTS] },
  );
  if (!card || !CAN_SCAN.includes(user.role)) throw ApiError.notFound("No asset with that code");

  const days = card.warrantyTill ? Math.ceil((new Date(card.warrantyTill).getTime() - Date.now()) / 86_400_000) : null;
  const { purchaseCost, requestItem, ...rest } = card;
  return {
    ...rest,
    ...(seesPrices(user) && { purchaseCost }),
    request: requestItem?.request ?? null,
    warranty: days === null ? { state: "none" } : { state: days < 0 ? "ended" : days <= WARRANTY_SOON ? "soon" : "active", daysLeft: days },
  };
}
