// Demo data to try the hardware + software flow:
//   npm run db:seed-demo              add demo licences, laptops in stock, a few assignments
//   npm run db:seed-demo -- --remove  take all of it out again
//
// Everything it creates is tagged, so --remove touches nothing else:
//   licences: notes = "Demo data"      hardware: serial numbers start with "DEMO-"
// The software and electronics catalogs themselves come from the migrations.
import { prisma } from "../src/lib/prisma-client.js";
import { TAG as CACHE_TAG, bump } from "../src/lib/cache.js";
import { newBarcode, recordHistory } from "../src/modules/assets/stock.js";

const TAG = "Demo data";
const DAY = 86_400_000;
const inDays = (n) => new Date(Date.now() + n * DAY);

// [product name, type, seats, expires in N days (null = perpetual), vendor]
const LICENSES = [
  ["365 Business Standard", "SUBSCRIPTION", 25, 300, "Microsoft (via Ingram)"],
  ["Workplace Standard", "SUBSCRIPTION", 40, 200, "Zoho"],
  ["Acrobat Pro", "SUBSCRIPTION", 5, 20, "Adobe"], // expires soon: shows the warning
  ["Creative Cloud All Apps", "SUBSCRIPTION", 2, 150, "Adobe"], // tiny: fills up fast
  ["Professional", "SUBSCRIPTION", 3, 90, "Figma"],
  ["Workplace Pro", "SUBSCRIPTION", 10, 45, "Zoom"],
  ["IntelliJ IDEA Ultimate", "SUBSCRIPTION", 3, 330, "JetBrains"],
  ["Copilot Business", "SUBSCRIPTION", 5, 60, "GitHub"],
  ["Total Security", "SUBSCRIPTION", 50, 365, "Quick Heal"],
  ["Windows 11 Pro", "PERPETUAL", 20, null, "Microsoft (OEM)"],
];

// [product name, how many, serial prefix, warranty years]
const HARDWARE = [
  ["Latitude 5440", 4, "DL5440", 3],
  ["EliteBook 840 G10", 2, "HP840", 3],
  ["ThinkPad E14 Gen 5", 2, "TPE14", 3],
  ["MacBook Air 13", 1, "MBA13", 1],
  ["P2422H", 3, "DP24", 3],
  ["27UL500", 1, "LG27", 2],
  ["Galaxy A55 5G", 2, "SGA55", 1],
  ["iPhone 15", 1, "IP15", 1],
  ["MX Master 3S", 3, "MXM3S", 1],
  ["Evolve2 30", 2, "JEV30", 2],
];

export async function removeDemo() {
  const licenses = await prisma.license.deleteMany({ where: { notes: TAG } }); // seats cascade
  const assets = await prisma.asset.deleteMany({ where: { serialNumber: { startsWith: "DEMO-" } } });
  console.log(`Removed ${licenses.count} demo licences and ${assets.count} demo hardware items.`);
}

export async function addDemo() {
  if (await prisma.license.count({ where: { notes: TAG } })) {
    console.log("Demo data is already there. Run with --remove first to start over.");
    return;
  }
  const product = async (name) => {
    const p = await prisma.product.findFirst({ where: { productName: name }, select: { id: true, unitPrice: true } });
    if (!p) throw new Error(`Product "${name}" not found — run "npm run db:deploy" first.`);
    return p;
  };

  // Licences
  const made = {};
  for (const [name, type, seats, days, vendor] of LICENSES) {
    const p = await product(name);
    const code = name.replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase();
    made[name] = await prisma.license.create({
      data: {
        productId: p.id,
        type,
        totalSeats: seats,
        vendor,
        licenseKey: `DEMO-${code}-${String(seats).padStart(3, "0")}-XXXX`,
        purchasedOn: inDays(days === null ? -200 : days - 365),
        expiresOn: days === null ? null : inDays(days),
        costPerSeat: p.unitPrice,
        notes: TAG,
      },
      select: { id: true },
    });
  }

  // Who's who (assignments below, and "by" on history entries)
  const people = await prisma.user.findMany({ where: { status: "Active" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, role: true } });
  const employees = people.filter((u) => u.role === "employee").slice(0, 3);
  const admin = people.find((u) => u.role === "admin");

  // Hardware in stock
  const laptops = [];
  for (const [name, count, prefix, years] of HARDWARE) {
    const p = await product(name);
    for (let i = 1; i <= count; i++) {
      const asset = await prisma.asset.create({
        data: {
          productId: p.id,
          serialNumber: `DEMO-${prefix}-${String(i).padStart(3, "0")}`,
          barcode: newBarcode(),
          purchaseCost: p.unitPrice,
          purchasedOn: inDays(-60),
          warrantyTill: inDays(years * 365 - 60),
        },
        select: { id: true },
      });
      await prisma.asset.update({ where: { id: asset.id }, data: { assetNo: `AST-${String(asset.id).padStart(5, "0")}` } });
      await recordHistory(prisma, [asset.id], "Added to stock", { byId: admin?.id });
      if (name === "Latitude 5440") laptops.push(asset.id);
    }
  }

  // A few assignments so "my assets" isn't empty: up to 3 active employees get
  // Microsoft 365 + Zoho, the first one also a laptop; the 2-seat Creative
  // Cloud licence is filled so "no seats left" can be tried.
  for (const e of employees) {
    for (const lic of ["365 Business Standard", "Workplace Standard"]) {
      await prisma.licenseSeat.create({ data: { licenseId: made[lic].id, userId: e.id, assignedById: admin?.id } });
    }
  }
  if (employees[0] && laptops[0]) {
    await prisma.asset.update({ where: { id: laptops[0] }, data: { assignedToId: employees[0].id, assignedOn: new Date(), status: "Assigned" } });
    await recordHistory(prisma, [laptops[0]], `Assigned to ${employees[0].name}`, { byId: admin?.id });
  }
  for (const u of people.slice(0, 2)) {
    await prisma.licenseSeat.create({ data: { licenseId: made["Creative Cloud All Apps"].id, userId: u.id, assignedById: admin?.id } });
  }

  const hwCount = HARDWARE.reduce((n, h) => n + h[1], 0);
  console.log(`Added ${LICENSES.length} licences and ${hwCount} hardware items.`);
  console.log(employees.length ? `Assigned Microsoft 365 + Zoho to: ${employees.map((e) => e.name).join(", ")}; a laptop to ${employees[0].name}.` : "No active employees yet, so nothing was assigned. Assign from the Assets page.");
}

// Run as a script (npm run db:seed-demo); scripts/seed-dev.js imports addDemo instead.
if (/[\\/]seed-demo\.js$/.test(process.argv[1] ?? "")) {
  try {
    if (process.argv.includes("--remove")) await removeDemo();
    else await addDemo();
    await bump(CACHE_TAG.INVENTORY, CACHE_TAG.REQUESTS);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
    process.exit();
  }
}
