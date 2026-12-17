import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { clean, text } from "../../lib/gst.js";
import { deleteFile, folderPath, slug, uploadFile } from "../../lib/imagekit.js";
import { DOCUMENT_TYPES } from "../../middleware/upload.js";
import { STATUS as PO, stillDue, toId } from "./po.service.js";










export const STATUS = Object.freeze({ DISPATCHED: "Dispatched", RECEIVED: "Received", PART_RECEIVED: "Partly received", CANCELLED: "Cancelled" });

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



const DISPATCHABLE = [PO.WITH_VENDOR, PO.ACCEPTED, PO.DISPATCHED, PO.PARTLY];

function readWhen(value, field, { past = false } = {}) {
  if (!value) return null;
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) throw ApiError.badRequest(`That ${field} doesn't look right`);
  if (past && when > new Date()) throw ApiError.badRequest(`That ${field} is in the future`);
  return when;
}

const shortText = (value, field, max = 120) => {
  const v = clean(value);
  if (v && v.length > max) throw ApiError.badRequest(`Keep the ${field} under ${max} characters`);
  return v;
};






export async function create(poIdParam, user, { vendor = null } = {}, body = {}) {
  const poId = toId(poIdParam);

  
  const onBehalf = !vendor;
  if (onBehalf && !can(user, "delivery.record")) throw ApiError.forbidden("You can't record a dispatch");
  if (vendor && !can(user, "delivery.create")) throw ApiError.forbidden("You can't fill a dispatch");

  const po = await prisma.purchaseOrder.findUnique({
    where: { id: poId },
    select: {
      id: true,
      poNo: true,
      status: true,
      vendorId: true,
      vendor: { select: { id: true, name: true, userId: true, portalEnabled: true } },
      lines: { select: { id: true, quantity: true, qtyReceived: true, qtyRejected: true, product: { select: { brand: true, productName: true } } } },
    },
  });
  if (!po) throw ApiError.notFound("Purchase order not found");
  if (vendor && po.vendorId !== vendor.id) throw ApiError.notFound("Purchase order not found");
  if (!DISPATCHABLE.includes(po.status)) throw ApiError.conflict(`${po.poNo} is ${po.status.toLowerCase()} — nothing can be dispatched against it`);

  
  const byId = new Map(po.lines.map((l) => [l.id, l]));
  const input = Array.isArray(body.lines) ? body.lines : [];
  if (!input.length) throw ApiError.badRequest("Say what you're sending, line by line");

  const lines = [];
  for (const raw of input) {
    const line = byId.get(Number(raw.poLineId));
    if (!line) throw ApiError.badRequest("One of those lines isn't on this order");
    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 0) throw ApiError.badRequest("A dispatch quantity has to be a whole number");
    if (quantity === 0) continue;
    const due = stillDue(line);
    if (quantity > due) {
      throw ApiError.badRequest(`Only ${due} of ${line.product.brand} ${line.product.productName} ${due === 1 ? "is" : "are"} still due on ${po.poNo}`);
    }
    lines.push({ poLineId: line.id, quantity });
  }
  if (!lines.length) throw ApiError.badRequest("Put a quantity against at least one line");
  if (new Set(lines.map((l) => l.poLineId)).size !== lines.length) throw ApiError.badRequest("Each line can only appear once");

  const data = {
    poId,
    challanNo: shortText(body.challanNo, "challan number", 40),
    invoiceNo: shortText(body.invoiceNo, "invoice number", 40),
    invoiceDate: readWhen(body.invoiceDate, "invoice date", { past: true }),
    transporter: shortText(body.transporter, "transporter"),
    vehicleNo: shortText(body.vehicleNo, "vehicle number", 20),
    lrNo: shortText(body.lrNo, "LR number", 40),
    boxes: body.boxes === undefined || body.boxes === "" ? null : Number(body.boxes),
    dispatchedOn: readWhen(body.dispatchedOn, "dispatch date", { past: true }) ?? new Date(),
    expectedOn: readWhen(body.expectedOn, "expected date"),
    contactPerson: shortText(body.contactPerson, "contact name"),
    contactPhone: shortText(body.contactPhone, "contact number", 20),
    notes: shortText(body.notes, "note", 1000),
    status: STATUS.DISPATCHED,
    filledById: user.id,
    onBehalf,
    lines: { create: lines },
  };

  if (data.boxes !== null && (!Number.isInteger(data.boxes) || data.boxes < 1 || data.boxes > 9999)) {
    throw ApiError.badRequest("The number of boxes has to be a whole number");
  }

  const created = await prisma.$transaction(async (tx) => {
    const delivery = await tx.delivery.create({ data, select: { id: true, vehicleNo: true, transporter: true } });
    const how = [data.transporter, data.vehicleNo && `vehicle ${data.vehicleNo}`, data.lrNo && `LR ${data.lrNo}`].filter(Boolean).join(", ");
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    await tx.poTimeline.create({
      data: {
        poId,
        event: onBehalf
          ? `Dispatch of ${count} recorded for ${po.vendor.name}${how ? ` — ${how}` : ""}`
          : `${po.vendor.name} dispatched ${count}${how ? ` — ${how}` : ""}`,
        eventById: user.id,
      },
    });
    
    if (po.status !== PO.PARTLY) await tx.purchaseOrder.update({ where: { id: poId }, data: { status: PO.DISPATCHED } });
    return delivery;
  });

  await bump(TAG.ORDERS);

  
  await notifyPermission("grn.receive", {
    kind: "request",
    title: `${po.poNo} is on the way`,
    body: [po.vendor.name, data.vehicleNo && `vehicle ${data.vehicleNo}`, data.expectedOn && `due ${data.expectedOn.toISOString().slice(0, 10)}`].filter(Boolean).join(" · "),
    link: `/procurements/${poId}`,
    actorId: user.id,
  });

  
  if (onBehalf && po.vendor.portalEnabled && po.vendor.userId) {
    await notify([po.vendor.userId], {
      kind: "request",
      title: `We recorded your dispatch for ${po.poNo}`,
      body: "Check it and tell us if anything is wrong.",
      link: `/my-orders/${poId}`,
      actorId: user.id,
    });
  }

  return created;
}




