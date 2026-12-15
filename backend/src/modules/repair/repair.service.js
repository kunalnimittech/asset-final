import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";

// The repair contacts: the people we call when something breaks, with their
// phone numbers. They cannot sign in — this is a phone book.
//
//   company    the product brand's own service — used while it's in warranty
//   official   an authorised service centre — out of warranty
//   unofficial a local repair shop — out of warranty
//
// Someone in-house fixing it isn't here: that's one of our own users.

export const KINDS = Object.freeze(["company", "official", "unofficial"]);
export const KIND_LABEL = Object.freeze({ company: "Brand service", official: "Authorised centre", unofficial: "Local shop" });
const STATUSES = ["Active", "Inactive"];
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const TTL = 3600; // changes rarely; every write bumps the tag

const fields = {
  id: true,
  name: true,
  kind: true,
  brand: true,
  company: true,
  phone: true,
  email: true,
  address: true,
  state: true,
  gstin: true,
  notes: true,
  status: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true } },
  _count: { select: { workOrders: true } },
};

/** "jobs" is how many work orders have ever been sent their way. */
const toRow = ({ _count, ...t }) => ({ ...t, jobs: _count.workOrders });

function toId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound("Repair contact not found");
  return id;
}

/** Everyone in the directory, brand service first, then by name. */
export const list = () =>
  cached(
    "repair-contacts:all",
    TTL,
    () => prisma.repairContact.findMany({ select: fields, orderBy: [{ kind: "asc" }, { name: "asc" }] }).then((rows) => rows.map(toRow)),
    // "jobs" counts work orders, so a job moving changes this list too.
    { tags: [TAG.REPAIR, TAG.USERS, TAG.WORK_ORDERS] },
  );

function validate(data, { partial = false } = {}) {
  const errors = [];
  const need = (key) => !partial || data[key] !== undefined;
  if (need("name") && (typeof data.name !== "string" || data.name.trim().length < 2)) errors.push("Give their name");
  if (need("kind") && !KINDS.includes(data.kind)) errors.push(`Kind must be one of: ${KINDS.join(", ")}`);
  if (need("phone")) {
    const phone = typeof data.phone === "string" ? data.phone.trim() : "";
    if (!/^[+\d][\d\s-]{6,19}$/.test(phone)) errors.push("Give a phone number (7 to 20 digits)");
  }
  if (data.email !== undefined && data.email !== null && data.email !== "" && !/^\S+@\S+\.\S+$/.test(data.email)) {
    errors.push("That email doesn't look right");
  }
  if (data.status !== undefined && !STATUSES.includes(data.status)) errors.push(`Status must be one of: ${STATUSES.join(", ")}`);
  // Without a GSTIN a bill from them can't carry GST at all, and without a
  // state it can't tell CGST+SGST from IGST — so both are checked, not assumed.
  if (data.gstin !== undefined && data.gstin !== null && data.gstin !== "" && !GSTIN.test(String(data.gstin).trim().toUpperCase())) {
    errors.push("That GSTIN doesn't look right (15 characters, like 23AAAAA0000A1Z5)");
  }
  for (const key of ["brand", "company", "address", "state", "notes"]) {
    if (data[key] !== undefined && data[key] !== null && typeof data[key] !== "string") errors.push(`${key} must be text`);
  }
  if (errors.length) throw ApiError.badRequest("Validation failed", errors);
}

const clean = (v) => (typeof v === "string" ? v.trim() || null : null);
const gstin = (v) => (typeof v === "string" ? v.trim().toUpperCase() || null : null);

export async function create(data = {}, actor) {
  validate(data);
  const technician = await prisma.repairContact.create({
    data: {
      name: data.name.trim(),
      kind: data.kind,
      // Only brand service is tied to a make; a shop fixes whatever comes in.
      brand: data.kind === "company" ? clean(data.brand) : null,
      company: clean(data.company),
      phone: data.phone.trim(),
      email: clean(data.email),
      address: clean(data.address),
      state: clean(data.state),
      gstin: gstin(data.gstin),
      notes: clean(data.notes),
      createdById: actor?.id ?? null,
    },
    select: fields,
  });
  await bump(TAG.REPAIR);
  return toRow(technician);
}

export async function update(idParam, data = {}, _actor) {
  const id = toId(idParam);
  validate(data, { partial: true });
  const current = await prisma.repairContact.findUnique({ where: { id }, select: { id: true, kind: true } });
  if (!current) throw ApiError.notFound("Repair contact not found");
  const kind = data.kind ?? current.kind;
  const technician = await prisma.repairContact.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.kind !== undefined && { kind: data.kind }),
      ...((data.brand !== undefined || data.kind !== undefined) && { brand: kind === "company" ? clean(data.brand) : null }),
      ...(data.company !== undefined && { company: clean(data.company) }),
      ...(data.phone !== undefined && { phone: data.phone.trim() }),
      ...(data.email !== undefined && { email: clean(data.email) }),
      ...(data.address !== undefined && { address: clean(data.address) }),
      ...(data.state !== undefined && { state: clean(data.state) }),
      ...(data.gstin !== undefined && { gstin: gstin(data.gstin) }),
      ...(data.notes !== undefined && { notes: clean(data.notes) }),
      ...(data.status !== undefined && { status: data.status }),
    },
    select: fields,
  });
  await bump(TAG.REPAIR);
  return toRow(technician);
}

/** Delete only while no work order points at them; otherwise switch them off. */
export async function remove(idParam) {
  const id = toId(idParam);
  const jobs = await prisma.workOrder.count({ where: { repairContactId: id } });
  if (jobs > 0) throw ApiError.conflict(`They're on ${jobs} work order${jobs === 1 ? "" : "s"}. Set them to Inactive instead of deleting.`);
  await prisma.repairContact.delete({ where: { id } });
  await bump(TAG.REPAIR);
}
