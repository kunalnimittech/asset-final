import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { can } from "../../lib/permissions.js";
import { clean, text } from "../../lib/gst.js";
import { ROLES, USER_STATUS } from "../../constants/roles.js";









export const SUPPLIES = Object.freeze(["hardware", "software", "both"]);
export const PAYMENT_TERMS = Object.freeze(["Advance", "On delivery", "7 days", "15 days", "30 days", "45 days", "60 days"]);

const STATUS = Object.freeze({ ACTIVE: "Active", INACTIVE: "Inactive" });

const TTL = 300;
const TAGS = [TAG.VENDORS, TAG.USERS];

const manages = (user) => can(user, "vendors.manage");
const views = (user) => manages(user) || can(user, "vendors.view");

const person = { select: { id: true, name: true, email: true, image: true } };

function toId(value, what = "Vendor") {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

const listSelect = {
  id: true,
  vendorNo: true,
  name: true,
  company: true,
  phone: true,
  email: true,
  city: true,
  state: true,
  gstin: true,
  supplies: true,
  paymentTerms: true,
  leadTimeDays: true,
  warrantyMonths: true,
  portalEnabled: true,
  status: true,
  user: { select: { id: true, name: true, email: true, status: true } },
  repairContact: { select: { id: true, name: true, kind: true } },
  _count: { select: { orders: true } },
};

const toRow = ({ _count, ...v }) => ({ ...v, orders: _count.orders });


export async function list(user, { activeOnly = false } = {}) {
  if (!views(user)) throw ApiError.forbidden("You can't see vendors");
  const rows = await cached(
    "vendors:list",
    TTL,
    () => prisma.vendor.findMany({ select: listSelect, orderBy: [{ status: "asc" }, { name: "asc" }] }).then((r) => r.map(toRow)),
    { tags: TAGS },
  );
  return activeOnly ? rows.filter((v) => v.status === STATUS.ACTIVE) : rows;
}


export async function getById(idParam, user) {
  if (!views(user)) throw ApiError.forbidden("You can't see vendors");
  const id = toId(idParam);
  const v = await cached(
    `vendors:detail:${id}`,
    TTL,
    () =>
      prisma.vendor.findUnique({
        where: { id },
        select: {
          ...listSelect,
          address: true,
          pan: true,
          notes: true,
          createdAt: true,
          createdBy: person,
          orders: {
            orderBy: { id: "desc" },
            take: 20,
            select: { id: true, poNo: true, status: true, grandTotal: true, expectedDate: true, createdAt: true },
          },
        },
      }),
    { tags: [...TAGS, TAG.ORDERS] },
  );
  if (!v) throw ApiError.notFound("Vendor not found");
  const { _count, orders, ...rest } = v;
  return {
    ...rest,
    orders: orders.map((o) => ({ ...o, grandTotal: Number(o.grandTotal) })),
    orderCount: _count.orders,
    can: { edit: manages(user), portal: manages(user) },
  };
}




function readBody(body, { creating }) {
  const data = {};

  if (creating || body.name !== undefined) {
    const name = text(body.name);
    if (name.length < 2 || name.length > 120) throw ApiError.badRequest("A vendor needs a name (2 to 120 characters)");
    data.name = name;
  }

  if (creating || body.phone !== undefined) {
    const phone = text(body.phone);
    if (!/^[0-9+\-\s()]{6,20}$/.test(phone)) throw ApiError.badRequest("That phone number doesn't look right");
    data.phone = phone;
  }

  if (body.email !== undefined) {
    const email = clean(body.email);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw ApiError.badRequest("That email doesn't look right");
    data.email = email;
  }

  for (const field of ["company", "address", "city", "state", "notes"]) {
    if (body[field] !== undefined) {
      const value = clean(body[field]);
      if (value && value.length > (field === "notes" || field === "address" ? 1000 : 120)) {
        throw ApiError.badRequest(`Keep the ${field} shorter`);
      }
      data[field] = value;
    }
  }

  if (body.gstin !== undefined) {
    const gstin = clean(body.gstin)?.toUpperCase() ?? null;
    
    if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$/.test(gstin)) {
      throw ApiError.badRequest("A GSTIN is 15 characters, like 09ABCDE1234F1Z5. Leave it blank if they aren't registered.");
    }
    data.gstin = gstin;
  }

  if (body.pan !== undefined) {
    const pan = clean(body.pan)?.toUpperCase() ?? null;
    if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) throw ApiError.badRequest("A PAN is 10 characters, like ABCDE1234F");
    data.pan = pan;
  }

  if (creating || body.supplies !== undefined) {
    const supplies = text(body.supplies) || "both";
    if (!SUPPLIES.includes(supplies)) throw ApiError.badRequest(`What they supply must be one of: ${SUPPLIES.join(", ")}`);
    data.supplies = supplies;
  }

  if (creating || body.paymentTerms !== undefined) {
    const terms = text(body.paymentTerms) || "On delivery";
    if (!PAYMENT_TERMS.includes(terms)) throw ApiError.badRequest(`Payment terms must be one of: ${PAYMENT_TERMS.join(", ")}`);
    data.paymentTerms = terms;
  }

  for (const [field, max, label] of [
    ["leadTimeDays", 365, "Lead time"],
    ["warrantyMonths", 120, "Warranty"],
  ]) {
    if (body[field] !== undefined) {
      const n = Number(body[field]);
      if (!Number.isInteger(n) || n < 0 || n > max) throw ApiError.badRequest(`${label} must be a whole number up to ${max}`);
      data[field] = n;
    }
  }

  if (body.status !== undefined) {
    const status = text(body.status);
    if (![STATUS.ACTIVE, STATUS.INACTIVE].includes(status)) throw ApiError.badRequest("Status must be Active or Inactive");
    data.status = status;
  }

  return data;
}


