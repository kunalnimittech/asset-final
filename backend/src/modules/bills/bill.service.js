import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { env } from "../../config/env.js";
import { deleteFile, folderPath, slug, uploadFile } from "../../lib/imagekit.js";
import { DOCUMENT_TYPES } from "../../middleware/upload.js";

export const STATUS = Object.freeze({
  DRAFT: "Draft",
  AWAITING: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PAID: "Paid",
  CANCELLED: "Cancelled",
});

/** Still needs somebody to do something. */
export const LIVE = [STATUS.DRAFT, STATUS.AWAITING, STATUS.APPROVED, STATUS.REJECTED];
const FINISHED = [STATUS.PAID, STATUS.CANCELLED];

export const LINE_KINDS = Object.freeze(["visit", "labour", "parts", "transport", "other"]);
const LINE_LABEL = Object.freeze({
  visit: "Visit / conveyance",
  labour: "Labour",
  parts: "Parts",
  transport: "Transport",
  other: "Other",
});

/**
 * intra — the party is in our state: CGST + SGST, half each.
 * inter — another state: IGST, the whole rate.
 * none  — they have no GSTIN (an unregistered local shop), so no tax at all.
 */
export const TAX_MODES = Object.freeze({ INTRA: "intra", INTER: "inter", NONE: "none" });
const TAX_MODE_LABEL = Object.freeze({
  intra: "CGST + SGST (same state)",
  inter: "IGST (other state)",
  none: "No GST (unregistered)",
});

export const PAYMENT_MODES = Object.freeze(["Bank transfer", "UPI", "Cheque", "Cash", "Card"]);

/**
 * The rate a new line opens with. A DEFAULT, not the law: repair of computers
 * and peripherals (SAC 998713) sits at 18% today, and the accountant can change
 * any line. Whatever they settle on is copied onto the line, so a rate change
 * next year cannot move a bill that is already paid.
 */
const GST_DEFAULT = 18;
const REPAIR_SAC = "998713";

/** An in-house job is never billed — our own people are on salary. */
const BILLABLE_ROUTES = Object.freeze(["warranty", "official", "unofficial"]);

const MAX_ATTACHMENTS = 5;
const EXT = Object.freeze({
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
});

const TTL = 120;
const TAGS = [TAG.BILLS, TAG.WORK_ORDERS, TAG.REPAIR, TAG.USERS];

const manages = (user) => can(user, "bills.manage");
const approves = (user) => can(user, "bills.approve");
const views = (user) => manages(user) || approves(user) || can(user, "bills.view");

const person = { select: { id: true, name: true, email: true, image: true } };

