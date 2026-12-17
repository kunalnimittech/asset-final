import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { GST_DEFAULT, TAX_MODES, TAX_MODE_LABEL, clean, financialYear, moneyFields, num, suggestTaxMode, text, toRupees, totals } from "../../lib/gst.js";
import { availability } from "../assets/stock.js";
import * as budgets from "../budgets/budget.service.js";









export const STATUS = Object.freeze({
  DRAFT: "Draft",
  AWAITING: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITH_VENDOR: "With vendor",
  ACCEPTED: "Accepted",
  DISPATCHED: "Dispatched",
  PARTLY: "Partly received",
  RECEIVED: "Received",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
  SHORT_CLOSED: "Short closed",
});


export const OPEN = Object.freeze([
  STATUS.DRAFT,
  STATUS.AWAITING,
  STATUS.APPROVED,
  STATUS.REJECTED,
  STATUS.WITH_VENDOR,
  STATUS.ACCEPTED,
  STATUS.DISPATCHED,
  STATUS.PARTLY,
  STATUS.RECEIVED,
]);


export const FINISHED = Object.freeze([STATUS.CLOSED, STATUS.CANCELLED, STATUS.SHORT_CLOSED]);


export const ON_ORDER = Object.freeze([STATUS.DRAFT, STATUS.AWAITING, STATUS.APPROVED, STATUS.WITH_VENDOR, STATUS.ACCEPTED, STATUS.DISPATCHED, STATUS.PARTLY]);


const RECEIVABLE = Object.freeze([STATUS.ACCEPTED, STATUS.DISPATCHED, STATUS.PARTLY, STATUS.WITH_VENDOR]);

const MAX_LINES = 30;
const MAX_QTY = 500;
const TTL = 120;
const TAGS = [TAG.ORDERS, TAG.VENDORS, TAG.USERS];
const TAGS_BUY = [TAG.REQUESTS, TAG.INVENTORY, TAG.ORDERS, TAG.CATALOG];

const raises = (user) => can(user, "po.create");
const approves = (user) => can(user, "po.approve");
const receives = (user) => can(user, "grn.receive");
const views = (user) => raises(user) || approves(user) || receives(user) || can(user, "po.view");

const person = { select: { id: true, name: true, email: true, image: true } };

