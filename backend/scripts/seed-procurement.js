/* Dev seed for the buying side: a few vendors, one budget, and keep levels on the
   products people actually ask for. With those three in place the whole chain is
   walkable from the buy list without typing anything in first.

   node scripts/seed-procurement.js            add it
   node scripts/seed-procurement.js --remove   take it away again        */

import { env } from "../src/config/env.js";

const host = new URL(env.databaseUrl.replace(/^postgres(ql)?:/, "http:")).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Refusing: DATABASE_URL points at "${host}", not this machine. This seed only runs against the local Docker database.`);
  process.exit(1);
}

const { prisma } = await import("../src/lib/prisma-client.js");
const vendors = await import("../src/modules/vendors/vendor.service.js");
const budgets = await import("../src/modules/budgets/budget.service.js");
const { TAG, bump } = await import("../src/lib/cache.js");

const MARK = "Seeded for dev";
const REMOVE = process.argv.includes("--remove");

/* Three vendors on purpose, because the tax mode is decided by their state and
   their GST number — this way all three answers are on the screen at once. */
const VENDORS = [
  {
    name: "Rohit Sharma",
    company: "Sharma Computers",
    phone: "9876500011",
    email: "sales@sharmacomputers.example",
    city: "Indore",
    state: env.company.state || "Madhya Pradesh", // same state → CGST + SGST
    gstin: "23ABCDE1234F1Z5",
    pan: "ABCDE1234F",
    supplies: "hardware",
    paymentTerms: "30 days",
    leadTimeDays: 5,
    warrantyMonths: 36,
    notes: MARK,
    portal: true, // this is the one that signs in as vendor@dev.local
  },
  {
    name: "Farid Qureshi",
    company: "Westline Systems",
    phone: "9876500022",
    email: "orders@westline.example",
    city: "Pune",
    state: "Maharashtra", // another state → IGST
    gstin: "27FGHIJ5678K1Z2",
    supplies: "both",
    paymentTerms: "15 days",
    leadTimeDays: 9,
    warrantyMonths: 12,
    notes: MARK,
  },
  {
    name: "Sunil Yadav",
    company: "Yadav Traders",
    phone: "9876500033",
    city: "Dewas",
    state: env.company.state || "Madhya Pradesh",
    // no GSTIN on purpose → their orders carry no GST at all, and it can't be forced
    supplies: "hardware",
    paymentTerms: "On delivery",
    leadTimeDays: 2,
    warrantyMonths: 0,
    notes: MARK,
  },
];

/* What we want to keep on the shelf. The buy list fills itself from this. */
const KEEP = [
  ["Latitude 5440", 4, 5],
  ["P2422H", 3, 4],
  ["MX Master 3S", 5, 10],
  ["Galaxy A55 5G", 2, 2],
];

const admin = async () => {
  const u = await prisma.user.findFirst({ where: { role: "admin", status: "Active" }, select: { id: true, role: true, name: true } });
  if (!u) throw new Error('No admin — run "npm run dev:seed" first.');
  return u;
};

async function remove() {
  const mine = await prisma.vendor.findMany({ where: { notes: MARK }, select: { id: true, name: true } });
  const ids = mine.map((v) => v.id);

  if (ids.length) {
    const orders = await prisma.purchaseOrder.findMany({ where: { vendorId: { in: ids } }, select: { id: true } });
    if (orders.length) {
      console.log(`Leaving ${mine.length} vendors alone — ${orders.length} orders hang off them. Cancel or delete those first.`);
    } else {
      await prisma.vendor.deleteMany({ where: { id: { in: ids } } });
      console.log(`Removed ${mine.length} seeded vendors.`);
    }
  }

  const seeded = await prisma.budget.findMany({ where: { notes: MARK }, select: { id: true, _count: { select: { orders: true } } } });
  const free = seeded.filter((b) => b._count.orders === 0).map((b) => b.id);
  if (free.length) await prisma.budget.deleteMany({ where: { id: { in: free } } });
  console.log(`Removed ${free.length} seeded budgets${seeded.length > free.length ? `, left ${seeded.length - free.length} that orders are counted against` : ""}.`);

  const cleared = await prisma.product.updateMany({
    where: { productName: { in: KEEP.map((k) => k[0]) } },
    data: { reorderLevel: 0, reorderQty: 0 },
  });
  console.log(`Cleared the keep level on ${cleared.count} products.`);

  await bump(TAG.VENDORS, TAG.BUDGETS, TAG.ORDERS, TAG.CATALOG, TAG.INVENTORY);
}

async function add() {
  const boss = await admin();

  if (await prisma.vendor.count({ where: { notes: MARK } })) {
    console.log("The buying seed is already there. Run with --remove first to start over.");
    return;
  }

  let portalFor = null;
  for (const { portal, ...body } of VENDORS) {
    const made = await vendors.create(boss, body);
    if (portal) portalFor = made.id;
    console.log(`  ${made.vendorNo}  ${body.company} — ${body.gstin ?? "no GSTIN, so no GST"}`);
  }

  /* The vendor dashboard needs a real account behind it, so the person sets their
     own password. dev:seed already made vendor@dev.local with the Vendor role. */
  if (portalFor) {
    try {
      await vendors.setPortal(portalFor, boss, { enabled: true, email: "vendor@dev.local" });
      console.log("  Sharma Computers can sign in as vendor@dev.local — their orders show under My orders.");
    } catch (err) {
      console.warn(`  Couldn't switch the vendor portal on: ${err.message}`);
    }
  }

  const budget = await budgets.create(boss, {
    name: `IT capex ${new Date().getFullYear()}`,
    allocated: 1_500_000,
    notes: MARK,
  });
  console.log(`  Budget "${budget.name}" — ₹15,00,000 set aside (${budget.fyLabel}).`);

  let kept = 0;
  for (const [productName, level, qty] of KEEP) {
    const p = await prisma.product.findFirst({ where: { productName }, select: { id: true } });
    if (!p) continue;
    await prisma.product.update({ where: { id: p.id }, data: { reorderLevel: level, reorderQty: qty } });
    kept += 1;
  }
  console.log(`  Keep level set on ${kept} products — anything under it turns up on the buy list.`);

  await bump(TAG.VENDORS, TAG.BUDGETS, TAG.ORDERS, TAG.CATALOG, TAG.INVENTORY);
}

try {
  if (REMOVE) await remove();
  else await add();
  process.exit(0);
} catch (err) {
  console.error(err.stack ?? err);
  process.exit(1);
}
