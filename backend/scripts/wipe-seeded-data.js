/**
 * Clears the seeded demo data and keeps the asset register and the people.
 *
 * Kept: users and their logins, the product catalogue (category / subcategory /
 * product — the asset table restricts deletes on it, so assets cannot exist
 * without it), every asset and its history.
 *
 * Gone: requests, purchase orders, deliveries, GRNs, budgets, vendors,
 * complaints, work orders, repair contacts, bills, maintenance plans and
 * visits, licences and seats, notifications and invites.
 *
 * Assets that came from a seeded vendor, GRN line or request item keep their
 * row; those three columns are ON DELETE SET NULL, so they simply go blank.
 *
 *   node scripts/wipe-seeded-data.js --yes
 */
import { prisma } from "../src/lib/prisma-client.js";
import { bump, TAG, cacheEnabled } from "../src/lib/cache.js";

const KEEP = ["user", "account", "session", "role", "user_permission", "verification", "category", "subcategory", "product", "asset", "asset_history", "_prisma_migrations"];

// Children first. The loop below retries anything a foreign key still holds,
// so the order is a hint, not a requirement.
const TABLES = [
  "maintenance_visit", "maintenance_plan",
  "bill_timeline", "bill_attachment", "bill_line", "bill",
  "work_order_timeline", "work_order", "technician",
  "complaint_timeline", "complaint_attachment", "complaint",
  "license_seat", "license",
  "grn_line", "grn",
  "delivery_line", "delivery_attachment", "delivery",
  "po_timeline", "po_demand", "po_line", "purchase_order",
  "request_timeline", "request_item", "asset_request",
  "budget", "vendor",
  "notification", "team_invite", "permission_log",
];

const overlap = TABLES.filter((t) => KEEP.includes(t));
if (overlap.length) throw new Error(`Listed to delete and to keep: ${overlap.join(", ")}`);

if (!process.argv.includes("--yes")) {
  console.error("This deletes every request, order, bill, complaint and schedule. Assets and users stay. Re-run with --yes.");
  process.exit(1);
}

const count = async (t) => (await prisma.$queryRawUnsafe(`select count(*)::int as n from "${t}"`))[0].n;

const before = {};
for (const t of [...TABLES, ...KEEP]) before[t] = await count(t);

// Repeat passes so a foreign key we did not anticipate only delays a table.
let left = [...TABLES];
const failures = [];
for (let pass = 1; left.length && pass <= 6; pass += 1) {
  const still = [];
  for (const t of left) {
    try {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
    } catch (e) {
      still.push(t);
      if (pass === 6) failures.push(`${t}: ${e.message.split("\n").find((l) => l.includes("constraint")) ?? e.message.slice(0, 120)}`);
    }
  }
  if (still.length === left.length) {
    for (const t of still) failures.push(`${t}: blocked by a foreign key after pass ${pass}`);
    break;
  }
  left = still;
}

if (failures.length) {
  console.error("Could not empty:\n  " + failures.join("\n  "));
  await prisma.$disconnect();
  process.exit(1);
}

// Start the user's own records at 1. The kept tables keep their counters.
for (const t of TABLES) {
  await prisma.$executeRawUnsafe(
    `select setval(pg_get_serial_sequence('"${t}"', 'id'), 1, false) where pg_get_serial_sequence('"${t}"', 'id') is not null`,
  );
}

const after = {};
for (const t of [...TABLES, ...KEEP]) after[t] = await count(t);

const cleared = TABLES.filter((t) => before[t] > 0);
console.log("Cleared:");
console.log(cleared.length ? cleared.map((t) => `  ${t}: ${before[t]} -> ${after[t]}`).join("\n") : "  (already empty)");
console.log("\nKept:");
console.log(KEEP.filter((t) => before[t] > 0).map((t) => `  ${t}: ${after[t]}`).join("\n"));

// A raw DELETE skips the app's own invalidation, so a running server would
// keep serving the deleted rows from Redis. Rotate every tag; sessions, which
// live under a different prefix, are left alone.
await bump(...Object.values(TAG));
console.log(`\nCache: ${cacheEnabled ? `${Object.values(TAG).length} tags bumped` : "not enabled, nothing to clear"}`);

const blanked = await prisma.$queryRawUnsafe(
  `select count(*)::int as n from "asset" where "vendorId" is not null or "grnLineId" is not null or "requestItemId" is not null`,
);
console.log(`\nAssets still pointing at a deleted vendor, GRN line or request item: ${blanked[0].n}`);
console.log(`Total rows removed: ${cleared.reduce((s, t) => s + before[t] - after[t], 0)}`);

await prisma.$disconnect();
// The Redis client keeps the event loop open; the work above is done.
process.exit(0);