export function toId(value, what = "Purchase order") {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

const label = (p) => `${p.brand} ${p.productName}`;





export async function buyList(user) {
  if (!raises(user) && !receives(user) && !views(user)) throw ApiError.forbidden("You can't see the buy list");

  return cached(
    "procurement:buy-list",
    60,
    async () => {
      const [waiting, products, available, onOrder] = await Promise.all([
        
        prisma.requestItem.findMany({
          where: { itemStatus: "Awaiting stock", request: { status: { in: ["In review", "Awaiting stock"] } } },
          select: {
            id: true,
            quantity: true,
            forwardNote: true,
            forwardedAt: true,
            product: { select: { id: true, brand: true, productName: true, unitPrice: true, hsnCode: true, gstRate: true, category: { select: { kind: true } } } },
            request: { select: { id: true, requestNo: true, requestedBy: { select: { id: true, name: true } } } },
            _count: { select: { assets: true, seats: { where: { revokedOn: null } } } },
            demands: { where: { poLine: { po: { status: { in: ON_ORDER } } } }, select: { quantity: true, poLine: { select: { po: { select: { id: true, poNo: true } } } } } },
          },
          orderBy: { forwardedAt: "asc" },
        }),
        
        prisma.product.findMany({
          where: { status: "Active", reorderLevel: { gt: 0 } },
          select: { id: true, brand: true, productName: true, unitPrice: true, hsnCode: true, gstRate: true, reorderLevel: true, reorderQty: true, category: { select: { kind: true } } },
        }),
        availability(),
        
        prisma.pOLine.groupBy({
          by: ["productId"],
          where: { po: { status: { in: ON_ORDER } } },
          _sum: { quantity: true, qtyReceived: true },
        }),
      ]);

      const ordered = {};
      for (const o of onOrder) ordered[o.productId] = Math.max(0, (o._sum.quantity ?? 0) - (o._sum.qtyReceived ?? 0));

      
      const byProduct = new Map();
      const need = (product) => {
        if (!byProduct.has(product.id)) {
          byProduct.set(product.id, {
            product: { id: product.id, label: label(product), kind: product.category.kind, unitPrice: num(product.unitPrice), hsnCode: product.hsnCode, gstRate: num(product.gstRate) },
            fromRequests: 0,
            fromReorder: 0,
            available: available[product.id] ?? 0,
            onOrder: ordered[product.id] ?? 0,
            demands: [],
          });
        }
        return byProduct.get(product.id);
      };

      for (const item of waiting) {
        const still = item.quantity - item._count.assets - item._count.seats;
        if (still <= 0) continue;
        const covered = item.demands.reduce((sum, d) => sum + d.quantity, 0);
        const row = need(item.product);
        row.fromRequests += Math.max(0, still - covered);
        row.demands.push({
          requestItemId: item.id,
          requestId: item.request.id,
          requestNo: item.request.requestNo,
          who: item.request.requestedBy.name,
          needed: still,
          covered,
          note: item.forwardNote,
          forwardedAt: item.forwardedAt,
          onOrderAs: item.demands[0]?.poLine?.po ?? null,
        });
      }

      for (const p of products) {
        const have = available[p.id] ?? 0;
        if (have >= p.reorderLevel) continue;
        const row = need(p);
        row.reorderLevel = p.reorderLevel;
        
        row.fromReorder = Math.max(p.reorderQty || 0, p.reorderLevel - have);
      }

      return [...byProduct.values()]
        .map((row) => ({ ...row, suggested: row.fromRequests + row.fromReorder }))
        
        .filter((row) => row.suggested > 0 || row.demands.some((d) => d.covered > 0))
        .sort((a, b) => b.fromRequests - a.fromRequests || b.suggested - a.suggested);
    },
    { tags: TAGS_BUY },
  );
}




const listSelect = {
  id: true,
  poNo: true,
  status: true,
  taxMode: true,
  subTotal: true,
  grandTotal: true,
  expectedDate: true,
  approvedAt: true,
  sentToVendorAt: true,
  createdAt: true,
  updatedAt: true,
  vendor: { select: { id: true, vendorNo: true, name: true, company: true, portalEnabled: true } },
  budget: { select: { id: true, name: true, fyLabel: true } },
  raisedBy: person,
  approvedBy: person,
  lines: { select: { quantity: true, qtyReceived: true, qtyRejected: true, product: { select: { brand: true, productName: true } } } },
};

const toRow = ({ lines, subTotal, grandTotal, ...po }) => ({
  ...po,
  subTotal: num(subTotal),
  grandTotal: num(grandTotal),
  summary: lines.map((l) => `${l.quantity > 1 ? `${l.quantity} × ` : ""}${label(l.product)}`).join(", "),
  itemCount: lines.reduce((n, l) => n + l.quantity, 0),
  receivedCount: lines.reduce((n, l) => n + l.qtyReceived, 0),
});


export async function list(user, { mine = false } = {}) {
  if (!views(user)) throw ApiError.forbidden("You can't see purchase orders");
  const rows = await cached("procurement:list", TTL, () => prisma.purchaseOrder.findMany({ select: listSelect, orderBy: { id: "desc" } }).then((r) => r.map(toRow)), {
    tags: TAGS,
  });
  return mine ? rows.filter((r) => r.raisedBy?.id === user.id) : rows;
}


export const openCount = async (user) => {
  if (!views(user)) return 0;
  
  const where = approves(user) && !raises(user) ? { status: STATUS.AWAITING } : { status: { in: OPEN } };
  return cached(`procurement:open:${approves(user) && !raises(user) ? "approver" : "all"}`, 60, () => prisma.purchaseOrder.count({ where }), { tags: TAGS });
};


const detailSelect = {
  ...listSelect,
  cgst: true,
  sgst: true,
  igst: true,
  deliverTo: true,
  notes: true,
  vendorNote: true,
  proposedDate: true,
  rejectReason: true,
  overBudgetReason: true,
  acceptedAt: true,
  closedAt: true,
  vendor: {
    select: {
      id: true,
      vendorNo: true,
      name: true,
      company: true,
      phone: true,
      email: true,
      address: true,
      state: true,
      gstin: true,
      paymentTerms: true,
      leadTimeDays: true,
      warrantyMonths: true,
      portalEnabled: true,
      status: true,
    },
  },
  lines: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      quantity: true,
      rate: true,
      gstRate: true,
      hsnSac: true,
      amount: true,
      taxAmount: true,
      qtyReceived: true,
      qtyRejected: true,
      product: { select: { id: true, brand: true, productName: true, model: true, category: { select: { kind: true } } } },
      demands: {
        select: {
          id: true,
          quantity: true,
          requestItem: {
            select: {
              id: true,
              itemStatus: true,
              request: { select: { id: true, requestNo: true, status: true, requestedBy: { select: { id: true, name: true } } } },
            },
          },
        },
      },
    },
  },
  deliveries: {
    orderBy: { id: "desc" },
    select: {
      id: true,
      challanNo: true,
      invoiceNo: true,
      invoiceDate: true,
      transporter: true,
      vehicleNo: true,
      lrNo: true,
      boxes: true,
      dispatchedOn: true,
      expectedOn: true,
      contactPerson: true,
      contactPhone: true,
      notes: true,
      status: true,
      onBehalf: true,
      filledBy: person,
      createdAt: true,
      lines: { select: { poLineId: true, quantity: true } },
      attachments: { select: { id: true, url: true, thumbnailUrl: true, fileType: true, name: true, size: true, createdAt: true } },
    },
  },
  grns: {
    orderBy: { id: "desc" },
    select: {
      id: true,
      grnNo: true,
      receivedOn: true,
      remarks: true,
      status: true,
      receivedBy: person,
      deliveryId: true,
      lines: {
        select: {
          id: true,
          poLineId: true,
          qtyAccepted: true,
          qtyRejected: true,
          rejectReason: true,
          licenseKey: true,
          _count: { select: { assets: true } },
        },
      },
    },
  },
  bills: { orderBy: { id: "desc" }, select: { id: true, billNo: true, kind: true, status: true, grandTotal: true, paidOn: true } },
  timeline: { orderBy: { id: "asc" }, select: { id: true, event: true, eventTime: true, eventBy: { select: { id: true, name: true } } } },
};

const loadDetail = (id) => prisma.purchaseOrder.findUnique({ where: { id }, select: detailSelect });




