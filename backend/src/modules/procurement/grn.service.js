import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { clean, financialYear, num, text } from "../../lib/gst.js";
import { HW_STATUS, recordHistory, uniqueBarcode } from "../assets/stock.js";
import { STATUS as PO, stillDue, toId } from "./po.service.js";
import { STATUS as DELIVERY } from "./delivery.service.js";
import * as pm from "../maintenance/maintenance.service.js";












const RECEIVABLE = [PO.WITH_VENDOR, PO.ACCEPTED, PO.DISPATCHED, PO.PARTLY];
const DAY = 86_400_000;

const receives = (user) => can(user, "grn.receive");





function readLines(input, poLines) {
  const byId = new Map(poLines.map((l) => [l.id, l]));
  const rows = [];

  for (const raw of Array.isArray(input) ? input : []) {
    const line = byId.get(Number(raw.poLineId));
    if (!line) throw ApiError.badRequest("One of those lines isn't on this order");

    const accepted = Number(raw.qtyAccepted ?? 0);
    const rejected = Number(raw.qtyRejected ?? 0);
    if (!Number.isInteger(accepted) || accepted < 0) throw ApiError.badRequest("Accepted has to be a whole number");
    if (!Number.isInteger(rejected) || rejected < 0) throw ApiError.badRequest("Rejected has to be a whole number");
    if (accepted + rejected === 0) continue;

    const due = stillDue(line);
    const what = `${line.product.brand} ${line.product.productName}`;
    if (accepted + rejected > due) throw ApiError.badRequest(`Only ${due} of ${what} ${due === 1 ? "is" : "are"} still due — you've put ${accepted + rejected}`);

    const rejectReason = clean(raw.rejectReason);
    if (rejected > 0 && !rejectReason) throw ApiError.badRequest(`Say what's wrong with the ${rejected} rejected ${what}`);
    if (rejectReason && rejectReason.length > 300) throw ApiError.badRequest("Keep the reject reason under 300 characters");

    const software = line.product.category.kind === "SOFTWARE";

    
    let serials = [];
    if (!software && accepted > 0) {
      const given = Array.isArray(raw.serialNumbers) ? raw.serialNumbers : [];
      if (given.length && given.length !== accepted) throw ApiError.badRequest(`Enter ${accepted} serial number${accepted === 1 ? "" : "s"} for ${what}, or leave them all blank`);
      serials = (given.length ? given : Array.from({ length: accepted }, () => "")).map((s) => text(s) || null);
    }

    
    const licenseKey = software ? clean(raw.licenseKey) : null;
    if (licenseKey && licenseKey.length > 200) throw ApiError.badRequest("Keep the licence key under 200 characters");

    rows.push({ line, software, accepted, rejected, rejectReason, serials, licenseKey });
  }

  if (!rows.length) throw ApiError.badRequest("Put a count against at least one line");
  if (new Set(rows.map((r) => r.line.id)).size !== rows.length) throw ApiError.badRequest("Each line can only be counted once");
  return rows;
}




async function assertSerialsFree(rows) {
  const serials = rows.flatMap((r) => r.serials).filter(Boolean);
  if (!serials.length) return;
  if (new Set(serials).size !== serials.length) throw ApiError.badRequest("The same serial number is entered twice");

  const taken = await prisma.asset.findMany({ where: { serialNumber: { in: serials } }, select: { assetNo: true, serialNumber: true } });
  if (taken.length) {
    const first = taken[0];
    throw ApiError.conflict(`Serial number ${first.serialNumber} is already in the register on ${first.assetNo}`);
  }
}






