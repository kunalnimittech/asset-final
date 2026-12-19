import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";

const KINDS = ["HARDWARE", "SOFTWARE"];
const MAX_PM_MONTHS = 120;
const MAX_INTERVAL = 60;

const text = (v) => String(v ?? "").trim();

function word(v, label, { max = 120, required = true } = {}) {
  const s = text(v);
  if (!s) {
    if (required) throw ApiError.badRequest(`${label} is needed`);
    return null;
  }
  if (s.length > max) throw ApiError.badRequest(`Keep ${label.toLowerCase()} under ${max} characters`);
  return s;
}

function whole(v, label, { min = 0, max = 9999, fallback = 0 } = {}) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw ApiError.badRequest(`${label} has to be a whole number from ${min} to ${max}`);
  return n;
}

function money(v, label) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 99_999_999) throw ApiError.badRequest(`${label} has to be an amount from 0 up`);
  return Math.round(n * 100) / 100;
}

/** The whole tree, so a form can offer categories and their subcategories together. */
export function categories() {
  return cached(
    "catalog:categories",
    3600,
    () =>
      prisma.category.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, kind: true, subcategories: { orderBy: { name: "asc" }, select: { id: true, name: true } } },
      }),
    { tags: [TAG.CATALOG] },
  );
}

export async function addCategory(body = {}) {
  const name = word(body.name, "A name for the category", { max: 60 });
  const kind = text(body.kind).toUpperCase() || "HARDWARE";
  if (!KINDS.includes(kind)) throw ApiError.badRequest("A category is either hardware or software");

  const clash = await prisma.category.findUnique({ where: { name }, select: { id: true } });
  if (clash) throw ApiError.conflict(`There is already a category called ${name}`);

  const made = await prisma.category.create({ data: { name, kind }, select: { id: true, name: true, kind: true } });
  await bump(TAG.CATALOG);
  return made;
}

export async function addSubcategory(body = {}) {
  const categoryId = whole(body.categoryId, "The category", { min: 1, max: 2_000_000_000, fallback: 0 });
  if (!categoryId) throw ApiError.badRequest("Pick which category it belongs to");
  const name = word(body.name, "A name for the type", { max: 60 });

  const parent = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true, name: true } });
  if (!parent) throw ApiError.badRequest("That category doesn't exist");

  const clash = await prisma.subcategory.findUnique({ where: { categoryId_name: { categoryId, name } }, select: { id: true } });
  if (clash) throw ApiError.conflict(`${parent.name} already has a type called ${name}`);

  const made = await prisma.subcategory.create({ data: { categoryId, name }, select: { id: true, name: true, categoryId: true } });
  await bump(TAG.CATALOG);
  return made;
}

/**
 * A catalogue entry. pmMonths and pmIntervalMonths are what turn a received
 * GRN into a maintenance schedule: leave them at 0 and nothing is scheduled.
 */
export async function create(body = {}) {
  const subcategoryId = whole(body.subcategoryId, "The type", { min: 1, max: 2_000_000_000, fallback: 0 });
  if (!subcategoryId) throw ApiError.badRequest("Pick what type of thing it is");

  const sub = await prisma.subcategory.findUnique({ where: { id: subcategoryId }, select: { id: true, categoryId: true } });
  if (!sub) throw ApiError.badRequest("That type doesn't exist");

  const data = {
    brand: word(body.brand, "A brand", { max: 80 }),
    productName: word(body.productName, "A product name", { max: 120 }),
    model: word(body.model, "The model", { max: 80, required: false }),
    specifications: word(body.specifications, "The specs", { max: 500, required: false }),
    hsnCode: word(body.hsnCode, "The HSN code", { max: 10, required: false }),
    categoryId: sub.categoryId,
    subcategoryId,
    unitPrice: money(body.unitPrice ?? 0, "The price"),
    reorderLevel: whole(body.reorderLevel, "The reorder level"),
    reorderQty: whole(body.reorderQty, "The reorder quantity"),
    pmMonths: whole(body.pmMonths, "How long the service plan runs", { max: MAX_PM_MONTHS }),
    pmIntervalMonths: whole(body.pmIntervalMonths, "How often it is serviced", { max: MAX_INTERVAL }),
  };

  if (body.gstRate !== undefined && body.gstRate !== null && body.gstRate !== "") {
    const g = Number(body.gstRate);
    if (!Number.isFinite(g) || g < 0 || g > 100) throw ApiError.badRequest("The GST rate has to be 0 to 100");
    data.gstRate = g;
  }

  // A plan that runs for two years but is serviced every three never falls due.
  if (data.pmMonths && !data.pmIntervalMonths) throw ApiError.badRequest("Say how often it is serviced, or leave the plan length at 0");
  if (data.pmIntervalMonths && !data.pmMonths) throw ApiError.badRequest("Say how long the plan runs, or leave the gap at 0");
  if (data.pmMonths && data.pmIntervalMonths > data.pmMonths) {
    throw ApiError.badRequest("Nothing would ever fall due — the gap between services is longer than the whole plan");
  }

  const clash = await prisma.product.findFirst({
    where: { brand: data.brand, productName: data.productName, model: data.model, status: "Active" },
    select: { id: true },
  });
  if (clash) throw ApiError.conflict(`${data.brand} ${data.productName}${data.model ? ` (${data.model})` : ""} is already in the catalogue`);

  const made = await prisma.product.create({
    data,
    select: {
      id: true,
      brand: true,
      productName: true,
      model: true,
      unitPrice: true,
      pmMonths: true,
      pmIntervalMonths: true,
      category: { select: { id: true, name: true, kind: true } },
      subcategory: { select: { id: true, name: true } },
    },
  });

  await bump(TAG.CATALOG, TAG.INVENTORY);
  return made;
}

/** Only the fields a catalogue keeper changes after the fact. */
export async function update(idParam, body = {}) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound("Product not found");
  const product = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!product) throw ApiError.notFound("Product not found");

  const data = {};
  if (body.unitPrice !== undefined) data.unitPrice = money(body.unitPrice, "The price");
  if (body.specifications !== undefined) data.specifications = word(body.specifications, "The specs", { max: 500, required: false });
  if (body.pmMonths !== undefined) data.pmMonths = whole(body.pmMonths, "How long the service plan runs", { max: MAX_PM_MONTHS });
  if (body.pmIntervalMonths !== undefined) data.pmIntervalMonths = whole(body.pmIntervalMonths, "How often it is serviced", { max: MAX_INTERVAL });
  if (!Object.keys(data).length) throw ApiError.badRequest("Nothing to change");

  const saved = await prisma.product.update({
    where: { id },
    data,
    select: { id: true, unitPrice: true, specifications: true, pmMonths: true, pmIntervalMonths: true },
  });
  await bump(TAG.CATALOG, TAG.INVENTORY);
  return saved;
}