export const stillDue = (line) => Math.max(0, line.quantity - line.qtyReceived - line.qtyRejected);


export async function getById(idParam, user, { vendorId = null } = {}) {
  if (!vendorId && !views(user)) throw ApiError.forbidden("You can't see purchase orders");
  const id = toId(idParam);
  const po = await cached(`procurement:detail:${id}`, TTL, () => loadDetail(id), { tags: [...TAGS, TAG.REQUESTS, TAG.BILLS] });
  if (!po) throw ApiError.notFound("Purchase order not found");

  
  if (vendorId && po.vendor.id !== vendorId) throw ApiError.notFound("Purchase order not found");

  const lines = po.lines.map((l) => ({
    ...l,
    label: label(l.product),
    rate: num(l.rate),
    gstRate: num(l.gstRate),
    amount: num(l.amount),
    taxAmount: num(l.taxAmount),
    due: stillDue(l),
    demands: l.demands.map((d) => ({
      id: d.id,
      quantity: d.quantity,
      requestItemId: d.requestItem.id,
      itemStatus: d.requestItem.itemStatus,
      requestId: d.requestItem.request.id,
      requestNo: d.requestItem.request.requestNo,
      requestStatus: d.requestItem.request.status,
      who: d.requestItem.request.requestedBy.name,
    })),
  }));

  const everythingIn = lines.every((l) => l.due === 0);
  const anythingIn = lines.some((l) => l.qtyReceived > 0);
  const openDemands = lines.flatMap((l) => l.demands).filter((d) => d.itemStatus !== "Assigned");

  const base = {
    ...po,
    lines,
    subTotal: num(po.subTotal),
    cgst: num(po.cgst),
    sgst: num(po.sgst),
    igst: num(po.igst),
    grandTotal: num(po.grandTotal),
    taxModeLabel: TAX_MODE_LABEL[po.taxMode] ?? po.taxMode,
    bills: po.bills.map((b) => ({ ...b, grandTotal: num(b.grandTotal) })),
    openDemands,
    everythingIn,
  };

  
  if (vendorId) {
    const { budget: _b, raisedBy: _r, approvedBy: _a, overBudgetReason: _o, timeline: _t, bills: _bills, ...forVendor } = base;
    return {
      ...forVendor,
      can: {
        respond: po.status === STATUS.WITH_VENDOR,
        dispatch: [STATUS.ACCEPTED, STATUS.DISPATCHED, STATUS.PARTLY].includes(po.status) && !everythingIn,
      },
    };
  }

  const editable = [STATUS.DRAFT, STATUS.REJECTED].includes(po.status);
  return {
    ...base,
    can: {
      edit: raises(user) && editable,
      submit: raises(user) && editable && lines.length > 0,
      approve: approves(user) && po.status === STATUS.AWAITING,
      send: raises(user) && po.status === STATUS.APPROVED,
      
      recordDispatch: can(user, "delivery.record") && [STATUS.WITH_VENDOR, STATUS.ACCEPTED, STATUS.DISPATCHED, STATUS.PARTLY].includes(po.status) && !everythingIn,
      receive: receives(user) && RECEIVABLE.includes(po.status) && !everythingIn,
      close: raises(user) && [STATUS.RECEIVED, STATUS.PARTLY].includes(po.status) && openDemands.length === 0 && anythingIn,
      shortClose: raises(user) && [STATUS.PARTLY, STATUS.DISPATCHED, STATUS.ACCEPTED].includes(po.status) && anythingIn,
      cancel: raises(user) && !FINISHED.includes(po.status) && !anythingIn,
    },
  };
}




async function readLines(input, vendor) {
  if (!Array.isArray(input) || input.length === 0) throw ApiError.badRequest("A purchase order needs at least one line");
  if (input.length > MAX_LINES) throw ApiError.badRequest(`Keep it under ${MAX_LINES} lines`);

  const productIds = input.map((l) => Number(l.productId));
  if (productIds.some((id) => !Number.isInteger(id) || id < 1)) throw ApiError.badRequest("Pick a product on every line");
  if (new Set(productIds).size !== productIds.length) throw ApiError.badRequest("Each product can only appear once — add the quantities together");

  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, status: "Active" },
    select: { id: true, brand: true, productName: true, unitPrice: true, hsnCode: true, gstRate: true, category: { select: { kind: true } } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  
  if (vendor.supplies !== "both") {
    const wrong = products.find((p) => (p.category.kind === "SOFTWARE" ? "software" : "hardware") !== vendor.supplies);
    if (wrong) throw ApiError.badRequest(`${vendor.name} supplies ${vendor.supplies} only, so ${label(wrong)} can't go on their order`);
  }

  return input.map((raw, i) => {
    const at = `Line ${i + 1}`;
    const product = byId.get(Number(raw.productId));
    if (!product) throw ApiError.badRequest(`${at}: that product isn't in the catalogue any more`);

    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) throw ApiError.badRequest(`${at}: quantity must be 1 to ${MAX_QTY}`);

    
    const rate = raw.rate === undefined || raw.rate === "" ? Number(product.unitPrice) : Number(raw.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 9_999_999) throw ApiError.badRequest(`${at}: that rate doesn't look right`);

    const gstRate = raw.gstRate === undefined || raw.gstRate === "" ? (num(product.gstRate) ?? GST_DEFAULT) : Number(raw.gstRate);
    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) throw ApiError.badRequest(`${at}: that GST rate doesn't look right`);

    const hsnSac = text(raw.hsnSac) || product.hsnCode || null;
    if (hsnSac && !/^\d{4,8}$/.test(hsnSac)) throw ApiError.badRequest(`${at}: an HSN or SAC code is 4 to 8 digits`);

    return { productId: product.id, product, quantity, rate, gstRate, hsnSac, demands: raw.demands };
  });
}





