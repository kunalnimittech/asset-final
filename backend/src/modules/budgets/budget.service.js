import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { ApiError } from "../../utils/ApiError.js";
import { can } from "../../lib/permissions.js";
import { clean, financialYear, num, text, toPaise, toRupees } from "../../lib/gst.js";








export const STATUS = Object.freeze({ ACTIVE: "Active", CLOSED: "Closed" });




export const COMMITTING = Object.freeze(["Approved", "Copy with admin", "With vendor", "Accepted", "Dispatched", "Partly received", "Received"]);
export const SPENT = Object.freeze(["Closed"]);

const TTL = 120;
const TAGS = [TAG.BUDGETS, TAG.ORDERS];

const manages = (user) => can(user, "budget.manage");
const views = (user) => manages(user) || can(user, "budget.view");

function toId(value, what = "Budget") {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound(`${what} not found`);
  return id;
}

const selectFields = {
  id: true,
  name: true,
  fyLabel: true,
  periodFrom: true,
  periodTo: true,
  allocated: true,
  status: true,
  notes: true,
  category: { select: { id: true, name: true, kind: true } },
  createdAt: true,
};





async function withSpend(rows) {
  if (!rows.length) return [];
  const ids = rows.map((b) => b.id);
  const orders = await prisma.purchaseOrder.findMany({
    where: { budgetId: { in: ids }, status: { in: [...COMMITTING, ...SPENT] } },
    select: { budgetId: true, status: true, grandTotal: true },
  });

  const tally = {};
  for (const o of orders) {
    const t = (tally[o.budgetId] ??= { committedP: 0, spentP: 0, orders: 0 });
    t.orders += 1;
    if (SPENT.includes(o.status)) t.spentP += toPaise(o.grandTotal);
    else t.committedP += toPaise(o.grandTotal);
  }

  return rows.map((b) => {
    const t = tally[b.id] ?? { committedP: 0, spentP: 0, orders: 0 };
    const allocatedP = toPaise(b.allocated);
    const usedP = t.committedP + t.spentP;
    return {
      ...b,
      allocated: num(b.allocated),
      committed: toRupees(t.committedP),
      spent: toRupees(t.spentP),
      used: toRupees(usedP),
      left: toRupees(allocatedP - usedP),
      orders: t.orders,
      
      overspent: usedP > allocatedP,
    };
  });
}


export async function list(user, { activeOnly = false } = {}) {
  if (!views(user)) throw ApiError.forbidden("You can't see budgets");
  const rows = await cached(
    "budgets:list",
    TTL,
    async () => withSpend(await prisma.budget.findMany({ select: selectFields, orderBy: [{ status: "asc" }, { periodFrom: "desc" }, { name: "asc" }] })),
    { tags: TAGS },
  );
  if (!activeOnly) return rows;
  const today = new Date();
  return rows.filter((b) => b.status === STATUS.ACTIVE && new Date(b.periodFrom) <= today && new Date(b.periodTo) >= today);
}


export async function getById(idParam, user) {
  if (!views(user)) throw ApiError.forbidden("You can't see budgets");
  const id = toId(idParam);
  const rows = await cached(`budgets:detail:${id}`, TTL, async () => withSpend(await prisma.budget.findMany({ where: { id }, select: selectFields })), {
    tags: TAGS,
  });
  const b = rows[0];
  if (!b) throw ApiError.notFound("Budget not found");

  const orders = await prisma.purchaseOrder.findMany({
    where: { budgetId: id },
    orderBy: { id: "desc" },
    select: {
      id: true,
      poNo: true,
      status: true,
      grandTotal: true,
      approvedAt: true,
      overBudgetReason: true,
      vendor: { select: { id: true, name: true } },
    },
  });

  return {
    ...b,
    purchaseOrders: orders.map((o) => ({ ...o, grandTotal: num(o.grandTotal) })),
    can: { edit: manages(user) },
  };
}