export async function receive(poIdParam, user, body = {}) {
  if (!receives(user)) throw ApiError.forbidden("You can't receive goods");
  const poId = toId(poIdParam);

  const po = await prisma.purchaseOrder.findUnique({
    where: { id: poId },
    select: {
      id: true,
      poNo: true,
      status: true,
      vendorId: true,
      vendor: { select: { id: true, name: true, warrantyMonths: true, userId: true, portalEnabled: true } },
      raisedById: true,
      lines: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          quantity: true,
          rate: true,
          qtyReceived: true,
          qtyRejected: true,
          product: { select: { id: true, brand: true, productName: true, unitPrice: true, category: { select: { kind: true } } } },
          demands: {
            select: {
              quantity: true,
              requestItem: {
                select: { id: true, itemStatus: true, request: { select: { id: true, requestNo: true, requestedById: true, reportingToId: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (!RECEIVABLE.includes(po.status)) throw ApiError.conflict(`${po.poNo} is ${po.status.toLowerCase()} — nothing can be received against it`);

  
  let deliveryId = null;
  if (body.deliveryId !== undefined && body.deliveryId !== null && body.deliveryId !== "") {
    deliveryId = toId(body.deliveryId, "Delivery");
    const d = await prisma.delivery.findUnique({ where: { id: deliveryId }, select: { id: true, poId: true, status: true } });
    if (!d || d.poId !== poId) throw ApiError.badRequest("That delivery isn't against this order");
    if (d.status !== DELIVERY.DISPATCHED) throw ApiError.conflict("That delivery has already been received");
  }

  const rows = readLines(body.lines, po.lines);
  await assertSerialsFree(rows);

  const receivedOn = body.receivedOn ? new Date(body.receivedOn) : new Date();
  if (Number.isNaN(receivedOn.getTime())) throw ApiError.badRequest("That receipt date doesn't look right");
  if (receivedOn > new Date()) throw ApiError.badRequest("That receipt date is in the future");

  const remarks = clean(body.remarks);
  if (remarks && remarks.length > 1000) throw ApiError.badRequest("Keep the remarks under 1000 characters");

  const warrantyTill = new Date(receivedOn.getTime() + (po.vendor.warrantyMonths || 12) * 30 * DAY);

  const result = await prisma.$transaction(async (tx) => {
    const grn = await tx.grn.create({
      data: { poId, deliveryId, receivedById: user.id, receivedOn, remarks, status: "Posted" },
      select: { id: true },
    });
    const fy = financialYear(receivedOn);
    const grnNo = `GRN-${fy.short}-${String(grn.id).padStart(4, "0")}`;
    await tx.grn.update({ where: { id: grn.id }, data: { grnNo } });

    let created = 0;
    let seats = 0;
    const assetNos = [];
    
    const born = [];

    for (const row of rows) {
      const grnLine = await tx.grnLine.create({
        data: {
          grnId: grn.id,
          poLineId: row.line.id,
          qtyAccepted: row.accepted,
          qtyRejected: row.rejected,
          rejectReason: row.rejectReason,
          licenseKey: row.licenseKey,
        },
        select: { id: true },
      });

      if (row.accepted > 0) {
        if (row.software) {
          
          const licence = await tx.license.create({
            data: {
              productId: row.line.product.id,
              type: "SUBSCRIPTION",
              totalSeats: row.accepted,
              licenseKey: row.licenseKey,
              vendor: po.vendor.name,
              purchasedOn: receivedOn,
              expiresOn: new Date(receivedOn.getTime() + 365 * DAY),
              costPerSeat: row.line.rate,
              status: "Active",
              notes: `${po.poNo} · ${grnNo}`,
            },
            select: { id: true },
          });
          seats += row.accepted;
          void licence;
        } else {
          
          for (const serialNumber of row.serials) {
            const asset = await tx.asset.create({
              data: {
                productId: row.line.product.id,
                serialNumber,
                barcode: await uniqueBarcode(tx),
                status: HW_STATUS.IN_STOCK,
                purchaseCost: row.line.rate,
                purchasedOn: receivedOn,
                warrantyTill,
                vendorId: po.vendor.id,
                grnLineId: grnLine.id,
              },
              select: { id: true },
            });
            const assetNo = `AST-${String(asset.id).padStart(5, "0")}`;
            await tx.asset.update({ where: { id: asset.id }, data: { assetNo } });
            await recordHistory(tx, [asset.id], `Received into stock on ${grnNo} from ${po.vendor.name} (${po.poNo})`, { byId: user.id });
            assetNos.push(assetNo);
            born.push({ id: asset.id, productId: row.line.product.id, receivedOn });
            created += 1;
          }
        }
      }

      
      await tx.pOLine.update({
        where: { id: row.line.id },
        data: { qtyReceived: { increment: row.accepted }, qtyRejected: { increment: row.rejected } },
      });
    }

    
    if (deliveryId) {
      const fully = rows.every((r) => stillDue(r.line) === r.accepted + r.rejected);
      await tx.delivery.update({ where: { id: deliveryId }, data: { status: fully ? DELIVERY.RECEIVED : DELIVERY.PART_RECEIVED } });
    }

    
    const after = await tx.pOLine.findMany({ where: { poId }, select: { quantity: true, qtyReceived: true, qtyRejected: true } });
    const due = after.reduce((n, l) => n + stillDue(l), 0);
    const status = due === 0 ? PO.RECEIVED : PO.PARTLY;

    const counted = rows.reduce((n, r) => n + r.accepted + r.rejected, 0);
    const spoiled = rows.reduce((n, r) => n + r.rejected, 0);
    await tx.purchaseOrder.update({
      where: { id: poId },
      data: {
        status,
        timeline: {
          create: {
            event: `${grnNo}: counted ${counted}, accepted ${counted - spoiled}${spoiled ? `, rejected ${spoiled}` : ""}${due ? ` — ${due} still due` : " — everything is in"}`,
            eventById: user.id,
          },
        },
      },
    });

    return { grnId: grn.id, grnNo, created, seats, assetNos, due, status, spoiled, born };
  });

  await bump(TAG.ORDERS, TAG.INVENTORY, TAG.REQUESTS, TAG.BUDGETS);

  
  
  let scheduled = { plans: 0, visits: 0 };
  if (result.born.length) {
    try {
      scheduled = await pm.fromGrn({
        grnId: result.grnId,
        grnNo: result.grnNo,
        poId,
        poNo: po.poNo,
        vendorId: po.vendor.id,
        vendorName: po.vendor.name,
        assets: result.born,
        userId: user.id,
      });
    } catch (err) {
      
      console.warn(`[grn] couldn't set up maintenance for ${result.grnNo}: ${err.message}`);
    }
  }
  if (scheduled.plans) {
    await notifyPermission("maintenance.manage", {
      kind: "work_order",
      title: `${scheduled.plans} asset${scheduled.plans === 1 ? "" : "s"} put on a service schedule`,
      body: `${result.grnNo}: ${scheduled.visits} service${scheduled.visits === 1 ? "" : "s"} are now on the maintenance calendar.`,
      link: "/maintenance",
      actorId: user.id,
    });
  }

  
  
  const waiting = new Map();
  for (const line of po.lines) {
    for (const d of line.demands) {
      if (d.requestItem.itemStatus === "Assigned") continue;
      waiting.set(d.requestItem.request.id, { ...d.requestItem.request, what: `${line.product.brand} ${line.product.productName}` });
    }
  }

  for (const r of waiting.values()) {
    await prisma.requestTimeline.create({
      data: { requestId: r.id, event: `${r.what} arrived on ${result.grnNo} (${po.poNo}) — ready to hand over`, eventById: user.id },
    });
    await notify([r.requestedById, r.reportingToId].filter(Boolean), {
      kind: "request",
      title: `${r.requestNo}: the stock is in`,
      body: `${r.what} arrived against ${po.poNo}.`,
      link: `/requests/${r.id}`,
      actorId: user.id,
    });
  }

  if (waiting.size) {
    await notifyPermission("requests.restock", {
      kind: "request",
      title: `${waiting.size} request${waiting.size === 1 ? "" : "s"} can be handed over`,
      body: `${result.grnNo} is in — assign from stock on each request.`,
      link: `/procurements/${poId}`,
      actorId: user.id,
    });
    await bump(TAG.REQUESTS);
  }

  
  if (result.spoiled && po.vendor.portalEnabled && po.vendor.userId) {
    await notify([po.vendor.userId], {
      kind: "request",
      title: `${result.spoiled} rejected on ${po.poNo}`,
      body: rows.find((r) => r.rejected > 0)?.rejectReason ?? "Some of it couldn't be accepted.",
      link: `/my-orders/${poId}`,
      actorId: user.id,
    });
  }

  
  if (po.raisedById && po.raisedById !== user.id) {
    await notify([po.raisedById], {
      kind: "request",
      title: result.due === 0 ? `${po.poNo} is fully received` : `${po.poNo} is partly received`,
      body: `${result.grnNo}: ${result.created + result.seats} into stock${result.due ? `, ${result.due} still due` : ""}`,
      link: `/procurements/${poId}`,
      actorId: user.id,
    });
  }

  return { ...result, born: undefined, scheduled };
}




export async function getById(grnIdParam, user) {
  if (!receives(user) && !can(user, "po.view")) throw ApiError.forbidden("You can't see goods receipts");
  const id = toId(grnIdParam, "Goods receipt");
  const grn = await prisma.grn.findUnique({
    where: { id },
    select: {
      id: true,
      grnNo: true,
      receivedOn: true,
      remarks: true,
      status: true,
      receivedBy: { select: { id: true, name: true, image: true } },
      po: { select: { id: true, poNo: true, vendor: { select: { id: true, name: true } } } },
      delivery: { select: { id: true, challanNo: true, invoiceNo: true, vehicleNo: true, transporter: true } },
      lines: {
        select: {
          id: true,
          qtyAccepted: true,
          qtyRejected: true,
          rejectReason: true,
          licenseKey: true,
          poLine: { select: { id: true, rate: true, product: { select: { brand: true, productName: true } } } },
          assets: { select: { id: true, assetNo: true, serialNumber: true, barcode: true, status: true } },
        },
      },
    },
  });
  if (!grn) throw ApiError.notFound("Goods receipt not found");

  return {
    ...grn,
    lines: grn.lines.map((l) => ({
      ...l,
      label: `${l.poLine.product.brand} ${l.poLine.product.productName}`,
      rate: num(l.poLine.rate),
    })),
  };
}