async function readDemands(lines) {
  const wanted = lines.flatMap((line, i) =>
    (Array.isArray(line.demands) ? line.demands : []).map((d) => ({
      lineIndex: i,
      productId: line.productId,
      requestItemId: Number(d.requestItemId),
      quantity: Number(d.quantity),
    })),
  );
  if (!wanted.length) return [];

  for (const d of wanted) {
    if (!Number.isInteger(d.requestItemId) || d.requestItemId < 1) throw ApiError.badRequest("One of the linked request lines isn't valid");
    if (!Number.isInteger(d.quantity) || d.quantity < 1) throw ApiError.badRequest("A linked request line needs a quantity of at least 1");
  }

  const items = await prisma.requestItem.findMany({
    where: { id: { in: wanted.map((d) => d.requestItemId) } },
    select: {
      id: true,
      productId: true,
      quantity: true,
      itemStatus: true,
      product: { select: { brand: true, productName: true } },
      request: { select: { requestNo: true, status: true } },
      _count: { select: { assets: true, seats: { where: { revokedOn: null } } } },
      demands: { where: { poLine: { po: { status: { in: ON_ORDER } } } }, select: { quantity: true, poLine: { select: { po: { select: { poNo: true } } } } } },
    },
  });
  const byId = new Map(items.map((it) => [it.id, it]));

  for (const d of wanted) {
    const item = byId.get(d.requestItemId);
    if (!item) throw ApiError.badRequest("One of the linked request lines no longer exists");
    if (item.productId !== d.productId) throw ApiError.badRequest(`${item.request.requestNo} asked for ${label(item.product)}, which isn't what this line buys`);
    if (item.itemStatus !== "Awaiting stock") throw ApiError.conflict(`${item.request.requestNo} is no longer waiting on stock for ${label(item.product)}`);

    const still = item.quantity - item._count.assets - item._count.seats;
    const covered = item.demands.reduce((sum, x) => sum + x.quantity, 0);
    if (covered >= still) {
      throw ApiError.conflict(`${item.request.requestNo} is already covered by ${item.demands[0]?.poLine?.po?.poNo ?? "another order"}`);
    }
    if (d.quantity > still - covered) throw ApiError.badRequest(`${item.request.requestNo} only needs ${still - covered} more of ${label(item.product)}`);
  }

  
  for (const [i] of lines.entries()) {
    const forLine = wanted.filter((d) => d.lineIndex === i);
    const asked = forLine.reduce((sum, d) => sum + d.quantity, 0);
    if (asked > lines[i].quantity) throw ApiError.badRequest(`Line ${i + 1} buys ${lines[i].quantity}, but ${asked} are promised to requests`);
  }

  return wanted;
}




const vendorSelect = { id: true, name: true, company: true, state: true, gstin: true, status: true, supplies: true, portalEnabled: true, leadTimeDays: true };

function readWhen(value, field, { future = true } = {}) {
  if (!value) return null;
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) throw ApiError.badRequest(`That ${field} doesn't look right`);
  if (future && when < new Date(Date.now() - 86_400_000)) throw ApiError.badRequest(`That ${field} is in the past`);
  return when;
}

const lineRows = (priced) =>
  priced.map((l) => ({
    productId: l.productId,
    quantity: l.quantity,
    rate: l.rate,
    gstRate: l.gstRate,
    hsnSac: l.hsnSac,
    amount: toRupees(l.amountP),
    taxAmount: toRupees(l.taxP),
  }));


