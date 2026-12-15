import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { deleteFile, folderPath, imagekitEnabled, slug, uploadFile } from "../../lib/imagekit.js";
import { ApiError } from "../../utils/ApiError.js";
import { ROLES } from "../../constants/roles.js";
import { can } from "../../lib/permissions.js";
import { notify, notifyPermission } from "../../lib/notify.js";
import { VIDEO_TYPES } from "../../middleware/upload.js";















export const STATUS = Object.freeze({ OPEN: "Open", IN_PROGRESS: "In progress", RESOLVED: "Resolved", CLOSED: "Closed" });
const STATUSES = Object.values(STATUS);
export const PRIORITIES = ["Low", "Medium", "High"];
const KINDS = ["HARDWARE", "SOFTWARE"];
const MAX_ATTACHMENTS = 6;
const TTL = 300;
const TAGS = [TAG.COMPLAINTS, TAG.USERS, TAG.REPAIR, TAG.WORK_ORDERS];

const LIVE_WORK = ["Open", "In progress", "On hold"];


const handles = (user) => can(user, "complaints.manage");

const assigns = (user) => handles(user) || can(user, "complaints.assign");

const seesAll = (user) => assigns(user) || can(user, "complaints.view_all");
const person = { select: { id: true, name: true, email: true, image: true } };
const productBrief = { select: { brand: true, productName: true, subcategory: { select: { name: true } } } };

function toId(value, what) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}


const canSee = (c, user) => seesAll(user) || c.raisedBy.id === user.id || (user.role === ROLES.MANAGER && c.raisedBy.reportingToId === user.id);



const listSelect = {
  id: true,
  complaintNo: true,
  kind: true,
  itemLabel: true,
  title: true,
  priority: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  raisedBy: { select: { id: true, name: true, email: true, image: true, reportingTo: { select: { id: true, name: true } } } },
  asset: { select: { id: true, assetNo: true, barcode: true } },
  _count: { select: { attachments: true } },
};

const findRows = (where) =>
  prisma.complaint
    .findMany({ where, select: listSelect, orderBy: { id: "desc" } })
    .then((rows) => rows.map(({ _count, ...r }) => ({ ...r, attachmentCount: _count.attachments })));


export async function list(user) {
  if (seesAll(user)) return cached("complaints:list:all", TTL, () => findRows({}), { tags: TAGS });
  if (user.role === ROLES.MANAGER) {
    return cached(`complaints:list:manager:${user.id}`, TTL, () => findRows({ OR: [{ raisedById: user.id }, { raisedBy: { reportingToId: user.id } }] }), {
      tags: TAGS,
    });
  }
  return cached(`complaints:list:user:${user.id}`, TTL, () => findRows({ raisedById: user.id }), { tags: TAGS });
}


export const myItems = (user) =>
  cached(
    `complaints:items:${user.id}`,
    TTL,
    async () => {
      const [hardware, seats] = await Promise.all([
        prisma.asset.findMany({
          where: { assignedToId: user.id },
          orderBy: { assetNo: "asc" },
          select: { id: true, assetNo: true, serialNumber: true, product: productBrief },
        }),
        prisma.licenseSeat.findMany({
          where: { userId: user.id, revokedOn: null },
          orderBy: { assignedOn: "desc" },
          select: { id: true, license: { select: { product: productBrief } } },
        }),
      ]);
      return {
        hardware: hardware.map((a) => ({ id: a.id, label: `${a.assetNo} · ${a.product.brand} ${a.product.productName}`, sub: a.product.subcategory.name })),
        software: seats.map((s) => ({ id: s.id, label: `${s.license.product.brand} ${s.license.product.productName}`, sub: s.license.product.subcategory.name })),
      };
    },
    { tags: [TAG.INVENTORY] },
  );

