import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { USER_STATUS } from "../../constants/roles.js";
import { can } from "../../lib/permissions.js";
import { HW_STATUS, availability, recordHistory } from "./stock.js";

export { HW_STATUS };







const TTL = 600;

const seesAll = (user) => can(user, "assets.view_all") || can(user, "assets.manage") || can(user, "assets.labels");
const manages = (user) => can(user, "assets.manage");
const seesPrices = (user) => can(user, "prices.view");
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


export const people = () =>
  cached(
    "users:people:v2", 
    TTL,
    () => prisma.user.findMany({ where: { status: USER_STATUS.ACTIVE }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, role: true } }),
    { tags: [TAG.USERS] },
  );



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
  labelPrintedAt: true,
  product: productBrief,
  assignedTo: person,
};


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


/**
 * Stamps the labels that just went to the printer, so the next run can leave
 * them out. A reprint is still possible — the page just stops offering the
 * same sticker twice by accident.
 */
export async function markLabelsPrinted(ids) {
  const wanted = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!wanted.length) throw ApiError.badRequest("No labels to mark");
  if (wanted.length > 2000) throw ApiError.badRequest("That's more labels than one print run");

  const { count } = await prisma.asset.updateMany({ where: { id: { in: wanted } }, data: { labelPrintedAt: new Date() } });
  await bump(TAG.INVENTORY);
  return { marked: count };
}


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
        ? { assignedToId, assignedOn: new Date(), status: HW_STATUS.ASSIGNED, heldBeforeId: null }
        : { assignedToId: null, assignedOn: null, status: HW_STATUS.IN_STOCK, requestItemId: null, heldBeforeId: null },
      select: hardwareSelect,
    });
    const was = asset.assignedTo?.name;
    const event = !assignedToId
      ? `Returned to stock${was ? ` (was with ${was})` : ""}`
      : was
        ? `Moved from ${was} to ${row.assignedTo.name}`
        : `Assigned to ${row.assignedTo.name}`;
    await recordHistory(tx, [assetId], event, { byId: actor?.id ?? null, toUserId: assignedToId || null });
    return row;
  });
  await bump(TAG.INVENTORY);
  return updated;
}



const DAY = 86_400_000;
const daysLeft = (date) => (date ? Math.ceil((new Date(date).getTime() - Date.now()) / DAY) : null);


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
  
  return seats.map((s) => ({ ...s, daysLeft: daysLeft(s.license.expiresOn) }));
}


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