export async function create(user, body = {}) {
  if (!raises(user)) throw ApiError.forbidden("You can't raise a purchase order");

  const vendor = await prisma.vendor.findUnique({ where: { id: Number(body.vendorId) || 0 }, select: vendorSelect });
  if (!vendor) throw ApiError.badRequest("Choose the vendor this order goes to");
  if (vendor.status !== "Active") throw ApiError.badRequest(`${vendor.name} is inactive, so a new order can't go to them`);

  const lines = await readLines(body.lines, vendor);
  const demands = await readDemands(lines);

  const taxMode = body.taxMode ? text(body.taxMode) : suggestTaxMode(vendor);
  if (!Object.values(TAX_MODES).includes(taxMode)) throw ApiError.badRequest(`Tax must be one of: ${Object.values(TAX_MODES).join(", ")}`);
  if (taxMode !== TAX_MODES.NONE && !vendor.gstin) {
    throw ApiError.badRequest(`${vendor.name} has no GSTIN on file, so their order can't carry GST. Add their GSTIN, or set the order to "No GST".`);
  }

  const t = totals(lines, taxMode);
  const expectedDate = readWhen(body.expectedDate, "expected date") ?? new Date(Date.now() + (vendor.leadTimeDays || 7) * 86_400_000);
  const deliverTo = clean(body.deliverTo);
  const notes = clean(body.notes);
  if (notes && notes.length > 1000) throw ApiError.badRequest("Keep the notes under 1000 characters");
  if (deliverTo && deliverTo.length > 500) throw ApiError.badRequest("Keep the delivery address under 500 characters");

  const created = await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.create({
      data: {
        vendorId: vendor.id,
        status: STATUS.DRAFT,
        taxMode,
        ...moneyFields(t),
        expectedDate,
        deliverTo,
        notes,
        raisedById: user.id,
        lines: { create: lineRows(t.priced) },
      },
      select: { id: true, lines: { orderBy: { id: "asc" }, select: { id: true } } },
    });

    const fy = financialYear();
    const numbered = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { poNo: `PO-${fy.short}-${String(po.id).padStart(4, "0")}` },
      select: { id: true, poNo: true, grandTotal: true },
    });

    
    if (demands.length) {
      await tx.poDemand.createMany({
        data: demands.map((d) => ({ poLineId: po.lines[d.lineIndex].id, requestItemId: d.requestItemId, quantity: d.quantity })),
      });
    }

    await tx.poTimeline.create({
      data: {
        poId: po.id,
        event: `Raised for ${vendor.name}: ${t.priced.length} line${t.priced.length === 1 ? "" : "s"}, ₹${toRupees(t.grandTotal)}${demands.length ? ` — ${demands.length} request line${demands.length === 1 ? "" : "s"} attached` : ""}`,
        eventById: user.id,
      },
    });
    return numbered;
  });

  await bump(TAG.ORDERS, TAG.REQUESTS);
  return { ...created, grandTotal: num(created.grandTotal) };
}


export async function update(idParam, user, body = {}) {
  if (!raises(user)) throw ApiError.forbidden("You can't change a purchase order");
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: { id: true, poNo: true, status: true, taxMode: true, vendorId: true, notes: true, deliverTo: true },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (![STATUS.DRAFT, STATUS.REJECTED].includes(po.status)) {
    throw ApiError.conflict(`${po.poNo} is ${po.status.toLowerCase()}, so it can't be changed. Cancel it and raise a new one.`);
  }

  
  const vendorId = body.vendorId === undefined ? po.vendorId : Number(body.vendorId);
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId || 0 }, select: vendorSelect });
  if (!vendor) throw ApiError.badRequest("Choose the vendor this order goes to");
  if (vendor.status !== "Active") throw ApiError.badRequest(`${vendor.name} is inactive`);

  const taxMode = body.taxMode ? text(body.taxMode) : vendorId === po.vendorId ? po.taxMode : suggestTaxMode(vendor);
  if (!Object.values(TAX_MODES).includes(taxMode)) throw ApiError.badRequest(`Tax must be one of: ${Object.values(TAX_MODES).join(", ")}`);
  if (taxMode !== TAX_MODES.NONE && !vendor.gstin) throw ApiError.badRequest(`${vendor.name} has no GSTIN on file, so their order can't carry GST.`);

  const events = [];
  const data = { vendorId: vendor.id, taxMode, status: STATUS.DRAFT, rejectReason: null };

  if (vendorId !== po.vendorId) events.push(`Vendor changed to ${vendor.name}`);
  if (taxMode !== po.taxMode) events.push(`Tax ${TAX_MODE_LABEL[po.taxMode]} → ${TAX_MODE_LABEL[taxMode]}`);

  let demands = null;
  let priced = null;
  if (body.lines !== undefined) {
    const lines = await readLines(body.lines, vendor);
    demands = await readDemands(lines);
    const t = totals(lines, taxMode);
    Object.assign(data, moneyFields(t));
    priced = t.priced;
    events.push(`Lines rewritten: ${t.priced.length}, total ₹${toRupees(t.grandTotal)}`);
  } else if (taxMode !== po.taxMode) {
    
    const existing = await prisma.pOLine.findMany({ where: { poId: id }, orderBy: { id: "asc" } });
    const t = totals(
      existing.map((l) => ({ ...l, rate: num(l.rate), gstRate: num(l.gstRate) })),
      taxMode,
    );
    Object.assign(data, moneyFields(t));
  }

  if (body.expectedDate !== undefined) {
    data.expectedDate = readWhen(body.expectedDate, "expected date");
    events.push(data.expectedDate ? `Expected by ${data.expectedDate.toISOString().slice(0, 10)}` : "Expected date cleared");
  }
  if (body.deliverTo !== undefined) {
    data.deliverTo = clean(body.deliverTo);
    if (data.deliverTo && data.deliverTo.length > 500) throw ApiError.badRequest("Keep the delivery address under 500 characters");
    if (data.deliverTo !== po.deliverTo) events.push("Delivery address updated");
  }
  if (body.notes !== undefined) {
    data.notes = clean(body.notes);
    if (data.notes && data.notes.length > 1000) throw ApiError.badRequest("Keep the notes under 1000 characters");
    if (data.notes !== po.notes) events.push("Notes updated");
  }

  await prisma.$transaction(async (tx) => {
    
    
    if (priced) {
      await tx.pOLine.deleteMany({ where: { poId: id } });
      await tx.purchaseOrder.update({ where: { id }, data: { ...data, lines: { create: lineRows(priced) } } });
      const fresh = await tx.pOLine.findMany({ where: { poId: id }, orderBy: { id: "asc" }, select: { id: true } });
      if (demands?.length) {
        await tx.poDemand.createMany({ data: demands.map((d) => ({ poLineId: fresh[d.lineIndex].id, requestItemId: d.requestItemId, quantity: d.quantity })) });
      }
    } else {
      await tx.purchaseOrder.update({ where: { id }, data });
    }
    if (events.length) await tx.poTimeline.createMany({ data: events.map((event) => ({ poId: id, event, eventById: user.id })) });
  });

  await bump(TAG.ORDERS, TAG.REQUESTS);
  return getById(id, user);
}