function toId(value, what = "Bill") {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

const text = (v) => (typeof v === "string" ? v.trim() : "");
const clean = (v) => text(v) || null;

// ------------------------------------------------------------------- money
// Everything is counted in paise as whole numbers. Adding up rupees as floats
// leaves a stray paisa behind, and on a bill somebody has to sign, it shows.

const toPaise = (v) => Math.round(Number(v) * 100);
const toRupees = (p) => Number((p / 100).toFixed(2));
const num = (v) => (v === null || v === undefined ? null : Number(v));

/**
 * Work out every line's amount and tax, then the bill's totals.
 * Returns paise throughout; the caller converts once, at the edge.
 */
function totals(lines, taxMode) {
  const priced = lines.map((l) => {
    const amountP = Math.round(Number(l.quantity) * toPaise(l.rate));
    const gstRate = taxMode === TAX_MODES.NONE ? 0 : Number(l.gstRate);
    return { ...l, amountP, gstRate, taxP: Math.round((amountP * gstRate) / 100) };
  });

  const subTotal = priced.reduce((sum, l) => sum + l.amountP, 0);
  const tax = priced.reduce((sum, l) => sum + l.taxP, 0);

  // Half of an odd number of paise has to land somewhere: CGST takes the floor,
  // SGST the remainder, so the two always add back to the tax exactly.
  const cgst = taxMode === TAX_MODES.INTRA ? Math.floor(tax / 2) : 0;
  const sgst = taxMode === TAX_MODES.INTRA ? tax - cgst : 0;
  const igst = taxMode === TAX_MODES.INTER ? tax : 0;

  return { priced, subTotal, cgst, sgst, igst, grandTotal: subTotal + cgst + sgst + igst };
}

/** What the party's state means for tax, when nobody says otherwise. */
export function suggestTaxMode(party) {
  if (!text(party?.gstin)) return TAX_MODES.NONE;
  const ours = text(env.company.state).toLowerCase();
  const theirs = text(party?.state).toLowerCase();
  if (!ours || !theirs) return TAX_MODES.INTRA;
  return ours === theirs ? TAX_MODES.INTRA : TAX_MODES.INTER;
}

// -------------------------------------------------------------------- read

const listSelect = {
  id: true,
  billNo: true,
  status: true,
  route: true,
  taxMode: true,
  partyName: true,
  partyKind: true,
  vendorInvoiceNo: true,
  vendorInvoiceDate: true,
  subTotal: true,
  grandTotal: true,
  paidOn: true,
  createdAt: true,
  updatedAt: true,
  raisedBy: person,
  approvedBy: person,
  workOrder: { select: { id: true, workOrderNo: true, title: true, status: true } },
  asset: { select: { id: true, assetNo: true, product: { select: { brand: true, productName: true } } } },
  _count: { select: { attachments: true } },
};

const toRow = ({ _count, subTotal, grandTotal, ...b }) => ({
  ...b,
  subTotal: num(subTotal),
  grandTotal: num(grandTotal),
  attachments: _count.attachments,
});

/** Every bill, newest first. Only people who may see bills get here. */
export async function list(user) {
  if (!views(user)) throw ApiError.forbidden("You can't see bills");
  return cached("bills:list:all", TTL, () => prisma.bill.findMany({ select: listSelect, orderBy: { id: "desc" } }).then((r) => r.map(toRow)), { tags: TAGS });
}

const loadDetail = (id) =>
  prisma.bill.findUnique({
    where: { id },
    select: {
      ...listSelect,
      partyGstin: true,
      partyState: true,
      partyAddress: true,
      partyPhone: true,
      cgst: true,
      sgst: true,
      igst: true,
      notes: true,
      rejectReason: true,
      approvedAt: true,
      paymentMode: true,
      paymentRef: true,
      repairContact: { select: { id: true, name: true, kind: true, company: true, phone: true, email: true, state: true, gstin: true } },
      workOrder: {
        select: {
          id: true,
          workOrderNo: true,
          title: true,
          status: true,
          route: true,
          itemLabel: true,
          workNote: true,
          closedAt: true,
          complaint: { select: { id: true, complaintNo: true, title: true } },
        },
      },
      asset: {
        select: { id: true, assetNo: true, serialNumber: true, warrantyTill: true, product: { select: { brand: true, productName: true, hsnCode: true } } },
      },
      lines: { orderBy: { id: "asc" } },
      attachments: {
        orderBy: { id: "asc" },
        select: { id: true, url: true, thumbnailUrl: true, fileType: true, mimeType: true, name: true, size: true, createdAt: true, uploadedBy: person },
      },
      timeline: { orderBy: { id: "asc" }, select: { id: true, event: true, eventTime: true, eventBy: { select: { id: true, name: true } } } },
    },
  });

/** One bill in full, plus what the viewer may do with it. */
export async function getById(idParam, user) {
  if (!views(user)) throw ApiError.forbidden("You can't see bills");
  const id = toId(idParam);
  const b = await cached(`bills:detail:${id}`, TTL, () => loadDetail(id), { tags: TAGS });
  if (!b) throw ApiError.notFound("Bill not found");

  const { _count, ...rest } = b;
  const editable = [STATUS.DRAFT, STATUS.REJECTED].includes(b.status);
  return {
    ...rest,
    subTotal: num(b.subTotal),
    cgst: num(b.cgst),
    sgst: num(b.sgst),
    igst: num(b.igst),
    grandTotal: num(b.grandTotal),
    taxModeLabel: TAX_MODE_LABEL[b.taxMode] ?? b.taxMode,
    lines: b.lines.map((l) => ({
      ...l,
      kindLabel: LINE_LABEL[l.kind] ?? l.kind,
      quantity: num(l.quantity),
      rate: num(l.rate),
      amount: num(l.amount),
      gstRate: num(l.gstRate),
      taxAmount: num(l.taxAmount),
    })),
    billedTo: { name: env.company.name, gstin: env.company.gstin || null, state: env.company.state || null, address: env.company.address || null },
    can: {
      edit: manages(user) && editable,
      submit: manages(user) && editable && b.lines.length > 0,
      approve: approves(user) && b.status === STATUS.AWAITING,
      pay: manages(user) && b.status === STATUS.APPROVED,
      attach: manages(user) && b.status !== STATUS.CANCELLED,
      cancel: manages(user) && !FINISHED.includes(b.status),
    },
  };
}

/**
 * The jobs waiting to be billed: finished, sent to accounts by an admin, going
 * to somebody outside, and with no bill on them yet. The accountant's inbox.
 */
export async function queue(user) {
  if (!views(user)) throw ApiError.forbidden("You can't see bills");
  return cached(
    "bills:queue",
    60,
    () =>
      prisma.workOrder.findMany({
        where: {
          status: "Done",
          route: { in: BILLABLE_ROUTES },
          sentToAccountsAt: { not: null },
          bills: { none: { status: { notIn: [STATUS.CANCELLED] } } },
        },
        orderBy: { sentToAccountsAt: "asc" },
        select: {
          id: true,
          workOrderNo: true,
          title: true,
          itemLabel: true,
          route: true,
          workNote: true,
          closedAt: true,
          sentToAccountsAt: true,
          repairContact: { select: { id: true, name: true, kind: true, company: true, phone: true, state: true, gstin: true } },
          asset: { select: { id: true, assetNo: true, warrantyTill: true, product: { select: { brand: true, productName: true } } } },
        },
      }),
    { tags: TAGS },
  );
}

/** The number beside "Bills" in the sidebar: whatever is on this person's plate. */
export const openCount = async (user) => {
  if (!views(user)) return 0;
  const onlyApproves = approves(user) && !manages(user);
  return cached(
    `bills:open:${onlyApproves ? "approver" : "all"}`,
    60,
    () => prisma.bill.count({ where: onlyApproves ? { status: STATUS.AWAITING } : { status: { in: LIVE } } }),
    { tags: TAGS },
  );
};

/** Everything one asset has cost us in repairs, for its own page. */
export async function forAsset(assetIdParam, user) {
  if (!views(user)) return null;
  const assetId = toId(assetIdParam, "Asset");
  return cached(
    `bills:asset:${assetId}`,
    TTL,
    async () => {
      const rows = await prisma.bill.findMany({
        where: { assetId, status: { notIn: [STATUS.CANCELLED] } },
        orderBy: { id: "desc" },
        select: {
          id: true,
          billNo: true,
          status: true,
          partyName: true,
          grandTotal: true,
          paidOn: true,
          vendorInvoiceNo: true,
          createdAt: true,
          workOrder: { select: { id: true, workOrderNo: true } },
          _count: { select: { attachments: true } },
        },
      });
      const sum = (keep) => rows.filter(keep).reduce((total, r) => total + toPaise(r.grandTotal), 0);
      return {
        bills: rows.map(({ _count, grandTotal, ...r }) => ({ ...r, grandTotal: num(grandTotal), attachments: _count.attachments })),
        paid: toRupees(sum((r) => r.status === STATUS.PAID)),
        pending: toRupees(sum((r) => r.status !== STATUS.PAID)),
      };
    },
    { tags: [...TAGS, TAG.INVENTORY] },
  );
}

// ------------------------------------------------------------------- write

/** Check the lines the accountant typed, and fill in what they left out. */
function readLines(input, taxMode) {
  if (!Array.isArray(input) || input.length === 0) throw ApiError.badRequest("A bill needs at least one line");
  if (input.length > 30) throw ApiError.badRequest("Keep it under 30 lines");

  return input.map((raw, i) => {
    const at = `Line ${i + 1}`;
    const kind = raw.kind ?? "other";
    if (!LINE_KINDS.includes(kind)) throw ApiError.badRequest(`${at}: kind must be one of ${LINE_KINDS.join(", ")}`);

    const description = text(raw.description) || LINE_LABEL[kind];
    if (description.length > 200) throw ApiError.badRequest(`${at}: keep the description under 200 characters`);

    const quantity = raw.quantity === undefined || raw.quantity === "" ? 1 : Number(raw.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10_000) throw ApiError.badRequest(`${at}: that quantity doesn't look right`);

    const rate = Number(raw.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 9_999_999) throw ApiError.badRequest(`${at}: that rate doesn't look right`);

    const gstRate = raw.gstRate === undefined || raw.gstRate === "" ? GST_DEFAULT : Number(raw.gstRate);
    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) throw ApiError.badRequest(`${at}: that GST rate doesn't look right`);

    const hsnSac = text(raw.hsnSac) || (kind === "parts" ? null : REPAIR_SAC);
    if (hsnSac && !/^\d{4,8}$/.test(hsnSac)) throw ApiError.badRequest(`${at}: an HSN or SAC code is 4 to 8 digits`);

    return { kind, description, hsnSac, quantity, rate, gstRate: taxMode === TAX_MODES.NONE ? 0 : gstRate };
  });
}

