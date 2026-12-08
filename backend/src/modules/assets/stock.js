// Stock: what's available to hand out, and handing it out.
// Used by the request workflow (manager / asset manager) and the Assets page.
//
//   hardware: an ASSET row with status "In stock" is one available item
//   software: a free seat on an active, unexpired LICENSE is one available item
//
// Everything that hands stock out runs inside a transaction and locks the rows
// it takes (FOR UPDATE), so two people can never give away the same laptop or
// the last seat at the same moment.
import { randomInt } from "node:crypto";
import { prisma } from "../../lib/prisma-client.js";
import { ApiError } from "../../utils/ApiError.js";

export const HW_STATUS = Object.freeze({ IN_STOCK: "In stock", ASSIGNED: "Assigned", IN_REPAIR: "In repair", RETIRED: "Retired" });

const DAY = 86_400_000;

// Barcode alphabet without look-alikes (no 0/O, 1/I/L), so a label read out
// loud or typed by hand can't be mistaken.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** A new asset barcode: "NT-" + 10 random characters (unique index guards it). */
export function newBarcode() {
  let code = "NT-";
  for (let i = 0; i < 10; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/** Write history entries for assets, e.g. "Assigned to Esha". `toUserId` = who received it (handouts only). */
export function recordHistory(tx, assetIds, event, { byId = null, requestId = null, toUserId = null } = {}) {
  return tx.assetHistory.createMany({ data: assetIds.map((assetId) => ({ assetId, event, eventById: byId, requestId, toUserId })) });
}

const nameOf = async (tx, userId) => (await tx.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? "someone";

/**
 * A person is leaving (deactivated): put everything they hold back in stock.
 * Hardware -> "In stock" (free to hand out again); software seats -> revoked.
 * The history rows stay, so the register still shows they once had it.
 * Returns how many of each came back.
 */
export async function returnAllFromUser(tx, userId, actorId = null) {
  const name = await nameOf(tx, userId);
  const assets = await tx.asset.findMany({ where: { assignedToId: userId, status: HW_STATUS.ASSIGNED }, select: { id: true } });
  if (assets.length) {
    const ids = assets.map((a) => a.id);
    await tx.asset.updateMany({
      where: { id: { in: ids } },
      data: { status: HW_STATUS.IN_STOCK, assignedToId: null, assignedOn: null, requestItemId: null, heldBeforeId: userId },
    });
    // No toUserId: this is a return, not a handout. The earlier "Assigned to <name>" row keeps the link.
    await recordHistory(tx, ids, `Returned to stock (${name} deactivated)`, { byId: actorId });
  }
  const seats = await tx.licenseSeat.updateMany({ where: { userId, revokedOn: null }, data: { revokedOn: new Date(), autoRevoked: true } });
  return { assets: assets.length, seats: seats.count };
}

/**
 * They're back (switched on again): give them what came off them when they
 * left. Only what is still sitting in stock untouched — anything handed to
 * somebody else in the meantime stays where it is. A seat comes back only if
 * its licence still has room.
 */
export async function restoreToUser(tx, userId, actorId = null) {
  const name = await nameOf(tx, userId);
  const assets = await tx.asset.findMany({
    where: { heldBeforeId: userId, status: HW_STATUS.IN_STOCK, assignedToId: null },
    select: { id: true },
  });
  if (assets.length) {
    const ids = assets.map((a) => a.id);
    await tx.asset.updateMany({
      where: { id: { in: ids } },
      data: { status: HW_STATUS.ASSIGNED, assignedToId: userId, assignedOn: new Date(), heldBeforeId: null },
    });
    await recordHistory(tx, ids, `Given back to ${name} (switched on again)`, { byId: actorId, toUserId: userId });
  }

  const seats = await tx.licenseSeat.findMany({ where: { userId, autoRevoked: true, revokedOn: { not: null } }, select: { id: true, licenseId: true } });
  let back = 0;
  for (const seat of seats) {
    const [licence, used, already] = await Promise.all([
      tx.license.findUnique({ where: { id: seat.licenseId }, select: { totalSeats: true, status: true, expiresOn: true } }),
      tx.licenseSeat.count({ where: { licenseId: seat.licenseId, revokedOn: null } }),
      tx.licenseSeat.findFirst({ where: { licenseId: seat.licenseId, userId, revokedOn: null }, select: { id: true } }),
    ]);
    const live = licence && licence.status === "Active" && (!licence.expiresOn || licence.expiresOn > new Date());
    const room = live && used < licence.totalSeats && !already;
    // Either way the mark goes: no room means it stays plain history.
    await tx.licenseSeat.update({ where: { id: seat.id }, data: { autoRevoked: false, ...(room && { revokedOn: null }) } });
    if (room) back += 1;
  }
  return { assets: assets.length, seats: back };
}

/**
 * Available count per product: { [productId]: number }. Hardware = items in
 * stock; software = free seats on active, unexpired licences.
 */
export async function availability(db = prisma) {
  const [hardware, licences] = await Promise.all([
    db.asset.groupBy({ by: ["productId"], where: { status: HW_STATUS.IN_STOCK }, _count: { _all: true } }),
    db.license.findMany({
      where: { status: "Active", OR: [{ expiresOn: null }, { expiresOn: { gt: new Date() } }] },
      select: { productId: true, totalSeats: true, _count: { select: { seats: { where: { revokedOn: null } } } } },
    }),
  ]);
  const out = {};
  for (const h of hardware) out[h.productId] = h._count._all;
  for (const l of licences) out[l.productId] = (out[l.productId] ?? 0) + Math.max(0, l.totalSeats - l._count.seats);
  return out;
}

/**
 * Hand in-stock items of a hardware product to `userId`: the exact units in
 * `assetIds` (the manager picked them), or else the first `count` in stock.
 * Returns the asset numbers handed out (may be fewer than asked; [] if none).
 */
export async function takeHardware(tx, { productId, count, assetIds = null, userId, requestItemId = null, requestId = null, byId = null }) {
  let ids;
  if (assetIds?.length) {
    // Picked units: all of them must still be this product and in stock.
    const rows = await tx.$queryRaw`
      SELECT "id" FROM "asset"
      WHERE "id" = ANY(${assetIds}::int[]) AND "productId" = ${productId} AND "status" = ${HW_STATUS.IN_STOCK}
      FOR UPDATE`;
    if (rows.length !== assetIds.length) throw ApiError.conflict("One of the picked units isn't in stock any more. Refresh and pick again.");
    ids = rows.map((r) => r.id);
  } else {
    // SKIP LOCKED: if someone else is taking stock right now, take different items.
    const rows = await tx.$queryRaw`
      SELECT "id" FROM "asset"
      WHERE "productId" = ${productId} AND "status" = ${HW_STATUS.IN_STOCK}
      ORDER BY "id" LIMIT ${count} FOR UPDATE SKIP LOCKED`;
    if (rows.length === 0) return [];
    ids = rows.map((r) => r.id);
  }
  await tx.asset.updateMany({
    where: { id: { in: ids } },
    data: { status: HW_STATUS.ASSIGNED, assignedToId: userId, assignedOn: new Date(), requestItemId, heldBeforeId: null },
  });
  await recordHistory(tx, ids, `Assigned to ${await nameOf(tx, userId)}`, { byId, requestId, toUserId: userId });
  const assets = await tx.asset.findMany({ where: { id: { in: ids } }, select: { assetNo: true }, orderBy: { id: "asc" } });
  return assets.map((a) => a.assetNo);
}

/**
 * Give `userId` one seat of a software product, from any licence with a free
 * seat. Returns true if a seat was given, false if none is free.
 */
export async function takeSeat(tx, { productId, userId, assignedById, requestItemId = null }) {
  const already = await tx.licenseSeat.findFirst({
    where: { userId, revokedOn: null, license: { productId } },
    select: { id: true },
  });
  if (already) throw ApiError.conflict("They already have a seat of this software");

  const licences = await tx.$queryRaw`
    SELECT "id", "totalSeats" FROM "license"
    WHERE "productId" = ${productId} AND "status" = 'Active'
      AND ("expiresOn" IS NULL OR "expiresOn" > now())
    ORDER BY "expiresOn" DESC NULLS FIRST, "id"
    FOR UPDATE`;
  for (const l of licences) {
    const used = await tx.licenseSeat.count({ where: { licenseId: l.id, revokedOn: null } });
    if (used < l.totalSeats) {
      await tx.licenseSeat.create({ data: { licenseId: l.id, userId, assignedById, requestItemId } });
      return true;
    }
  }
  return false;
}

/**
 * New hardware arrives (the asset manager got it): create the items, already
 * assigned to `userId`. One serial number per item; blanks are allowed.
 */
export async function addHardware(tx, { product, serialNumbers, userId, requestItemId = null, requestId = null, byId = null, warrantyMonths = 12 }) {
  const serials = serialNumbers.map((s) => (typeof s === "string" ? s.trim() : "")).map((s) => s || null);
  const given = serials.filter(Boolean);
  if (new Set(given).size !== given.length) throw ApiError.badRequest("Serial numbers must be different");
  if (given.length) {
    const taken = await tx.asset.findFirst({ where: { serialNumber: { in: given } }, select: { serialNumber: true } });
    if (taken) throw ApiError.conflict(`Serial number ${taken.serialNumber} is already in the register`);
  }
  const numbers = [];
  const holder = await nameOf(tx, userId);
  for (const serialNumber of serials) {
    const asset = await tx.asset.create({
      data: {
        productId: product.id,
        serialNumber,
        barcode: newBarcode(),
        status: HW_STATUS.ASSIGNED,
        assignedToId: userId,
        assignedOn: new Date(),
        purchaseCost: product.unitPrice,
        purchasedOn: new Date(),
        warrantyTill: new Date(Date.now() + warrantyMonths * 30 * DAY),
        requestItemId,
      },
      select: { id: true },
    });
    const assetNo = `AST-${String(asset.id).padStart(5, "0")}`;
    await tx.asset.update({ where: { id: asset.id }, data: { assetNo } });
    await recordHistory(tx, [asset.id], "Added to stock", { byId, requestId });
    await recordHistory(tx, [asset.id], `Assigned to ${holder}`, { byId, requestId, toUserId: userId });
    numbers.push(assetNo);
  }
  return numbers;
}

/**
 * New software seats arrive: add `seats` to the product's current licence (or
 * start a one-year subscription if there is none). Returns the licence id.
 */
export async function addSeats(tx, { product, seats }) {
  const current = await tx.license.findFirst({
    where: { productId: product.id, status: "Active", OR: [{ expiresOn: null }, { expiresOn: { gt: new Date() } }] },
    orderBy: [{ expiresOn: "desc" }],
    select: { id: true },
  });
  if (current) {
    await tx.license.update({ where: { id: current.id }, data: { totalSeats: { increment: seats } } });
    return current.id;
  }
  const created = await tx.license.create({
    data: {
      productId: product.id,
      type: "SUBSCRIPTION",
      totalSeats: seats,
      purchasedOn: new Date(),
      expiresOn: new Date(Date.now() + 365 * DAY),
      costPerSeat: product.unitPrice,
    },
    select: { id: true },
  });
  return created.id;
}