export async function update(deliveryIdParam, user, { vendor = null } = {}, body = {}) {
  const id = toId(deliveryIdParam, "Delivery");
  const d = await prisma.delivery.findUnique({
    where: { id },
    select: { id: true, poId: true, status: true, po: { select: { poNo: true, vendorId: true } } },
  });
  if (!d) throw ApiError.notFound("Delivery not found");
  if (vendor && d.po.vendorId !== vendor.id) throw ApiError.notFound("Delivery not found");
  if (!vendor && !can(user, "delivery.record")) throw ApiError.forbidden("You can't change a dispatch");
  if (d.status !== STATUS.DISPATCHED) throw ApiError.conflict("This delivery has already been received, so its details stay as the record");

  const data = {};
  if (body.challanNo !== undefined) data.challanNo = shortText(body.challanNo, "challan number", 40);
  if (body.invoiceNo !== undefined) data.invoiceNo = shortText(body.invoiceNo, "invoice number", 40);
  if (body.invoiceDate !== undefined) data.invoiceDate = readWhen(body.invoiceDate, "invoice date", { past: true });
  if (body.transporter !== undefined) data.transporter = shortText(body.transporter, "transporter");
  if (body.vehicleNo !== undefined) data.vehicleNo = shortText(body.vehicleNo, "vehicle number", 20);
  if (body.lrNo !== undefined) data.lrNo = shortText(body.lrNo, "LR number", 40);
  if (body.expectedOn !== undefined) data.expectedOn = readWhen(body.expectedOn, "expected date");
  if (body.contactPerson !== undefined) data.contactPerson = shortText(body.contactPerson, "contact name");
  if (body.contactPhone !== undefined) data.contactPhone = shortText(body.contactPhone, "contact number", 20);
  if (body.notes !== undefined) data.notes = shortText(body.notes, "note", 1000);

  if (!Object.keys(data).length) return { id };

  await prisma.$transaction([
    prisma.delivery.update({ where: { id }, data }),
    prisma.poTimeline.create({ data: { poId: d.poId, event: "Dispatch details updated", eventById: user.id } }),
  ]);
  await bump(TAG.ORDERS);
  return { id };
}