/** Turn priced lines into rows Prisma can write. */
const lineRows = (priced) =>
  priced.map((l) => ({
    kind: l.kind,
    description: l.description,
    hsnSac: l.hsnSac,
    quantity: l.quantity,
    rate: l.rate,
    amount: toRupees(l.amountP),
    gstRate: l.gstRate,
    taxAmount: toRupees(l.taxP),
  }));

const moneyFields = (t) => ({
  subTotal: toRupees(t.subTotal),
  cgst: toRupees(t.cgst),
  sgst: toRupees(t.sgst),
  igst: toRupees(t.igst),
  grandTotal: toRupees(t.grandTotal),
});

function readInvoice(body) {
  const vendorInvoiceNo = clean(body.vendorInvoiceNo);
  if (vendorInvoiceNo && vendorInvoiceNo.length > 40) throw ApiError.badRequest("Keep their invoice number under 40 characters");

  let vendorInvoiceDate = null;
  if (body.vendorInvoiceDate) {
    vendorInvoiceDate = new Date(body.vendorInvoiceDate);
    if (Number.isNaN(vendorInvoiceDate.getTime())) throw ApiError.badRequest("That invoice date doesn't look right");
    if (vendorInvoiceDate > new Date()) throw ApiError.badRequest("That invoice date is in the future");
  }
  return { vendorInvoiceNo, vendorInvoiceDate };
}

