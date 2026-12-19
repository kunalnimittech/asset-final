/**
 * Empties every business table so a real run can start from nothing.
 *
 * Kept: the login accounts (user, account, session, role, user_permission) and
 * the migration history. Everything a day's work creates — assets, products,
 * vendors, purchase orders, bills, work orders, maintenance plans, budgets —
 * goes, and the id counters restart at 1.
 *
 *   node scripts/wipe-demo-data.js --yes
 */
import { prisma } from "../src/lib/prisma-client.js";

// Children first is not needed — CASCADE handles it — but the list is the
// contract: anything not named here survives.
const TABLES = [
  "maintenance_visit",
  "maintenance_plan",
  "bill_timeline",
  "bill_attachment",
  "bill_line",
  "bill",
  "work_order_timeline",
  "work_order",
  "complaint_timeline",
  "complaint_attachment",
  "complaint",
  "asset_history",
  "asset",
  "license_seat",
  "license",
  "po_timeline",
  "grn_line",
  "grn",
  "delivery_line",
  "delivery_attachment",
  "delivery",
  "po_demand",
  "po_line",
  "purchase_order",
  "request_timeline",
  "request_item",
  "asset_request",
  "budget",
  "vendor",
  "technician",
  "notification",
  "team_invite",
  "product",
  "subcategory",
  "category",
];

if (!process.argv.includes("--yes")) {
  console.error("This deletes every asset, order, bill and schedule. Re-run with --yes if that is what you want.");
  process.exit(1);
}

const before = {};
for (const t of TABLES) {
  const [{ n }] = await prisma.$queryRawUnsafe(`select count(*)::int as n from "${t}"`);
  if (n > 0) before[t] = n;
}

await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);

const rows = Object.entries(before).sort((a, b) => b[1] - a[1]);
console.log(rows.length ? rows.map(([t, n]) => `  ${t}: ${n}`).join("\n") : "  (already empty)");
console.log(`Wiped ${rows.reduce((s, [, n]) => s + n, 0)} rows from ${TABLES.length} tables. Login accounts kept.`);

await prisma.$disconnect();
