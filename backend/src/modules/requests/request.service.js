import { prisma } from "../../lib/prisma-client.js";
import { cached, invalidate, keys } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { SEES_ALL_REQUESTS } from "../../constants/roles.js";

// Status and stage when a request is raised (employee flow doc, script 2.1).
// Manager approval and admin review (iteration 2) move them on from here.
export const NEW_STATUS = "Requested";
export const NEW_STAGE = "Waiting for Approval";

const MAX_LINES = 20;
const MAX_QTY = 50;
const LIST_TTL = 120; // seconds; raising a request clears it

const seesAll = (user) => SEES_ALL_REQUESTS.includes(user.role);

const listSelect = {
  id: true,
  requestNo: true,
  requestedDate: true,
  expectedDate: true,
  status: true,
  stage: true,
  requestedBy: { select: { id: true, name: true, email: true, image: true } },
  reportingTo: { select: { id: true, name: true } },
  items: { select: { quantity: true, price: true } },
};

// One row per request with its line count and total, for lists and the dashboard.
const toRow = ({ items, ...r }) => ({
  ...r,
  itemCount: items.reduce((n, i) => n + i.quantity, 0),
  total: items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0),
});

/**
 * Requests this user may see: everyone's for admin, procurer and asset
 * manager; only their own for everyone else (the employee record filter).
 */
export function list(user) {
  if (seesAll(user)) {
    return cached(keys.allRequests(), LIST_TTL, async () =>
      (await prisma.assetRequest.findMany({ select: listSelect, orderBy: { id: "desc" } })).map(toRow),
    );
  }
  return cached(keys.myRequests(user.id), LIST_TTL, async () =>
    (
      await prisma.assetRequest.findMany({
        where: { requestedById: user.id },
        select: listSelect,
        orderBy: { id: "desc" },
      })
    ).map(toRow),
  );
}

export async function getById(id, user) {
  const requestId = Number(id);
  if (!Number.isInteger(requestId) || requestId < 1) throw ApiError.notFound("Request not found");

  const request = await prisma.assetRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      requestNo: true,
      requestedDate: true,
      expectedDate: true,
      remarks: true,
      status: true,
      stage: true,
      requestedBy: { select: { id: true, name: true, email: true } },
      reportingTo: { select: { id: true, name: true } },
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          quantity: true,
          price: true,
          itemStatus: true,
          product: {
            select: { id: true, brand: true, productName: true, model: true, subcategory: { select: { name: true } } },
          },
        },
      },
      timeline: {
        orderBy: { eventTime: "asc" },
        select: { id: true, event: true, eventTime: true, eventBy: { select: { id: true, name: true } } },
      },
    },
  });
  // Someone else's request is "not found", not "forbidden": don't confirm it exists.
  if (!request || (!seesAll(user) && request.requestedBy.id !== user.id)) {
    throw ApiError.notFound("Request not found");
  }
  return {
    ...request,
    total: request.items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0),
  };
}

function validate({ items, expectedDate, remarks }) {
  const errors = [];
  if (!Array.isArray(items) || items.length === 0) {
    errors.push("add at least one product");
  } else {
    if (items.length > MAX_LINES) errors.push(`at most ${MAX_LINES} products per request`);
    const ids = new Set();
    for (const item of items) {
      if (!Number.isInteger(item?.productId)) errors.push("each line needs a productId");
      else if (ids.has(item.productId)) errors.push("each product can appear only once");
      else ids.add(item.productId);
      if (!Number.isInteger(item?.quantity) || item.quantity < 1 || item.quantity > MAX_QTY) {
        errors.push(`quantity must be a whole number from 1 to ${MAX_QTY}`);
      }
    }
  }
  if (expectedDate !== undefined && expectedDate !== null && expectedDate !== "") {
    const date = new Date(expectedDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (Number.isNaN(date.getTime())) errors.push("expectedDate must be a date");
    else if (date < today) errors.push("expectedDate can't be in the past");
  }
  if (remarks !== undefined && remarks !== null && (typeof remarks !== "string" || remarks.length > 1000)) {
    errors.push("remarks must be text of at most 1000 characters");
  }
  if (errors.length) throw ApiError.badRequest("Validation failed", [...new Set(errors)]);
}

/**
 * Raise a request (script 2.1): save the product lines with today's prices,
 * set reportingTo to the employee's manager, status Requested, stage Waiting
 * for Approval, and write the first timeline entry.
 */
export async function create(user, data = {}) {
  validate(data);

  const productIds = data.items.map((i) => i.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, status: "Active", category: { name: "Electronics" } },
    select: { id: true, unitPrice: true },
  });
  if (products.length !== productIds.length) {
    throw ApiError.badRequest("One or more products are no longer available");
  }
  const priceOf = new Map(products.map((p) => [p.id, p.unitPrice]));

  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { reportingToId: true } });

  const created = await prisma.$transaction(async (tx) => {
    const request = await tx.assetRequest.create({
      data: {
        requestedById: user.id,
        reportingToId: me?.reportingToId ?? null,
        expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
        remarks: data.remarks?.trim() || null,
        status: NEW_STATUS,
        stage: NEW_STAGE,
        items: {
          create: data.items.map((i) => ({ productId: i.productId, quantity: i.quantity, price: priceOf.get(i.productId) })),
        },
        timeline: { create: { event: "Request raised", eventById: user.id } },
      },
      select: { id: true },
    });
    // The number comes from the id, so it's unique and in order: REQ-00001.
    return tx.assetRequest.update({
      where: { id: request.id },
      data: { requestNo: `REQ-${String(request.id).padStart(5, "0")}` },
      select: { id: true, requestNo: true },
    });
  });

  await invalidate(keys.myRequests(user.id), keys.allRequests());
  return created;
}