const partyFields = (party) => ({
  repairContactId: party.id,
  partyName: party.company ? `${party.name} (${party.company})` : party.name,
  partyKind: party.kind,
  partyGstin: clean(party.gstin),
  partyState: clean(party.state),
  partyAddress: clean(party.address),
  partyPhone: clean(party.phone),
});

const partySelect = { id: true, name: true, kind: true, company: true, phone: true, address: true, state: true, gstin: true };

/**
 * Raise a bill.
 *
 *   off a work order   { workOrderId, lines, vendorInvoiceNo, ... }
 *   on its own         { repairContactId, route, lines, ... }
 *
 * A warranty job with no lines opens with the one charge such a visit usually
 * carries — the technician's conveyance — because the brand covers the rest.
 */
export async function create(user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't raise a bill");

  const workOrderId = body.workOrderId === undefined || body.workOrderId === null || body.workOrderId === "" ? null : toId(body.workOrderId, "Work order");

  let workOrder = null;
  let party = null;
  let route = text(body.route);
  let assetId = null;

  if (workOrderId) {
    workOrder = await prisma.workOrder.findUnique({
      where: { id: workOrderId },
      select: {
        id: true,
        workOrderNo: true,
        status: true,
        route: true,
        itemLabel: true,
        assetId: true,
        repairContact: { select: partySelect },
        bills: { where: { status: { notIn: [STATUS.CANCELLED] } }, select: { billNo: true } },
      },
    });
    if (!workOrder) throw ApiError.notFound("Work order not found");
    if (workOrder.route === "internal") {
      throw ApiError.badRequest(`${workOrder.workOrderNo} was done in-house, so there is nothing to bill — our own people are on salary.`);
    }
    if (workOrder.status !== "Done") throw ApiError.conflict(`${workOrder.workOrderNo} isn't finished yet, so there is nothing to bill.`);
    if (workOrder.bills.length) throw ApiError.conflict(`${workOrder.workOrderNo} is already on ${workOrder.bills[0].billNo}.`);
    if (!workOrder.repairContact) throw ApiError.badRequest("That work order has no repair contact, so there is nobody to pay");
    [party, route, assetId] = [workOrder.repairContact, workOrder.route, workOrder.assetId];
  } else {
    party = await prisma.repairContact.findUnique({ where: { id: Number(body.repairContactId) || 0 }, select: partySelect });
    if (!party) throw ApiError.badRequest("Choose who the bill is from");
    // A brand service centre is only ever on a warranty job; the other two
    // kinds name their own route.
    route = route || (party.kind === "company" ? "warranty" : party.kind);
    if (!BILLABLE_ROUTES.includes(route)) throw ApiError.badRequest(`Route must be one of: ${BILLABLE_ROUTES.join(", ")}`);
    if (body.assetId) assetId = toId(body.assetId, "Asset");
  }

  const taxMode = body.taxMode ? text(body.taxMode) : suggestTaxMode(party);
  if (!Object.values(TAX_MODES).includes(taxMode)) throw ApiError.badRequest(`Tax must be one of: ${Object.values(TAX_MODES).join(", ")}`);
  if (taxMode !== TAX_MODES.NONE && !text(party.gstin)) {
    throw ApiError.badRequest(`${party.name} has no GSTIN on file, so a bill from them can't carry GST. Add their GSTIN, or set the bill to "No GST".`);
  }

  const starter = route === "warranty" ? [{ kind: "visit", description: "Technician visit / conveyance charge", rate: body.visitFee ?? 0 }] : null;
  const t = totals(readLines(body.lines?.length ? body.lines : starter, taxMode), taxMode);
  const { vendorInvoiceNo, vendorInvoiceDate } = readInvoice(body);

  const notes = clean(body.notes);
  if (notes && notes.length > 1000) throw ApiError.badRequest("Keep the notes under 1000 characters");

  const created = await prisma.$transaction(async (tx) => {
    const b = await tx.bill.create({
      data: {
        workOrderId,
        assetId,
        ...partyFields(party),
        vendorInvoiceNo,
        vendorInvoiceDate,
        route,
        taxMode,
        status: STATUS.DRAFT,
        ...moneyFields(t),
        notes,
        raisedById: user.id,
        lines: { create: lineRows(t.priced) },
      },
      select: { id: true },
    });
    const numbered = await tx.bill.update({
      where: { id: b.id },
      data: { billNo: `BILL-${String(b.id).padStart(5, "0")}` },
      select: { id: true, billNo: true, grandTotal: true },
    });
    await tx.billTimeline.create({
      data: { billId: b.id, event: `Raised against ${workOrder?.workOrderNo ?? party.name}: ${TAX_MODE_LABEL[taxMode]}`, eventById: user.id },
    });
    return numbered;
  });

  await bump(TAG.BILLS, TAG.WORK_ORDERS);
  return { ...created, grandTotal: num(created.grandTotal) };
}