const loadDetail = (id) =>
  prisma.complaint.findUnique({
    where: { id },
    select: {
      ...listSelect,
      _count: undefined,
      description: true,
      resolutionNote: true,
      resolvedAt: true,
      raisedBy: { select: { id: true, name: true, email: true, image: true, reportingToId: true, reportingTo: { select: { id: true, name: true } } } },
      asset: { select: { id: true, assetNo: true, barcode: true, serialNumber: true, warrantyTill: true, product: productBrief } },
      
      workOrders: {
        orderBy: { id: "desc" },
        select: {
          id: true,
          workOrderNo: true,
          status: true,
          route: true,
          title: true,
          workNote: true,
          dueOn: true,
          closedAt: true,
          createdAt: true,
          assignee: { select: { id: true, name: true, email: true, image: true } },
          repairContact: { select: { id: true, name: true, kind: true, brand: true, company: true, phone: true, email: true, status: true } },
        },
      },
      licenseSeat: { select: { id: true, license: { select: { product: productBrief } } } },
      attachments: {
        orderBy: { id: "asc" },
        select: { id: true, url: true, thumbnailUrl: true, fileType: true, mimeType: true, size: true, name: true, createdAt: true, uploadedBy: person },
      },
      timeline: { orderBy: { id: "asc" }, select: { id: true, event: true, eventTime: true, eventBy: { select: { id: true, name: true } } } },
    },
  });


export async function getById(idParam, user) {
  const id = toId(idParam, "Complaint");
  const c = await cached(`complaints:detail:${id}`, TTL, () => loadDetail(id), { tags: TAGS });
  
  if (!c || !canSee(c, user)) throw ApiError.notFound("Complaint not found");
  const mine = c.raisedBy.id === user.id;
  
  const till = c.asset?.warrantyTill ?? null;
  const warranty = c.asset ? { till, under: Boolean(till && new Date(till) > new Date()), brand: c.asset.product?.brand ?? null } : null;
  return {
    ...c,
    warranty,
    
    can: {
      manage: handles(user),
      assign: assigns(user) && c.status !== STATUS.CLOSED,
      attach: imagekitEnabled && (mine || handles(user)) && c.status !== STATUS.CLOSED && c.attachments.length < MAX_ATTACHMENTS,
      removeAttachment: handles(user) || (mine && c.status === STATUS.OPEN),
      confirm: mine && c.status === STATUS.RESOLVED,
      reopen: mine && (c.status === STATUS.RESOLVED || c.status === STATUS.CLOSED),
    },
    maxAttachments: MAX_ATTACHMENTS,
  };
}



const text = (v) => (typeof v === "string" ? v.trim() : "");

export async function create(user, data = {}) {
  const errors = [];
  const kind = data.kind;
  const title = text(data.title);
  const description = text(data.description);
  const priority = data.priority ?? "Medium";
  const other = text(data.other);
  if (!KINDS.includes(kind)) errors.push("Choose Hardware or Software");
  if (title.length < 3 || title.length > 120) errors.push("Give it a short title (3 to 120 characters)");
  if (description.length < 10 || description.length > 2000) errors.push("Describe the problem (10 to 2000 characters)");
  if (!PRIORITIES.includes(priority)) errors.push(`Priority must be one of: ${PRIORITIES.join(", ")}`);

  
  let assetId = null;
  let licenseSeatId = null;
  let itemLabel = null;
  if (!errors.length) {
    if (kind === "HARDWARE" && data.assetId) {
      const a = await prisma.asset.findFirst({
        where: { id: Number(data.assetId) || 0, assignedToId: user.id },
        select: { id: true, assetNo: true, product: productBrief },
      });
      if (!a) errors.push("That laptop or device isn't assigned to you");
      else [assetId, itemLabel] = [a.id, `${a.assetNo} · ${a.product.brand} ${a.product.productName}`];
    } else if (kind === "SOFTWARE" && data.licenseSeatId) {
      const s = await prisma.licenseSeat.findFirst({
        where: { id: Number(data.licenseSeatId) || 0, userId: user.id, revokedOn: null },
        select: { id: true, license: { select: { product: productBrief } } },
      });
      if (!s) errors.push("You don't hold a seat of that software");
      else [licenseSeatId, itemLabel] = [s.id, `${s.license.product.brand} ${s.license.product.productName}`];
    } else if (other.length >= 2 && other.length <= 80) {
      itemLabel = `Other: ${other}`;
    } else {
      errors.push("Pick the item, or name it under Other (2 to 80 characters)");
    }
  }
  if (errors.length) throw ApiError.badRequest("Validation failed", errors);

  const created = await prisma.$transaction(async (tx) => {
    const c = await tx.complaint.create({
      data: {
        raisedById: user.id,
        kind,
        assetId,
        licenseSeatId,
        itemLabel,
        title,
        description,
        priority,
        status: STATUS.OPEN,
        timeline: { create: { event: "Complaint raised", eventById: user.id } },
      },
      select: { id: true },
    });
    
    return tx.complaint.update({
      where: { id: c.id },
      data: { complaintNo: `CMP-${String(c.id).padStart(5, "0")}` },
      select: { id: true, complaintNo: true },
    });
  });
  await bump(TAG.COMPLAINTS);
  const where = { kind: "complaint", title: `${created.complaintNo}: ${title}`, body: `${user.name} · ${itemLabel}`, link: `/complaints/${created.id}`, actorId: user.id };
  await notifyPermission("complaints.manage", where);
  
  
  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { reportingToId: true } });
  if (me?.reportingToId) await notify([me.reportingToId], where);
  return created;
}