export async function create(user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't add a vendor");
  const data = readBody(body, { creating: true });

  
  if (body.repairContactId) {
    const contactId = toId(body.repairContactId, "Repair contact");
    const taken = await prisma.vendor.findUnique({ where: { repairContactId: contactId }, select: { name: true } });
    if (taken) throw ApiError.conflict(`That repair contact is already linked to ${taken.name}`);
    data.repairContactId = contactId;
  }

  const created = await prisma.$transaction(async (tx) => {
    const v = await tx.vendor.create({ data: { ...data, createdById: user.id }, select: { id: true } });
    return tx.vendor.update({
      where: { id: v.id },
      data: { vendorNo: `V-${String(v.id).padStart(4, "0")}` },
      select: { id: true, vendorNo: true, name: true },
    });
  });

  await bump(TAG.VENDORS);
  return created;
}


export async function update(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't change a vendor");
  const id = toId(idParam);
  const v = await prisma.vendor.findUnique({ where: { id }, select: { id: true, name: true, status: true, userId: true } });
  if (!v) throw ApiError.notFound("Vendor not found");

  const data = readBody(body, { creating: false });

  if (body.repairContactId !== undefined) {
    if (body.repairContactId === null || body.repairContactId === "") {
      data.repairContactId = null;
    } else {
      const contactId = toId(body.repairContactId, "Repair contact");
      const taken = await prisma.vendor.findUnique({ where: { repairContactId: contactId }, select: { id: true, name: true } });
      if (taken && taken.id !== id) throw ApiError.conflict(`That repair contact is already linked to ${taken.name}`);
      data.repairContactId = contactId;
    }
  }

  
  
  if (data.status === STATUS.INACTIVE && v.status === STATUS.ACTIVE) {
    const live = await prisma.purchaseOrder.count({ where: { vendorId: id, status: { notIn: ["Closed", "Cancelled", "Rejected", "Short closed"] } } });
    if (live) {
      
      await prisma.purchaseOrder.updateMany({ where: { vendorId: id, status: "Draft" }, data: { status: "Cancelled" } });
    }
  }

  await prisma.vendor.update({ where: { id }, data });
  await bump(TAG.VENDORS, TAG.ORDERS);
  return getById(id, user);
}








export async function setPortal(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't change a vendor's login");
  const id = toId(idParam);
  const v = await prisma.vendor.findUnique({
    where: { id },
    select: { id: true, name: true, vendorNo: true, status: true, portalEnabled: true, user: { select: { id: true, name: true, email: true, role: true } } },
  });
  if (!v) throw ApiError.notFound("Vendor not found");

  const on = body.enabled !== false;

  if (!on) {
    await prisma.vendor.update({ where: { id }, data: { portalEnabled: false } });
    await bump(TAG.VENDORS);
    return getById(id, user);
  }

  if (v.status !== STATUS.ACTIVE) throw ApiError.badRequest(`${v.name} is inactive, so their login can't be switched on`);

  
  let userId = v.user?.id ?? null;
  if (!userId) {
    const email = clean(body.email)?.toLowerCase();
    if (!email) throw ApiError.badRequest("Give the email address they will sign in with");
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, role: true, status: true } });
    if (!existing) {
      throw ApiError.badRequest(
        `No account on ${email} yet. Add them under Setup → Users with the Vendor role first, then switch the portal on — that way they set their own password.`,
      );
    }
    if (existing.role !== ROLES.VENDOR) throw ApiError.badRequest(`${existing.name} is a ${existing.role}, not a vendor. Change their role first.`);
    if (existing.status !== USER_STATUS.ACTIVE) throw ApiError.badRequest(`${existing.name} is deactivated`);
    const already = await prisma.vendor.findUnique({ where: { userId: existing.id }, select: { name: true } });
    if (already) throw ApiError.conflict(`That account already signs in for ${already.name}`);
    userId = existing.id;
  }

  await prisma.vendor.update({ where: { id }, data: { portalEnabled: true, userId } });
  await bump(TAG.VENDORS, TAG.USERS);
  return getById(id, user);
}




export async function forPortalUser(userId) {
  return cached(
    `vendors:portal:${userId}`,
    TTL,
    () =>
      prisma.vendor.findUnique({
        where: { userId },
        select: { id: true, vendorNo: true, name: true, company: true, portalEnabled: true, status: true, gstin: true, state: true },
      }),
    { tags: TAGS },
  );
}




export async function requirePortalVendor(user) {
  const v = await forPortalUser(user.id);
  if (!v) throw ApiError.forbidden("This login isn't linked to a vendor yet. Ask us to switch your portal on.");
  if (!v.portalEnabled || v.status !== STATUS.ACTIVE) throw ApiError.forbidden("Your vendor portal is switched off. Get in touch with us.");
  return v;
}
