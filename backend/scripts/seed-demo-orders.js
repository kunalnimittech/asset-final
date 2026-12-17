/* Four purchase orders, one at each stage of the buying cycle, so the
   screens have something real on them for a walkthrough or a document.

   node scripts/seed-demo-orders.js            put them there
   node scripts/seed-demo-orders.js --remove   take them away again

   Local database only. Needs "npm run dev:seed" and "npm run dev:procurement"
   to have run first, for the people, the products and the vendors.          */

import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { env } from "../src/config/env.js";

const host = new URL(env.databaseUrl.replace(/^postgres(ql)?:/, "http:")).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Refusing: DATABASE_URL points at "${host}", not this machine.`);
  process.exit(1);
}

const { prisma } = await import("../src/lib/prisma-client.js");
const vendors = await import("../src/modules/vendors/vendor.service.js");
const po = await import("../src/modules/procurement/po.service.js");
const requests = await import("../src/modules/requests/request.service.js");
const deliveries = await import("../src/modules/procurement/delivery.service.js");
const grns = await import("../src/modules/procurement/grn.service.js");
const { flushLocalCache } = await import("../src/lib/cache.js");

const REMOVE = process.argv.includes("--remove");
const LEDGER = new URL("./.demo-orders.json", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

const as = async (email) => {
  const u = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, name: true } });
  if (!u) throw new Error(`No ${email} — run "npm run dev:seed" first`);
  return u;
};

async function remove() {
  if (!existsSync(LEDGER)) {
    console.log("Nothing recorded — these demo orders were never put there from here.");
    return;
  }
  const { orders = [], serials = [], vendorsWere = [], keepWere = [], requestIds = [] } = JSON.parse(readFileSync(LEDGER, "utf8"));
  const lines = await prisma.pOLine.findMany({ where: { poId: { in: orders } }, select: { id: true } });
  const grnLines = await prisma.grnLine.findMany({ where: { poLineId: { in: lines.map((l) => l.id) } }, select: { id: true } });
  await prisma.assetHistory.deleteMany({ where: { asset: { grnLineId: { in: grnLines.map((g) => g.id) } } } });
  await prisma.asset.deleteMany({ where: { OR: [{ grnLineId: { in: grnLines.map((g) => g.id) } }, { serialNumber: { in: serials } }] } });
  await prisma.purchaseOrder.deleteMany({ where: { id: { in: orders } } });
  for (const v of vendorsWere) {
    await prisma.vendor.update({ where: { id: v.id }, data: { status: v.status, portalEnabled: v.portalEnabled, userId: v.userId } });
  }
  for (const k of keepWere) {
    await prisma.product.update({ where: { id: k.id }, data: { reorderLevel: k.reorderLevel, reorderQty: k.reorderQty } });
  }
  if (requestIds.length) {
    const items = await prisma.requestItem.findMany({ where: { requestId: { in: requestIds } }, select: { id: true } });
    await prisma.asset.updateMany({ where: { requestItemId: { in: items.map((i) => i.id) } }, data: { requestItemId: null, assignedToId: null, status: "In stock" } });
    await prisma.assetRequest.deleteMany({ where: { id: { in: requestIds } } });
  }
  rmSync(LEDGER, { force: true });
  await flushLocalCache();
  console.log(`Took away ${orders.length} demo order(s).`);
}

if (REMOVE) {
  await remove();
  await prisma.$disconnect();
  process.exit(0);
}

if (existsSync(LEDGER)) {
  console.log("The demo orders are already there. Run with --remove first to start over.");
  await prisma.$disconnect();
  process.exit(0);
}

const [admin, assetMgr] = await Promise.all([as("admin@dev.local"), as("assets@dev.local")]);

const budget = await prisma.budget.findFirst({ where: { status: "Active" }, select: { id: true } });
if (!budget) throw new Error('No budget — run "npm run dev:procurement" first');

const byCompany = async (company) => {
  const v = await prisma.vendor.findFirst({ where: { company }, select: { id: true } });
  if (!v) throw new Error(`No vendor "${company}" — run "npm run dev:procurement" first`);
  return v;
};
const [sharma, westline, yadav] = await Promise.all([
  byCompany("Sharma Computers"),
  byCompany("Westline Systems"),
  byCompany("Yadav Traders"),
]);

/* The vendor portal needs a login behind it, or the vendor's own screen has
   nothing to show. vendor@dev.local stands for Sharma Computers. */
const product = async (brand, name) => {
  const p = await prisma.product.findFirst({ where: { brand, productName: name }, select: { id: true } });
  if (!p) throw new Error(`No product ${brand} ${name}`);
  return p.id;
};
const [latitude, elitebook, thinkpad, monitor, lgMonitor] = await Promise.all([
  product("Dell", "Latitude 5440"),
  product("HP", "EliteBook 840 G10"),
  product("Lenovo", "ThinkPad E14 Gen 5"),
  product("Dell", "P2422H"),
  product("LG", "27UL500"),
]);

const portalUser = await prisma.user.findUnique({ where: { email: "vendor@dev.local" }, select: { id: true } });

const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();
const orders = [];
const serials = [];
/* Written after every step, not just at the end: if a later step fails, what
   was already made is still recorded and --remove can still take it away. */
const keepWere = [];
const requestIds = [];
const note = () => writeFileSync(LEDGER, JSON.stringify({ orders, serials, vendorsWere, keepWere, requestIds }, null, 2));

/* The seeded vendors are switched off, and an order can't be raised against a
   vendor who is off. Switch them on, remembering how they were so --remove can
   put them back exactly as they were found. */
const vendorsWere = await prisma.vendor.findMany({
  where: { id: { in: [sharma.id, westline.id, yadav.id] } },
  select: { id: true, status: true, portalEnabled: true, userId: true },
});
await prisma.vendor.updateMany({ where: { id: { in: [sharma.id, westline.id, yadav.id] } }, data: { status: "Active" } });
note();
console.log("Switched the three seeded vendors on (--remove puts them back).");

/* The vendor portal needs a login behind it, or the vendor's own screen has
   nothing to show. vendor@dev.local stands for Sharma Computers. */
if (portalUser) {
  await vendors.setPortal(sharma.id, admin, { enabled: true, email: "vendor@dev.local" });
  console.log("Portal switched on for Sharma Computers (vendor@dev.local).");
} else {
  console.log('No vendor@dev.local — the portal screens will be empty. Run "npm run dev:seed".');
}

/* ---- 0. give the buy list something to show ---------------------------- */
/* Two ways a product reaches the buy list: it falls under the level somebody
   set for it, or a manager forwards a request line because the shelf was bare.
   Set up one of each, so the screen shows both. */
const keepLevels = [
  { brand: "Apple", productName: "MacBook Air 13", reorderLevel: 6, reorderQty: 4 },
  { brand: "Apple", productName: "iPhone 15", reorderLevel: 4, reorderQty: 3 },
  { brand: "Logitech", productName: "MK270 wireless combo", reorderLevel: 6, reorderQty: 10 },
];
for (const k of keepLevels) {
  const row = await prisma.product.findFirst({ where: { brand: k.brand, productName: k.productName }, select: { id: true, reorderLevel: true, reorderQty: true } });
  if (!row) continue;
  keepWere.push(row);
  await prisma.product.update({ where: { id: row.id }, data: { reorderLevel: k.reorderLevel, reorderQty: k.reorderQty } });
}
note();
console.log(`Set a keep level on ${keepWere.length} product(s).`);

const employee = await as("esha@dev.local");
const manager = await as("manager@dev.local");
const asked = await requests.create(employee, {
  items: [{ productId: elitebook, quantity: 2 }],
  remarks: "Two laptops for the new joiners in my team.",
});
const askedId = asked.id ?? asked.requestId ?? asked;
requestIds.push(askedId);
note();
await requests.route(askedId, manager.id, admin);
const askedDetail = await requests.getById(askedId, manager);
await requests.askForStock(askedDetail.items[0].id, "Nothing left on the shelf — please buy two.", manager);
console.log("One request line forwarded, waiting on stock.");

/* ---- 1. waiting with the admin ---------------------------------------- */
const one = await po.create(assetMgr, {
  vendorId: westline.id,
  expectedDate: inDays(12),
  deliverTo: "Head office, Indore",
  notes: "For the four people joining in January.",
  lines: [
    { productId: elitebook, quantity: 4, rate: 96500, gstRate: 18 },
    { productId: monitor, quantity: 4, rate: 15800, gstRate: 18 },
  ],
});
await po.submit(one.id, assetMgr);
orders.push(one.id);
note();
console.log(`1. ${one.poNo}  waiting for approval  (Westline, inter-state, IGST)`);

/* ---- 2. approved and sitting with the vendor --------------------------- */
const two = await po.create(assetMgr, {
  vendorId: sharma.id,
  expectedDate: inDays(7),
  deliverTo: "Head office, Indore",
  notes: "Replacing the three oldest machines in accounts.",
  lines: [{ productId: thinkpad, quantity: 3, rate: 63500, gstRate: 18 }],
});
await po.submit(two.id, assetMgr);
await po.decide(two.id, admin, { approve: true, budgetId: budget.id });
await po.sendToVendor(two.id, assetMgr);
orders.push(two.id);
note();
console.log(`2. ${two.poNo}  with the vendor, waiting on their answer`);

/* ---- 3. accepted, dispatched, waiting to be counted in ----------------- */
const three = await po.create(assetMgr, {
  vendorId: sharma.id,
  expectedDate: inDays(3),
  deliverTo: "Head office, Indore",
  notes: "Six monitors for the second floor.",
  lines: [{ productId: lgMonitor, quantity: 6, rate: 23200, gstRate: 18 }],
});
await po.submit(three.id, assetMgr);
await po.decide(three.id, admin, { approve: true, budgetId: budget.id });
await po.sendToVendor(three.id, assetMgr);
const portalVendor = portalUser ? await vendors.requirePortalVendor(await as("vendor@dev.local")) : null;
if (portalVendor) {
  const vendorUser = await as("vendor@dev.local");
  await po.vendorRespond(three.id, vendorUser, portalVendor, { accept: true, note: "Taken. Going out on Thursday." });
  const l3 = await prisma.pOLine.findMany({ where: { poId: three.id }, select: { id: true } });
  await deliveries.create(three.id, vendorUser, { vendor: portalVendor }, {
    transporter: "Gati",
    vehicleNo: "MP09KL4471",
    lrNo: "552310",
    boxes: 6,
    invoiceNo: "SC/26-27/0881",
    invoiceDate: new Date().toISOString(),
    lines: [{ poLineId: l3[0].id, quantity: 6 }],
  });
}
orders.push(three.id);
note();
console.log(`3. ${three.poNo}  dispatched, waiting to be counted in`);

/* ---- 4. arrived, counted in, finished ---------------------------------- */
const four = await po.create(assetMgr, {
  vendorId: yadav.id,
  expectedDate: inDays(1),
  deliverTo: "Head office, Indore",
  notes: "Small top-up order, no GST on this vendor.",
  lines: [{ productId: latitude, quantity: 2, rate: 70500, gstRate: 0 }],
});
await po.submit(four.id, assetMgr);
await po.decide(four.id, admin, { approve: true, budgetId: budget.id });
await po.sendToVendor(four.id, assetMgr);
const l4 = await prisma.pOLine.findMany({ where: { poId: four.id }, select: { id: true } });
/* Yadav Traders is not on the portal, so the asset manager fills it in for them. */
await deliveries.create(four.id, assetMgr, {}, {
  transporter: "Picked up by our driver",
  vehicleNo: "MP09CD2210",
  lrNo: "—",
  boxes: 2,
  invoiceNo: "YT/1184",
  invoiceDate: new Date().toISOString(),
  lines: [{ poLineId: l4[0].id, quantity: 2 }],
});
const sn = ["5CG4410QW2", "5CG4410QX7"];
serials.push(...sn);
await grns.receive(four.id, assetMgr, {
  remarks: "Both opened and checked at the gate.",
  lines: [{ poLineId: l4[0].id, qtyAccepted: 2, serialNumbers: sn }],
});
orders.push(four.id);
note();
console.log(`4. ${four.poNo}  received and in stock`);

note();
await flushLocalCache();
console.log(`\nDone. Four orders, one at each stage. "node scripts/seed-demo-orders.js --remove" takes them away.`);
await prisma.$disconnect();