export async function submit(idParam, user) {
  if (!raises(user)) throw ApiError.forbidden("You can't send a purchase order for approval");
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: { id: true, poNo: true, status: true, grandTotal: true, vendor: { select: { name: true } }, _count: { select: { lines: true } } },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (![STATUS.DRAFT, STATUS.REJECTED].includes(po.status)) throw ApiError.conflict(`${po.poNo} is already ${po.status.toLowerCase()}`);
  if (!po._count.lines) throw ApiError.badRequest("Add at least one line before sending it for approval");

  await prisma.purchaseOrder.update({
    where: { id },
    data: { status: STATUS.AWAITING, rejectReason: null, timeline: { create: { event: "Sent for approval", eventById: user.id } } },
  });
  await bump(TAG.ORDERS);

  await notifyPermission("po.approve", {
    kind: "request",
    title: `${po.poNo} needs your approval`,
    body: `${po.vendor.name} · ₹${num(po.grandTotal)}`,
    link: `/procurements/${id}`,
    actorId: user.id,
  });
  return getById(id, user);
}








export async function decide(idParam, user, body = {}) {
  if (!approves(user)) throw ApiError.forbidden("You can't approve purchase orders");
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: {
      id: true,
      poNo: true,
      status: true,
      grandTotal: true,
      raisedById: true,
      vendor: { select: { name: true } },
      lines: { select: { demands: { select: { requestItem: { select: { request: { select: { id: true, requestNo: true, reportingToId: true, requestedById: true } } } } } } } },
    },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (po.status !== STATUS.AWAITING) throw ApiError.conflict(`${po.poNo} is ${po.status.toLowerCase()}, so there is nothing to approve`);

  const ok = body.approve !== false;
  const why = text(body.reason);

  
  if (!ok) {
    if (!why) throw ApiError.badRequest("Say why you're sending it back");
    if (why.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

    await prisma.purchaseOrder.update({
      where: { id },
      data: { status: STATUS.REJECTED, rejectReason: why, timeline: { create: { event: `Sent back: ${why}`, eventById: user.id } } },
    });
    await bump(TAG.ORDERS);

    if (po.raisedById) {
      await notify([po.raisedById], {
        kind: "request",
        title: `${po.poNo} came back to you`,
        body: why,
        link: `/procurements/${id}`,
        actorId: user.id,
      });
    }

    
    
    const requests = new Map();
    for (const line of po.lines) for (const d of line.demands) requests.set(d.requestItem.request.id, d.requestItem.request);
    for (const r of requests.values()) {
      await prisma.requestTimeline.create({
        data: { requestId: r.id, event: `${po.poNo} wasn't approved: ${why} — still waiting on stock`, eventById: user.id },
      });
      await notify([r.reportingToId, r.requestedById].filter(Boolean), {
        kind: "request",
        title: `${r.requestNo} is still waiting on stock`,
        body: `${po.poNo} wasn't approved: ${why}`,
        link: `/requests/${r.id}`,
        actorId: user.id,
      });
    }
    if (requests.size) await bump(TAG.REQUESTS);

    return getById(id, user);
  }

  
  const budgetId = body.budgetId === undefined || body.budgetId === null || body.budgetId === "" ? null : Number(body.budgetId);
  if (!budgetId) throw ApiError.badRequest("Pick the budget this order comes out of");

  const { budget, over, short } = await budgets.pick(budgetId, num(po.grandTotal));

  
  
  const overReason = text(body.overBudgetReason);
  if (over && !overReason) {
    throw ApiError.badRequest(
      `${budget.name} has ₹${budget.left} left and this order is ₹${num(po.grandTotal)} — ₹${short} over. Say why it should go through anyway, or pick another budget.`,
    );
  }
  if (overReason.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  await prisma.purchaseOrder.update({
    where: { id },
    data: {
      status: STATUS.APPROVED,
      budgetId,
      approvedById: user.id,
      approvedAt: new Date(),
      rejectReason: null,
      overBudgetReason: over ? overReason : null,
      timeline: {
        create: {
          event: over
            ? `Approved against ${budget.name} — ₹${short} over budget: ${overReason}`
            : `Approved against ${budget.name} (₹${budget.left} was left)`,
          eventById: user.id,
        },
      },
    },
  });
  await bump(TAG.ORDERS, TAG.BUDGETS);

  if (po.raisedById) {
    await notify([po.raisedById], {
      kind: "request",
      title: `${po.poNo} is approved`,
      body: `${po.vendor.name} · ₹${num(po.grandTotal)} — send it to them now.`,
      link: `/procurements/${id}`,
      actorId: user.id,
    });
  }
  return getById(id, user);
}






export async function sendToVendor(idParam, user) {
  if (!raises(user)) throw ApiError.forbidden("You can't send a purchase order to a vendor");
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: { id: true, poNo: true, status: true, grandTotal: true, expectedDate: true, vendor: { select: { id: true, name: true, portalEnabled: true, userId: true, status: true } } },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (po.status !== STATUS.APPROVED) throw ApiError.conflict(`${po.poNo} has to be approved before it goes to the vendor`);
  if (po.vendor.status !== "Active") throw ApiError.badRequest(`${po.vendor.name} is inactive`);

  const onPortal = po.vendor.portalEnabled && po.vendor.userId;

  await prisma.purchaseOrder.update({
    where: { id },
    data: {
      status: STATUS.WITH_VENDOR,
      sentToVendorAt: new Date(),
      timeline: {
        create: {
          event: onPortal ? `Sent to ${po.vendor.name} on the portal` : `Sent to ${po.vendor.name} — they aren't on the portal, so send them the copy yourself`,
          eventById: user.id,
        },
      },
    },
  });
  await bump(TAG.ORDERS);

  if (onPortal) {
    await notify([po.vendor.userId], {
      kind: "request",
      title: `New order: ${po.poNo}`,
      body: `₹${num(po.grandTotal)}${po.expectedDate ? ` · wanted by ${po.expectedDate.toISOString().slice(0, 10)}` : ""}`,
      link: `/my-orders/${id}`,
      actorId: user.id,
    });
  }
  return { ...(await getById(id, user)), onPortal: Boolean(onPortal) };
}






export async function vendorRespond(idParam, user, vendor, body = {}) {
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: { id: true, poNo: true, status: true, vendorId: true, raisedById: true, expectedDate: true },
  });
  if (!po || po.vendorId !== vendor.id) throw ApiError.notFound("Purchase order not found");
  if (po.status !== STATUS.WITH_VENDOR) throw ApiError.conflict(`${po.poNo} is ${po.status.toLowerCase()} — there is nothing to answer`);

  const accept = body.accept !== false;
  const note = text(body.note);
  if (note.length > 500) throw ApiError.badRequest("Keep the note under 500 characters");

  
  const proposedDate = body.proposedDate ? readWhen(body.proposedDate, "date") : null;

  if (!accept) {
    if (!note) throw ApiError.badRequest("Tell us why you can't take this order");
    await prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: STATUS.REJECTED,
        vendorNote: note,
        rejectReason: `${vendor.name} declined: ${note}`,
        timeline: { create: { event: `${vendor.name} declined: ${note}`, eventById: user.id } },
      },
    });
    await bump(TAG.ORDERS);
    await notifyPermission("po.create", {
      kind: "request",
      title: `${po.poNo} was declined`,
      body: `${vendor.name}: ${note}`,
      link: `/procurements/${id}`,
      actorId: user.id,
    });
    return { status: STATUS.REJECTED };
  }

  await prisma.purchaseOrder.update({
    where: { id },
    data: {
      status: STATUS.ACCEPTED,
      acceptedAt: new Date(),
      vendorNote: note || null,
      proposedDate,
      timeline: {
        create: {
          event: proposedDate
            ? `${vendor.name} accepted, and asked for ${proposedDate.toISOString().slice(0, 10)} instead${note ? `: ${note}` : ""}`
            : `${vendor.name} accepted${note ? `: ${note}` : ""}`,
          eventById: user.id,
        },
      },
    },
  });
  await bump(TAG.ORDERS);

  await notifyPermission("po.create", {
    kind: "request",
    title: `${po.poNo} was accepted`,
    body: proposedDate ? `${vendor.name} wants ${proposedDate.toISOString().slice(0, 10)} instead` : `${vendor.name} has taken the order`,
    link: `/procurements/${id}`,
    actorId: user.id,
  });
  return { status: STATUS.ACCEPTED, proposedDate };
}