export async function assignSeat(licenseIdParam, userId, actor) {
  const licenseId = toId(licenseIdParam, "Licence");
  await activeUser(userId);

  const seat = await prisma.$transaction(async (tx) => {
    
    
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


export async function revokeSeat(seatIdParam) {
  const seatId = toId(seatIdParam, "Seat");
  const seat = await prisma.licenseSeat.findUnique({ where: { id: seatId }, select: { revokedOn: true } });
  if (!seat) throw ApiError.notFound("Seat not found");
  if (seat.revokedOn) throw ApiError.conflict("This seat was already taken back");
  await prisma.licenseSeat.update({ where: { id: seatId }, data: { revokedOn: new Date() } });
  await bump(TAG.INVENTORY);
}




export function stockLevels() {
  return cached(
    "inventory:levels:v2",
    TTL,
    async () => {
      const [products, available, assignedHw, seatsUsed, waiting] = await Promise.all([
        prisma.product.findMany({
          where: { status: "Active" },
          orderBy: [{ categoryId: "asc" }, { subcategoryId: "asc" }, { brand: "asc" }],
          select: {
            id: true,
            brand: true,
            productName: true,
            reorderLevel: true,
            reorderQty: true,
            subcategory: { select: { name: true } },
            category: { select: { kind: true } },
          },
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
          
          const under = p.reorderLevel > 0 ? Math.max(0, p.reorderLevel - avail) : 0;
          return {
            product: p,
            available: avail,
            inUse: inUse[p.id] ?? 0,
            waiting: want,
            under,
            low: want > avail || under > 0 || (avail === 0 && (inUse[p.id] ?? 0) > 0),
          };
        })
        
        .filter((r) => r.available || r.inUse || r.waiting || r.product.reorderLevel);
    },
    { tags: [TAG.INVENTORY, TAG.REQUESTS, TAG.CATALOG] },
  );
}




export async function givenOut(user) {
  const all = seesAll(user);
  return cached(
    all ? "inventory:given:all" : `inventory:given:user:${user.id}`,
    TTL,
    async () => {
      const mine = all ? {} : { OR: [{ eventById: user.id }, { request: { reportingToId: user.id } }] };
      const seatMine = all ? {} : { OR: [{ assignedById: user.id }, { requestItem: { request: { reportingToId: user.id } } }] };

      const [handouts, seats] = await Promise.all([
        prisma.assetHistory.findMany({
          where: { toUserId: { not: null }, ...mine },
          orderBy: [{ eventTime: "desc" }, { id: "desc" }],
          select: {
            id: true,
            assetId: true,
            eventTime: true,
            toUser: person,
            eventBy: { select: { id: true, name: true } },
            request: { select: { id: true, requestNo: true } },
            asset: {
              select: { assetNo: true, barcode: true, serialNumber: true, status: true, assignedToId: true, assignedTo: { select: { name: true } }, product: productBrief },
            },
          },
        }),
        prisma.licenseSeat.findMany({
          where: seatMine,
          orderBy: { assignedOn: "desc" },
          select: {
            id: true,
            assignedOn: true,
            revokedOn: true,
            user: person,
            assignedBy: { select: { id: true, name: true } },
            requestItem: { select: { request: { select: { id: true, requestNo: true } } } },
            license: { select: { id: true, type: true, product: productBrief } },
          },
        }),
      ]);

      
      
      const assetIds = [...new Set(handouts.map((h) => h.assetId))];
      const latest = assetIds.length
        ? await prisma.assetHistory.groupBy({ by: ["assetId"], where: { assetId: { in: assetIds }, toUserId: { not: null } }, _max: { id: true } })
        : [];
      const latestOf = new Map(latest.map((l) => [l.assetId, l._max.id]));

      const rows = [];
      const seen = new Set();
      for (const h of handouts) {
        if (seen.has(h.assetId)) continue; 
        seen.add(h.assetId);
        const a = h.asset;
        const current = latestOf.get(h.assetId) === h.id && a.assignedToId === h.toUser?.id;
        const state = current
          ? "With them"
          : a.status === HW_STATUS.ASSIGNED
            ? `Now with ${a.assignedTo?.name ?? "someone else"}`
            : a.status === HW_STATUS.IN_STOCK
              ? "Back in stock"
              : a.status;
        rows.push({
          key: `hw-${h.assetId}`,
          kind: "HARDWARE",
          assetNo: a.assetNo,
          barcode: a.barcode,
          serialNumber: a.serialNumber,
          product: a.product,
          to: h.toUser,
          by: h.eventBy,
          on: h.eventTime,
          request: h.request,
          current,
          state,
        });
      }
      for (const s of seats) {
        rows.push({
          key: `sw-${s.id}`,
          kind: "SOFTWARE",
          assetNo: null,
          barcode: null,
          serialNumber: null,
          licenseType: s.license.type,
          product: s.license.product,
          to: s.user,
          by: s.assignedBy,
          on: s.assignedOn,
          request: s.requestItem?.request ?? null,
          current: !s.revokedOn,
          state: s.revokedOn ? "Taken back" : "With them",
        });
      }
      return rows.sort((x, y) => new Date(y.on) - new Date(x.on));
    },
    { tags: [TAG.INVENTORY, TAG.REQUESTS, TAG.USERS] },
  );
}


export function teamHoldings(user) {
  return cached(
    `inventory:team:${user.id}`,
    TTL,
    async () => {
      const [hardware, seats] = await Promise.all([
        prisma.asset.findMany({
          where: { assignedTo: { reportingToId: user.id } },
          orderBy: [{ assignedOn: "desc" }, { id: "desc" }],
          select: { id: true, assetNo: true, barcode: true, serialNumber: true, status: true, assignedOn: true, assignedTo: person, product: productBrief },
        }),
        prisma.licenseSeat.findMany({
          where: { revokedOn: null, user: { reportingToId: user.id } },
          orderBy: { assignedOn: "desc" },
          select: { id: true, assignedOn: true, user: person, license: { select: { type: true, expiresOn: true, product: productBrief } } },
        }),
      ]);
      return [
        ...hardware.map((a) => ({
          key: `hw-${a.id}`,
          kind: "HARDWARE",
          assetNo: a.assetNo,
          barcode: a.barcode,
          serialNumber: a.serialNumber,
          status: a.status,
          product: a.product,
          holder: a.assignedTo,
          since: a.assignedOn,
        })),
        ...seats.map((s) => ({
          key: `sw-${s.id}`,
          kind: "SOFTWARE",
          assetNo: null,
          barcode: null,
          serialNumber: null,
          licenseType: s.license.type,
          status: "Active",
          product: s.license.product,
          holder: s.user,
          since: s.assignedOn,
        })),
      ].sort((x, y) => new Date(y.since) - new Date(x.since));
    },
    { tags: [TAG.INVENTORY, TAG.USERS] },
  );
}



const WARRANTY_SOON = 60; 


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
  if (!card || !can(user, "assets.scan")) throw ApiError.notFound("No asset with that code");

  const days = card.warrantyTill ? Math.ceil((new Date(card.warrantyTill).getTime() - Date.now()) / 86_400_000) : null;
  const { purchaseCost, requestItem, ...rest } = card;
  return {
    ...rest,
    ...(seesPrices(user) && { purchaseCost }),
    request: requestItem?.request ?? null,
    warranty: days === null ? { state: "none" } : { state: days < 0 ? "ended" : days <= WARRANTY_SOON ? "soon" : "active", daysLeft: days },
  };
}