const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };


export async function addAttachment(idParam, user, file) {
  if (!file) throw ApiError.badRequest("Choose a photo or video to attach");
  const id = toId(idParam, "Complaint");
  const c = await prisma.complaint.findUnique({
    where: { id },
    select: {
      id: true,
      complaintNo: true,
      kind: true,
      status: true,
      raisedBy: { select: { id: true, name: true, reportingToId: true } },
      asset: { select: { assetNo: true, product: productBrief } },
      licenseSeat: { select: { license: { select: { product: productBrief } } } },
      _count: { select: { attachments: true } },
    },
  });
  if (!c || !canSee(c, user)) throw ApiError.notFound("Complaint not found");
  if (c.raisedBy.id !== user.id && !handles(user)) throw ApiError.forbidden("Only the person who raised it (or whoever handles complaints) can add photos");
  if (c.status === STATUS.CLOSED) throw ApiError.conflict("This complaint is closed");
  if (c._count.attachments >= MAX_ATTACHMENTS) throw ApiError.conflict(`Up to ${MAX_ATTACHMENTS} photos and videos per complaint`);

  const item = c.asset
    ? `${c.asset.assetNo} ${c.asset.product.brand} ${c.asset.product.productName}`
    : c.licenseSeat
      ? `${c.licenseSeat.license.product.brand} ${c.licenseSeat.license.product.productName}`
      : "other";
  const folder = folderPath("complaints", slug(c.raisedBy.name, "person"), slug(item, "other"));
  const video = VIDEO_TYPES.includes(file.mimetype);
  const ext = EXT[file.mimetype] ?? "bin";

  const uploaded = await uploadFile({
    buffer: file.buffer,
    mimeType: file.mimetype,
    fileName: `${c.complaintNo}-${c._count.attachments + 1}.${ext}`,
    folder,
    tags: [c.complaintNo, c.kind.toLowerCase()],
  });

  let attachment;
  try {
    [attachment] = await prisma.$transaction([
      prisma.complaintAttachment.create({
        data: {
          complaintId: c.id,
          url: uploaded.url,
          thumbnailUrl: uploaded.thumbnailUrl || null,
          fileId: uploaded.fileId,
          filePath: uploaded.filePath,
          fileType: video ? "video" : "image",
          mimeType: file.mimetype,
          size: file.size,
          name: file.originalname.slice(0, 200),
          uploadedById: user.id,
        },
        select: { id: true, url: true, thumbnailUrl: true, fileType: true, name: true, size: true },
      }),
      prisma.complaintTimeline.create({ data: { complaintId: c.id, event: video ? "Video added" : "Photo added", eventById: user.id } }),
    ]);
  } catch (err) {
    
    await deleteFile(uploaded.fileId).catch(() => {});
    throw err;
  }
  await bump(TAG.COMPLAINTS);
  return attachment;
}

export async function removeAttachment(idParam, attachmentParam, user) {
  const id = toId(idParam, "Complaint");
  const attachmentId = toId(attachmentParam, "Attachment");
  const a = await prisma.complaintAttachment.findFirst({
    where: { id: attachmentId, complaintId: id },
    select: { id: true, fileId: true, fileType: true, complaint: { select: { status: true, raisedBy: { select: { id: true, reportingToId: true } } } } },
  });
  if (!a || !canSee(a.complaint, user)) throw ApiError.notFound("Attachment not found");
  const mine = a.complaint.raisedBy.id === user.id;
  if (!handles(user) && !(mine && a.complaint.status === STATUS.OPEN)) {
    throw ApiError.forbidden("Photos can be removed only while the complaint is open (or by whoever handles complaints)");
  }
  await deleteFile(a.fileId);
  await prisma.$transaction([
    prisma.complaintAttachment.delete({ where: { id: a.id } }),
    prisma.complaintTimeline.create({ data: { complaintId: id, event: a.fileType === "video" ? "Video removed" : "Photo removed", eventById: user.id } }),
  ]);
  await bump(TAG.COMPLAINTS);
}




