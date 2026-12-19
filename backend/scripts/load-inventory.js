/**
 * Loads scripts/data/test-inventory.json into the catalogue so the buy →
 * receive → maintain cycle has something to run on. Everything goes through
 * the same validation the UI uses, and re-running it skips what is already
 * there, so it is safe to run twice.
 *
 *   node scripts/load-inventory.js                      (default file)
 *   node scripts/load-inventory.js path/to/other.json
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../src/lib/prisma-client.js";
import * as catalog from "../src/modules/products/product.service.js";

const here = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] ? resolve(process.argv[2]) : resolve(here, "data/test-inventory.json");
const data = JSON.parse(readFileSync(file, "utf8"));

let made = 0;
let skipped = 0;
const say = (what, name, note = "") => {
  made += 1;
  console.log(`  + ${what.padEnd(11)} ${name}${note}`);
};
const skip = (what, name, why) => {
  skipped += 1;
  console.log(`  · ${what.padEnd(11)} ${name} — ${why}`);
};

console.log(`Loading ${file}\n`);

// Categories and their types. A product needs both, so these come first.
const typeId = new Map();
for (const c of data.categories ?? []) {
  let category = await prisma.category.findUnique({ where: { name: c.name }, select: { id: true } });
  if (category) skip("category", c.name, "already there");
  else {
    category = await catalog.addCategory({ name: c.name, kind: c.kind });
    say("category", c.name, ` (${c.kind.toLowerCase()})`);
  }
  for (const name of c.types ?? []) {
    const existing = await prisma.subcategory.findUnique({
      where: { categoryId_name: { categoryId: category.id, name } },
      select: { id: true },
    });
    if (existing) {
      typeId.set(name, existing.id);
      skipped += 1;
      continue;
    }
    const sub = await catalog.addSubcategory({ categoryId: category.id, name });
    typeId.set(name, sub.id);
    say("type", `${c.name} · ${name}`);
  }
}

for (const p of data.products ?? []) {
  const subcategoryId = typeId.get(p.type);
  if (!subcategoryId) {
    skip("product", `${p.brand} ${p.productName}`, `no type called "${p.type}"`);
    continue;
  }
  try {
    await catalog.create({ ...p, subcategoryId });
    const plan = p.pmMonths > 0 ? `  [${p.pmMonths} mo, every ${p.pmIntervalMonths}]` : "";
    say("product", `${p.brand} ${p.productName}`, plan);
  } catch (err) {
    skip("product", `${p.brand} ${p.productName}`, err.message);
  }
}

for (const v of data.vendors ?? []) {
  const existing = await prisma.vendor.findFirst({ where: { name: v.name }, select: { id: true } });
  if (existing) {
    skip("vendor", v.name, "already there");
    continue;
  }
  const row = await prisma.vendor.create({ data: { ...v, status: "Active" }, select: { id: true } });
  await prisma.vendor.update({ where: { id: row.id }, data: { vendorNo: `V-${String(row.id).padStart(4, "0")}` } });
  say("vendor", v.name);
}

// A PO cannot be approved without a budget to charge it to.
const fy = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1;
for (const b of data.budgets ?? []) {
  const name = `${b.name} ${fy}-${String(fy + 1).slice(2)}`;
  const existing = await prisma.budget.findFirst({ where: { name }, select: { id: true } });
  if (existing) {
    skip("budget", name, "already there");
    continue;
  }
  await prisma.budget.create({
    data: {
      name,
      allocated: b.allocated,
      periodFrom: new Date(`${fy}-04-01`),
      periodTo: new Date(`${fy + 1}-03-31`),
      fyLabel: `${fy}-${String(fy + 1).slice(2)}`,
      notes: b.notes ?? null,
      status: "Active",
    },
  });
  say("budget", `${name}  ₹${b.allocated.toLocaleString("en-IN")}`);
}

console.log(`\n${made} added, ${skipped} already there.`);
console.log("Next: Buying → raise a purchase order, approve it, then receive it. Anything with a service plan lands on /maintenance by itself.");
await prisma.$disconnect();