function readBody(body, { creating }) {
  const data = {};

  if (creating || body.name !== undefined) {
    const name = text(body.name);
    if (name.length < 3 || name.length > 120) throw ApiError.badRequest("A budget needs a name (3 to 120 characters)");
    data.name = name;
  }

  if (creating || body.periodFrom !== undefined || body.periodTo !== undefined) {
    const fy = financialYear();
    const from = body.periodFrom ? new Date(body.periodFrom) : new Date(`${fy.label.slice(0, 4)}-04-01`);
    const to = body.periodTo ? new Date(body.periodTo) : new Date(`${Number(fy.label.slice(0, 4)) + 1}-03-31`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw ApiError.badRequest("Those dates don't look right");
    if (to <= from) throw ApiError.badRequest("The end date has to be after the start date");
    data.periodFrom = from;
    data.periodTo = to;
    data.fyLabel = text(body.fyLabel) || financialYear(from).label;
    if (data.fyLabel.length > 9) throw ApiError.badRequest("Keep the year label short, like 2026-27");
  }

  if (creating || body.allocated !== undefined) {
    const allocated = Number(body.allocated);
    if (!Number.isFinite(allocated) || allocated <= 0 || allocated > 999_999_999) throw ApiError.badRequest("That amount doesn't look right");
    data.allocated = allocated;
  }

  if (body.categoryId !== undefined) {
    data.categoryId = body.categoryId === null || body.categoryId === "" ? null : toId(body.categoryId, "Category");
  }

  if (body.notes !== undefined) {
    const notes = clean(body.notes);
    if (notes && notes.length > 1000) throw ApiError.badRequest("Keep the notes under 1000 characters");
    data.notes = notes;
  }

  if (body.status !== undefined) {
    const status = text(body.status);
    if (![STATUS.ACTIVE, STATUS.CLOSED].includes(status)) throw ApiError.badRequest("Status must be Active or Closed");
    data.status = status;
  }

  return data;
}


export async function create(user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't create a budget");
  const data = readBody(body, { creating: true });
  if (data.categoryId) {
    const category = await prisma.category.findUnique({ where: { id: data.categoryId }, select: { id: true } });
    if (!category) throw ApiError.badRequest("That category doesn't exist");
  }
  const created = await prisma.budget.create({ data: { ...data, createdById: user.id }, select: { id: true, name: true, fyLabel: true } });
  await bump(TAG.BUDGETS);
  return created;
}


export async function update(idParam, user, body = {}) {
  if (!manages(user)) throw ApiError.forbidden("You can't change a budget");
  const id = toId(idParam);
  const b = await prisma.budget.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!b) throw ApiError.notFound("Budget not found");

  const data = readBody(body, { creating: false });
  if (data.categoryId) {
    const category = await prisma.category.findUnique({ where: { id: data.categoryId }, select: { id: true } });
    if (!category) throw ApiError.badRequest("That category doesn't exist");
  }

  
  
  if (data.allocated !== undefined) {
    const [current] = await withSpend(await prisma.budget.findMany({ where: { id }, select: selectFields }));
    if (toPaise(data.allocated) < toPaise(current.used)) {
      throw ApiError.badRequest(
        `₹${current.used} is already committed or spent against ${b.name}, so it can't be set below that. Close it instead, and open a fresh one.`,
      );
    }
  }

  await prisma.budget.update({ where: { id }, data });
  await bump(TAG.BUDGETS);
  return getById(id, user);
}






export async function pick(idParam, amount) {
  const id = toId(idParam);
  const rows = await withSpend(await prisma.budget.findMany({ where: { id }, select: selectFields }));
  const b = rows[0];
  if (!b) throw ApiError.badRequest("That budget doesn't exist");
  if (b.status !== STATUS.ACTIVE) throw ApiError.badRequest(`${b.name} is closed`);

  const leftP = toPaise(b.left);
  const wantP = toPaise(amount);
  return { budget: b, over: wantP > leftP, short: toRupees(Math.max(0, wantP - leftP)) };
}