export async function cancel(idParam, user, body = {}) {
  if (!raises(user)) throw ApiError.forbidden("You can't cancel a purchase order");
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: { id: true, poNo: true, status: true, vendor: { select: { userId: true, portalEnabled: true } }, lines: { select: { qtyReceived: true } } },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (FINISHED.includes(po.status)) throw ApiError.conflict(`${po.poNo} is already ${po.status.toLowerCase()}`);
  if (po.lines.some((l) => l.qtyReceived > 0)) {
    throw ApiError.conflict(`Some of ${po.poNo} has already been received, so it can't be cancelled. Short close it instead.`);
  }

  const why = text(body.reason);
  if (why.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  await prisma.purchaseOrder.update({
    where: { id },
    data: { status: STATUS.CANCELLED, closedAt: new Date(), timeline: { create: { event: why ? `Cancelled: ${why}` : "Cancelled", eventById: user.id } } },
  });
  await bump(TAG.ORDERS, TAG.BUDGETS, TAG.REQUESTS);

  if (po.vendor.portalEnabled && po.vendor.userId) {
    await notify([po.vendor.userId], { kind: "request", title: `${po.poNo} was cancelled`, body: why || null, link: `/my-orders/${id}`, actorId: user.id });
  }
  return getById(id, user);
}




export async function shortClose(idParam, user, body = {}) {
  if (!raises(user)) throw ApiError.forbidden("You can't close a purchase order");
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({ where: { id }, select: { id: true, poNo: true, status: true, lines: { select: { quantity: true, qtyReceived: true, qtyRejected: true } } } });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (FINISHED.includes(po.status)) throw ApiError.conflict(`${po.poNo} is already ${po.status.toLowerCase()}`);

  const due = po.lines.reduce((n, l) => n + stillDue(l), 0);
  if (due === 0) throw ApiError.badRequest(`Everything on ${po.poNo} is in — close it instead of short closing it`);

  const why = text(body.reason);
  if (why.length < 3) throw ApiError.badRequest("Say why you're giving up on the rest");
  if (why.length > 500) throw ApiError.badRequest("Keep the reason under 500 characters");

  await prisma.purchaseOrder.update({
    where: { id },
    data: { status: STATUS.SHORT_CLOSED, closedAt: new Date(), timeline: { create: { event: `Short closed with ${due} still due: ${why}`, eventById: user.id } } },
  });
  await bump(TAG.ORDERS, TAG.BUDGETS, TAG.REQUESTS);
  return getById(id, user);
}




export async function close(idParam, user) {
  if (!raises(user)) throw ApiError.forbidden("You can't close a purchase order");
  const id = toId(idParam);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: { id: true, poNo: true, status: true, lines: { select: { quantity: true, qtyReceived: true, qtyRejected: true, demands: { select: { requestItem: { select: { itemStatus: true } } } } } } },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (FINISHED.includes(po.status)) throw ApiError.conflict(`${po.poNo} is already ${po.status.toLowerCase()}`);
  if (![STATUS.RECEIVED, STATUS.PARTLY].includes(po.status)) throw ApiError.conflict(`${po.poNo} hasn't been received yet`);

  const open = po.lines.flatMap((l) => l.demands).filter((d) => d.requestItem.itemStatus !== "Assigned");
  if (open.length) throw ApiError.conflict(`${open.length} request line${open.length === 1 ? "" : "s"} on ${po.poNo} still need handing over`);

  await prisma.purchaseOrder.update({
    where: { id },
    data: { status: STATUS.CLOSED, closedAt: new Date(), timeline: { create: { event: "Closed — everything received and handed over", eventById: user.id } } },
  });
  await bump(TAG.ORDERS, TAG.BUDGETS);
  return getById(id, user);
}








export async function listForVendor(vendor) {
  const rows = await prisma.purchaseOrder.findMany({
    where: { vendorId: vendor.id, status: { not: STATUS.DRAFT }, AND: [{ status: { not: STATUS.AWAITING } }] },
    orderBy: { id: "desc" },
    select: {
      id: true,
      poNo: true,
      status: true,
      grandTotal: true,
      expectedDate: true,
      proposedDate: true,
      sentToVendorAt: true,
      acceptedAt: true,
      deliverTo: true,
      notes: true,
      lines: { select: { quantity: true, qtyReceived: true, qtyRejected: true, product: { select: { brand: true, productName: true } } } },
      bills: { where: { kind: "purchase" }, select: { status: true, paidOn: true, grandTotal: true } },
    },
  });

  const out = rows.map(({ lines, bills, grandTotal, ...po }) => {
    const bill = bills[0] ?? null;
    return {
      ...po,
      grandTotal: num(grandTotal),
      summary: lines.map((l) => `${l.quantity > 1 ? `${l.quantity} × ` : ""}${label(l.product)}`).join(", "),
      itemCount: lines.reduce((n, l) => n + l.quantity, 0),
      receivedCount: lines.reduce((n, l) => n + l.qtyReceived, 0),
      rejectedCount: lines.reduce((n, l) => n + l.qtyRejected, 0),
      dueCount: lines.reduce((n, l) => n + stillDue(l), 0),
      payment: bill ? { status: bill.status, paidOn: bill.paidOn, amount: num(bill.grandTotal) } : null,
    };
  });

  return {
    vendor: { id: vendor.id, vendorNo: vendor.vendorNo, name: vendor.name, company: vendor.company },
    orders: out,
    counts: {
      toAnswer: out.filter((o) => o.status === STATUS.WITH_VENDOR).length,
      toDispatch: out.filter((o) => o.status === STATUS.ACCEPTED && o.dueCount > 0).length,
      onTheWay: out.filter((o) => o.status === STATUS.DISPATCHED).length,
      delivered: out.filter((o) => [STATUS.RECEIVED, STATUS.PARTLY, STATUS.CLOSED].includes(o.status)).length,
      awaitingPayment: out.filter((o) => o.payment && o.payment.status !== "Paid").length,
    },
  };
}




export const vendorOpenCount = async (vendor) =>
  prisma.purchaseOrder.count({ where: { vendorId: vendor.id, status: { in: [STATUS.WITH_VENDOR, STATUS.ACCEPTED, STATUS.DISPATCHED, STATUS.PARTLY] } } });








export async function handOffOrders(tx, userId, actorId) {
  const rows = await tx.purchaseOrder.findMany({ where: { raisedById: userId, status: { in: OPEN } }, select: { id: true } });
  if (!rows.length) return 0;
  await tx.poTimeline.createMany({
    data: rows.map((r) => ({ poId: r.id, event: "Back with purchasing: whoever raised it is no longer available", eventById: actorId ?? null })),
  });
  return rows.length;
}




export async function closeVendorPortal(tx, userId) {
  const v = await tx.vendor.findUnique({ where: { userId }, select: { id: true, portalEnabled: true } });
  if (!v?.portalEnabled) return null;
  await tx.vendor.update({ where: { id: v.id }, data: { portalEnabled: false } });
  return v.id;
}