/** Change a bill that hasn't been approved yet. Lines are replaced wholesale. */
export async function update(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't change a bill");
  const id = toId(idParam);
  const b = await prisma.bill.findUnique({
    where: { id },
    select: { id: true, billNo: true, status: true, taxMode: true, partyGstin: true, partyName: true, vendorInvoiceNo: true, notes: true },
  });
  if (!b) throw ApiError.notFound("Bill not found");
  if (![STATUS.DRAFT, STATUS.REJECTED].includes(b.status)) {
    throw ApiError.conflict(`${b.billNo} is ${b.status.toLowerCase()}, so it can't be changed. Cancel it and raise a new one.`);
  }

  const taxMode = body.taxMode ? text(body.taxMode) : b.taxMode;
  if (!Object.values(TAX_MODES).includes(taxMode)) throw ApiError.badRequest(`Tax must be one of: ${Object.values(TAX_MODES).join(", ")}`);
  if (taxMode !== TAX_MODES.NONE && !b.partyGstin) throw ApiError.badRequest(`${b.partyName} has no GSTIN on this bill, so it can't carry GST.`);

  const events = [];
  if (taxMode !== b.taxMode) events.push(`Tax ${TAX_MODE_LABEL[b.taxMode]} → ${TAX_MODE_LABEL[taxMode]}`);

  const data = {};
  if (body.lines !== undefined) {
    const t = totals(readLines(body.lines, taxMode), taxMode);
    Object.assign(data, moneyFields(t));
    data.lines = { deleteMany: {}, create: lineRows(t.priced) };
    events.push(`Lines rewritten: ${t.priced.length}, total ₹${toRupees(t.grandTotal)}`);
  } else if (taxMode !== b.taxMode) {
    // The split changed but the lines did not: price them again under the new
    // mode, or the totals would still carry the old tax.
    const existing = await prisma.billLine.findMany({ where: { billId: id }, orderBy: { id: "asc" } });
    const t = totals(
      existing.map((l) => ({ ...l, quantity: num(l.quantity), rate: num(l.rate), gstRate: num(l.gstRate) })),
      taxMode,
    );
    Object.assign(data, moneyFields(t));
    data.lines = { deleteMany: {}, create: lineRows(t.priced) };
  }

  if (body.vendorInvoiceNo !== undefined || body.vendorInvoiceDate !== undefined) {
    const inv = readInvoice(body);
    Object.assign(data, inv);
    if (inv.vendorInvoiceNo !== b.vendorInvoiceNo) events.push(inv.vendorInvoiceNo ? `Their invoice no. ${inv.vendorInvoiceNo}` : "Their invoice number cleared");
  }

  if (body.notes !== undefined) {
    const notes = clean(body.notes);
    if (notes && notes.length > 1000) throw ApiError.badRequest("Keep the notes under 1000 characters");
    if (notes !== b.notes) events.push("Notes updated");
    data.notes = notes;
  }

  if (!events.length && !Object.keys(data).length) return getById(id, user);

  await prisma.bill.update({
    where: { id },
    data: { ...data, taxMode, status: STATUS.DRAFT, rejectReason: null, timeline: { create: events.map((event) => ({ event, eventById: user.id })) } },
  });
  await bump(TAG.BILLS);
  return getById(id, user);
}

