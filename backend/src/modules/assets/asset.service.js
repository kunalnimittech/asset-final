import { prisma } from "../../lib/prisma-client.js";
import { cached, invalidate, keys } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { MANAGES_ASSETS, SEES_ALL_ASSETS, USER_STATUS } from "../../constants/roles.js";

// Hardware = ASSET rows (one serial number, one holder).
// Software = LICENSE rows with LICENSE_SEAT rows (many holders, up to totalSeats).

export const HW_STATUS = Object.freeze({ IN_STOCK: "In stock", ASSIGNED: "Assigned", IN_REPAIR: "In repair", RETIRED: "Retired" });
const LIST_TTL = 60;

const seesAll = (user) => SEES_ALL_ASSETS.includes(user.role);
const manages = (user) => MANAGES_ASSETS.includes(user.role);
const person = { select: { id: true, name: true, email: true, image: true } };
const productBrief = { select: { id: true, brand: true, productName: true, subcategory: { select: { name: true } } } };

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
  prisma.user.findMany({
    where: { status: USER_STATUS.ACTIVE },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });

// ---------------- Hardware ----------------

const hardwareSelect = {
  id: true,
  assetNo: true,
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
export function hardwareList(user) {
  if (seesAll(user)) {
    return cached(keys.allHardware(), LIST_TTL, () =>
      prisma.asset.findMany({ select: hardwareSelect, orderBy: { id: "asc" } }),
    );
  }
  return prisma.asset.findMany({ where: { assignedToId: user.id }, select: hardwareSelect, orderBy: { id: "asc" } });
}

/** Hand a laptop/phone to someone (assignedToId) or take it back into stock (null). */
export async function assignHardware(id, assignedToId) {
  const assetId = toId(id, "Asset");
  const asset = await prisma.asset.findUnique({ where: { id: assetId }, select: { status: true, assignedToId: true } });
  if (!asset) throw ApiError.notFound("Asset not found");
  if (asset.status === HW_STATUS.RETIRED || asset.status === HW_STATUS.IN_REPAIR) {
    throw ApiError.badRequest(`This asset is ${asset.status.toLowerCase()} and can't be assigned`);
  }

  if (assignedToId) {
    await activeUser(assignedToId);
    if (asset.assignedToId === assignedToId) throw ApiError.conflict("Already assigned to that person");
  }

  const updated = await prisma.asset.update({
    where: { id: assetId },
    data: assignedToId
      ? { assignedToId, assignedOn: new Date(), status: HW_STATUS.ASSIGNED }
      : { assignedToId: null, assignedOn: null, status: HW_STATUS.IN_STOCK },
    select: hardwareSelect,
  });
  await invalidate(keys.allHardware());
  return updated;
}

// ---------------- Software ----------------

const DAY = 86_400_000;
const daysLeft = (date) => (date ? Math.ceil((new Date(date).getTime() - Date.now()) / DAY) : null);

/** The licence seats you hold right now (your software). */
export async function mySoftware(user) {
  const seats = await prisma.licenseSeat.findMany({
    where: { userId: user.id, revokedOn: null },
    orderBy: { assignedOn: "desc" },
    select: {
      id: true,
      assignedOn: true,
      license: { select: { id: true, type: true, expiresOn: true, vendor: true, product: productBrief } },
    },
  });
  return seats.map((s) => ({ ...s, daysLeft: daysLeft(s.license.expiresOn) }));
}

/**
 * Every licence with its seat count and current holders, for asset staff.
 * The licence key is only sent to the roles that manage licences.
 */
export async function licenseList(user) {
  const all = await cached(keys.licenses(), LIST_TTL, async () =>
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
          seats: {
            where: { revokedOn: null },
            orderBy: { assignedOn: "asc" },
            select: { id: true, assignedOn: true, user: person },
          },
        },
      })
    ).map((l) => ({ ...l, seatsUsed: l.seats.length })),
  );
  // daysLeft is worked out per request so a cached copy never shows a stale count.
  return all.map(({ licenseKey, ...l }) => ({
    ...l,
    daysLeft: daysLeft(l.expiresOn),
    ...(manages(user) && { licenseKey }),
  }));
}

/** Give a person one seat of a licence. */
export async function assignSeat(licenseIdParam, userId, actor) {
  const licenseId = toId(licenseIdParam, "Licence");
  await activeUser(userId);

  const seat = await prisma.$transaction(async (tx) => {
    // Lock the licence row: two admins handing out the last seat at the same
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

    return tx.licenseSeat.create({
      data: { licenseId, userId, assignedById: actor.id },
      select: { id: true, assignedOn: true, user: person },
    });
  });
  await invalidate(keys.licenses());
  return seat;
}

/** Take a seat back. The row stays (revokedOn set) as history. */
export async function revokeSeat(seatIdParam) {
  const seatId = toId(seatIdParam, "Seat");
  const seat = await prisma.licenseSeat.findUnique({ where: { id: seatId }, select: { revokedOn: true } });
  if (!seat) throw ApiError.notFound("Seat not found");
  if (seat.revokedOn) throw ApiError.conflict("This seat was already taken back");
  await prisma.licenseSeat.update({ where: { id: seatId }, data: { revokedOn: new Date() } });
  await invalidate(keys.licenses());
}