export async function update(idParam, user, body = {}) {
  const id = toId(idParam, "Complaint");
  const c = await prisma.complaint.findUnique({
    where: { id },
    select: {
      id: true,
      complaintNo: true,
      status: true,
      priority: true,
      resolutionNote: true,
      raisedBy: { select: { id: true, reportingToId: true } },
      
      
      workOrders: { where: { status: { in: LIVE_WORK } }, select: { assigneeId: true, workOrderNo: true } },
    },
  });
  if (!c || !canSee(c, user)) throw ApiError.notFound("Complaint not found");

  const status = body.status ?? c.status;
  const priority = body.priority ?? c.priority;
  const note = body.resolutionNote === undefined ? undefined : text(body.resolutionNote);
  if (!STATUSES.includes(status)) throw ApiError.badRequest(`Status must be one of: ${STATUSES.join(", ")}`);
  if (!PRIORITIES.includes(priority)) throw ApiError.badRequest(`Priority must be one of: ${PRIORITIES.join(", ")}`);

  
  
  
  if (status === STATUS.CLOSED && c.status !== STATUS.CLOSED && c.workOrders.length) {
    const nos = c.workOrders.map((w) => w.workOrderNo).filter(Boolean);
    throw ApiError.conflict(
      `Somebody is still on this one (${nos.join(", ") || "a live work order"}). Cancel the work order, or wait for it to be marked done, before closing the complaint.`,
    );
  }

  const events = [];
  if (handles(user)) {
    if (status === STATUS.RESOLVED && status !== c.status && !(note ?? c.resolutionNote)) {
      throw ApiError.badRequest("Say what was done before marking it resolved");
    }
    if (note !== undefined && note.length > 1000) throw ApiError.badRequest("Keep the note under 1000 characters");
    if (priority !== c.priority) events.push(`Priority ${c.priority} → ${priority}`);
  } else {
    const mine = c.raisedBy.id === user.id;
    const confirm = mine && c.status === STATUS.RESOLVED && status === STATUS.CLOSED;
    const reopen = mine && (c.status === STATUS.RESOLVED || c.status === STATUS.CLOSED) && status === STATUS.OPEN;
    if (!confirm && !reopen) throw ApiError.forbidden("Only whoever handles complaints can change this");
    if (priority !== c.priority || note !== undefined) throw ApiError.forbidden("Only whoever handles complaints can change the priority or the note");
    events.push(confirm ? "Confirmed fixed, closed" : "Reopened: still not fixed");
  }
  if (handles(user) && status !== c.status) events.push(status === STATUS.RESOLVED ? `Resolved: ${note ?? c.resolutionNote}` : `Status ${c.status} → ${status}`);
  else if (handles(user) && note !== undefined && note !== (c.resolutionNote ?? "")) events.push(`Note: ${note}`);
  if (!events.length) return getById(id, user);

  const reopened = status === STATUS.OPEN || status === STATUS.IN_PROGRESS;
  await prisma.$transaction([
    prisma.complaint.update({
      where: { id },
      data: {
        status,
        priority,
        ...(note !== undefined && { resolutionNote: note || null }),
        ...(status === STATUS.RESOLVED && c.status !== STATUS.RESOLVED && { resolvedAt: new Date() }),
        ...(reopened && { resolvedAt: null }),
      },
    }),
    prisma.complaintTimeline.createMany({ data: events.map((event) => ({ complaintId: id, event, eventById: user.id })) }),
  ]);
  await bump(TAG.COMPLAINTS);
  const link = `/complaints/${id}`;
  if (handles(user)) {
    
    await notify([c.raisedBy.id], {
      kind: "complaint",
      title: status === STATUS.RESOLVED ? "Your complaint is fixed" : `Your complaint is now ${status.toLowerCase()}`,
      body: status === STATUS.RESOLVED ? (note ?? c.resolutionNote ?? null) : null,
      link,
      actorId: user.id,
    });
  } else if (reopened) {
    
    const payload = { kind: "complaint", title: "A complaint was reopened", body: `${user.name} says it still isn't fixed.`, link, actorId: user.id };
    await notifyPermission("complaints.manage", payload);
    
    const onIt = c.workOrders.map((w) => w.assigneeId).filter(Boolean);
    if (onIt.length) await notify(onIt, payload);
  }
  return getById(id, user);
}