/** Hand it to whoever approves bills. */
export async function submit(idParam, user) {
  if (!manages(user)) throw ApiError.forbidden("You can't send a bill for approval");
  const id = toId(idParam);
  const b = await prisma.bill.findUnique({
    where: { id },
    select: { id: true, billNo: true, status: true, partyName: true, grandTotal: true, _count: { select: { lines: true } } },
  });
  if (!b) throw ApiError.notFound("Bill not found");
  if (![STATUS.DRAFT, STATUS.REJECTED].includes(b.status)) throw ApiError.conflict(`${b.billNo} is already ${b.status.toLowerCase()}`);
  if (!b._count.lines) throw ApiError.badRequest("Add at least one line before sending it for approval");

  await prisma.bill.update({
    where: { id },
    data: { status: STATUS.AWAITING, rejectReason: null, timeline: { create: { event: "Sent for approval", eventById: user.id } } },
  });
  await bump(TAG.BILLS);

  await notifyPermission("bills.approve", {
    kind: "bill",
    title: `${b.billNo} needs your approval`,
    body: `${b.partyName} · ₹${num(b.grandTotal)}`,
    link: `/bills/${id}`,
    actorId: user.id,
  });
  return getById(id, user);
}

/** Approve it, or send it back with a reason. */
export async function decide(idParam, user, body = {}) {
  if (!approves(user)) throw ApiError.forbidden("You can't approve bills");
  const id = toId(idParam);
  const b = await prisma.bill.findUnique({
    where: { id },
    select: { id: true, billNo: true, status: true, partyName: true, grandTotal: true, raisedById: true },
  });
  if (!b) throw ApiError.notFound("Bill not found");
  if (b.status !== STATUS.AWAITING) throw ApiError.conflict(`${b.billNo} is ${b.status.toLowerCase()}, so there is nothing to approve`);

  const ok = body.approve !== false;
  const why = text(body.reason);
  if (!ok && !why) throw ApiError.badRequest("Say why you're sending it back");
  if (why.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  await prisma.bill.update({
    where: { id },
    data: ok
      ? {
          status: STATUS.APPROVED,
          approvedById: user.id,
          approvedAt: new Date(),
          rejectReason: null,
          timeline: { create: { event: "Approved for payment", eventById: user.id } },
        }
      : { status: STATUS.REJECTED, rejectReason: why, timeline: { create: { event: `Sent back: ${why}`, eventById: user.id } } },
  });
  await bump(TAG.BILLS);

  if (b.raisedById) {
    await notify([b.raisedById], {
      kind: "bill",
      title: ok ? `${b.billNo} is approved` : `${b.billNo} came back to you`,
      body: ok ? `${b.partyName} · ₹${num(b.grandTotal)} — you can pay it now.` : why,
      link: `/bills/${id}`,
      actorId: user.id,
    });
  }
  return getById(id, user);
}

/** Record the payment. Only after somebody approved it. */
export async function pay(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't pay a bill");
  const id = toId(idParam);
  const b = await prisma.bill.findUnique({
    where: { id },
    select: { id: true, billNo: true, status: true, partyName: true, grandTotal: true, approvedById: true },
  });
  if (!b) throw ApiError.notFound("Bill not found");
  if (b.status === STATUS.PAID) throw ApiError.conflict(`${b.billNo} is already paid`);
  if (b.status !== STATUS.APPROVED) throw ApiError.conflict(`${b.billNo} has to be approved before it can be paid`);

  const mode = text(body.paymentMode);
  if (!PAYMENT_MODES.includes(mode)) throw ApiError.badRequest(`How it was paid must be one of: ${PAYMENT_MODES.join(", ")}`);

  const ref = clean(body.paymentRef);
  if (ref && ref.length > 60) throw ApiError.badRequest("Keep the reference under 60 characters");

  let paidOn = new Date();
  if (body.paidOn) {
    paidOn = new Date(body.paidOn);
    if (Number.isNaN(paidOn.getTime())) throw ApiError.badRequest("That payment date doesn't look right");
    if (paidOn > new Date()) throw ApiError.badRequest("That payment date is in the future");
  }

  await prisma.bill.update({
    where: { id },
    data: {
      status: STATUS.PAID,
      paidOn,
      paymentMode: mode,
      paymentRef: ref,
      timeline: { create: { event: `Paid ₹${num(b.grandTotal)} by ${mode}${ref ? ` (${ref})` : ""}`, eventById: user.id } },
    },
  });
  await bump(TAG.BILLS);

  if (b.approvedById) {
    await notify([b.approvedById], {
      kind: "bill",
      title: `${b.billNo} is paid`,
      body: `${b.partyName} · ₹${num(b.grandTotal)} by ${mode}`,
      link: `/bills/${id}`,
      actorId: user.id,
    });
  }
  return getById(id, user);
}

/** Drop a bill. The work order goes back into the accountant's queue. */
export async function cancel(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't cancel a bill");
  const id = toId(idParam);
  const b = await prisma.bill.findUnique({ where: { id }, select: { id: true, billNo: true, status: true } });
  if (!b) throw ApiError.notFound("Bill not found");
  if (FINISHED.includes(b.status)) throw ApiError.conflict(`${b.billNo} is already ${b.status.toLowerCase()}`);

  const why = text(body.reason);
  if (why.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  await prisma.bill.update({
    where: { id },
    data: { status: STATUS.CANCELLED, timeline: { create: { event: why ? `Cancelled: ${why}` : "Cancelled", eventById: user.id } } },
  });
  await bump(TAG.BILLS, TAG.WORK_ORDERS);
  return getById(id, user);
}

/**
 * File their invoice against the bill. The uploader's name travels with the
 * file, so a year from now it is clear who put it there.
 */
export async function attach(idParam, user, file) {
  if (!manages(user)) throw ApiError.forbidden("You can't attach an invoice");
  if (!file) throw ApiError.badRequest("Attach the invoice as a PDF, or a photo of it");
  const id = toId(idParam);

  const b = await prisma.bill.findUnique({
    where: { id },
    select: {
      id: true,
      billNo: true,
      status: true,
      partyName: true,
      asset: { select: { assetNo: true, product: { select: { brand: true, productName: true } } } },
      _count: { select: { attachments: true } },
    },
  });
  if (!b) throw ApiError.notFound("Bill not found");
  if (b.status === STATUS.CANCELLED) throw ApiError.conflict(`${b.billNo} is cancelled`);
  if (b._count.attachments >= MAX_ATTACHMENTS) throw ApiError.conflict(`Up to ${MAX_ATTACHMENTS} files per bill`);

  const item = b.asset ? `${b.asset.assetNo} ${b.asset.product.brand} ${b.asset.product.productName}` : "no-asset";
  const folder = folderPath("bills", slug(item, "no-asset"));
  const ext = EXT[file.mimetype] ?? "bin";

  const uploaded = await uploadFile({
    buffer: file.buffer,
    mimeType: file.mimetype,
    fileName: `${b.billNo}-${b._count.attachments + 1}.${ext}`,
    folder,
    tags: [b.billNo, slug(b.partyName, "party")],
  });

  let attachment;
  try {
    [attachment] = await prisma.$transaction([
      prisma.billAttachment.create({
        data: {
          billId: b.id,
          url: uploaded.url,
          thumbnailUrl: uploaded.thumbnailUrl || null,
          fileId: uploaded.fileId,
          filePath: uploaded.filePath,
          fileType: DOCUMENT_TYPES.includes(file.mimetype) ? "document" : "image",
          mimeType: file.mimetype,
          size: file.size,
          name: file.originalname.slice(0, 200),
          uploadedById: user.id,
        },
        select: { id: true, url: true, thumbnailUrl: true, fileType: true, name: true, size: true },
      }),
      prisma.billTimeline.create({ data: { billId: b.id, event: `Invoice copy added: ${file.originalname.slice(0, 80)}`, eventById: user.id } }),
    ]);
  } catch (err) {
    // Saved nowhere: don't leave an orphan file in ImageKit.
    await deleteFile(uploaded.fileId).catch(() => {});
    throw err;
  }
  await bump(TAG.BILLS);
  return attachment;
}

/** Take an invoice copy off a bill that hasn't been paid yet. */
export async function detach(idParam, fileIdParam, user) {
  if (!manages(user)) throw ApiError.forbidden("You can't remove an invoice");
  const id = toId(idParam);
  const attachmentId = toId(fileIdParam, "File");

  const a = await prisma.billAttachment.findUnique({
    where: { id: attachmentId },
    select: { id: true, billId: true, fileId: true, name: true, bill: { select: { status: true, billNo: true } } },
  });
  if (!a || a.billId !== id) throw ApiError.notFound("File not found");
  if (a.bill.status === STATUS.PAID) throw ApiError.conflict(`${a.bill.billNo} is paid — its invoice copy stays as the record.`);

  await deleteFile(a.fileId);
  await prisma.$transaction([
    prisma.billAttachment.delete({ where: { id: attachmentId } }),
    prisma.billTimeline.create({ data: { billId: id, event: `Invoice copy removed: ${a.name.slice(0, 80)}`, eventById: user.id } }),
  ]);
  await bump(TAG.BILLS);
}

/**
 * An accountant leaving: their unfinished bills lose their owner but keep their
 * place in the queue. Runs inside the caller's transaction (see modules/users),
 * so it writes but never notifies. Returns how many were handed back.
 */
export async function handOffBills(tx, userId, actorId) {
  const rows = await tx.bill.findMany({ where: { raisedById: userId, status: { in: LIVE } }, select: { id: true } });
  if (!rows.length) return 0;
  const ids = rows.map((r) => r.id);
  await tx.bill.updateMany({ where: { id: { in: ids } }, data: { raisedById: null } });
  await tx.billTimeline.createMany({
    data: ids.map((billId) => ({ billId, event: "Back with accounts: whoever raised it is no longer available", eventById: actorId ?? null })),
  });
  return ids.length;
}