export async function attach(deliveryIdParam, user, file, { vendor = null } = {}) {
  if (!file) throw ApiError.badRequest("Attach the invoice or challan as a PDF, or a photo of it");
  const id = toId(deliveryIdParam, "Delivery");

  const d = await prisma.delivery.findUnique({
    where: { id },
    select: {
      id: true,
      poId: true,
      status: true,
      po: { select: { poNo: true, vendorId: true, vendor: { select: { name: true } } } },
      _count: { select: { attachments: true } },
    },
  });
  if (!d) throw ApiError.notFound("Delivery not found");
  if (vendor && d.po.vendorId !== vendor.id) throw ApiError.notFound("Delivery not found");
  if (!vendor && !can(user, "delivery.record") && !can(user, "grn.receive")) throw ApiError.forbidden("You can't attach anything here");
  if (d._count.attachments >= MAX_ATTACHMENTS) throw ApiError.conflict(`Up to ${MAX_ATTACHMENTS} files per delivery`);

  const folder = folderPath("deliveries", slug(d.po.poNo ?? `po-${d.poId}`, "po"));
  const ext = EXT[file.mimetype] ?? "bin";

  const uploaded = await uploadFile({
    buffer: file.buffer,
    mimeType: file.mimetype,
    fileName: `${d.po.poNo ?? `PO-${d.poId}`}-dispatch-${d._count.attachments + 1}.${ext}`,
    folder,
    tags: [d.po.poNo ?? `po-${d.poId}`, slug(d.po.vendor.name, "vendor")],
  });

  let attachment;
  try {
    [attachment] = await prisma.$transaction([
      prisma.deliveryAttachment.create({
        data: {
          deliveryId: d.id,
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
      prisma.poTimeline.create({ data: { poId: d.poId, event: `Dispatch paper added: ${file.originalname.slice(0, 80)}`, eventById: user.id } }),
    ]);
  } catch (err) {
    
    await deleteFile(uploaded.fileId).catch(() => {});
    throw err;
  }

  await bump(TAG.ORDERS);
  return attachment;
}


export async function detach(deliveryIdParam, fileIdParam, user, { vendor = null } = {}) {
  const id = toId(deliveryIdParam, "Delivery");
  const attachmentId = toId(fileIdParam, "File");

  const a = await prisma.deliveryAttachment.findUnique({
    where: { id: attachmentId },
    select: { id: true, deliveryId: true, fileId: true, name: true, delivery: { select: { poId: true, status: true, po: { select: { vendorId: true } } } } },
  });
  if (!a || a.deliveryId !== id) throw ApiError.notFound("File not found");
  if (vendor && a.delivery.po.vendorId !== vendor.id) throw ApiError.notFound("File not found");
  if (!vendor && !can(user, "delivery.record")) throw ApiError.forbidden("You can't remove this");
  if (a.delivery.status !== STATUS.DISPATCHED) throw ApiError.conflict("This delivery has been received — its papers stay as the record");

  await deleteFile(a.fileId);
  await prisma.$transaction([
    prisma.deliveryAttachment.delete({ where: { id: attachmentId } }),
    prisma.poTimeline.create({ data: { poId: a.delivery.poId, event: `Dispatch paper removed: ${a.name.slice(0, 80)}`, eventById: user.id } }),
  ]);
  await bump(TAG.ORDERS);
}
