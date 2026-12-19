/*
 * Puts the assets we already have onto maintenance schedules, so the calendar
 * has something real in it. Safe to run twice: it skips assets that already
 * have a live plan.
 *
 *   node scripts/seed-maintenance.js
 */
import { prisma } from "../src/lib/prisma-client.js";
import { addMonths, dueDates, startOfDay } from "../src/modules/maintenance/maintenance.service.js";

const PER_KIND = [
  { match: /laptop|notebook|latitude|thinkpad|macbook|vostro/i, kind: "amc", months: 24, every: 3 },
  { match: /printer|scanner/i, kind: "amc", months: 12, every: 3 },
  { match: /ups|battery|inverter/i, kind: "vendor", months: 24, every: 6 },
  { match: /ac |air|conditioner/i, kind: "inhouse", months: 36, every: 6 },
  { match: /monitor|display|screen/i, kind: "warranty", months: 12, every: 6 },
];

const rule = (label) => PER_KIND.find((r) => r.match.test(label)) ?? { kind: "warranty", months: 12, every: 4 };

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "admin" }, select: { id: true } });

  const assets = await prisma.asset.findMany({
    where: { pmPlans: { none: { status: "Active" } } },
    select: {
      id: true,
      assetNo: true,
      purchasedOn: true,
      createdAt: true,
      vendorId: true,
      product: { select: { id: true, brand: true, productName: true } },
    },
    orderBy: { id: "asc" },
  });

  if (!assets.length) {
    console.log("Every asset already has a live schedule — nothing to do.");
    return;
  }

  let plans = 0;
  let visits = 0;

  for (const a of assets) {
    const label = `${a.product.brand} ${a.product.productName}`;
    const r = rule(label);
    const startsOn = startOfDay(a.purchasedOn ?? a.createdAt);
    const endsOn = addMonths(startsOn, r.months);
    const dates = dueDates(startsOn, endsOn, r.every);
    if (!dates.length) continue;

    const plan = await prisma.maintenancePlan.create({
      data: {
        assetId: a.id,
        kind: r.kind,
        startsOn,
        endsOn,
        intervalMonths: r.every,
        vendorId: r.kind === "inhouse" ? null : a.vendorId,
        source: "manual",
        status: "Active",
        notes: `Seeded schedule for ${label}.`,
        createdById: admin?.id ?? null,
      },
      select: { id: true },
    });
    await prisma.maintenancePlan.update({ where: { id: plan.id }, data: { planNo: `PM-${String(plan.id).padStart(5, "0")}` } });

    const today = startOfDay(new Date());
    await prisma.maintenanceVisit.createMany({
      data: dates.map((dueOn) => ({
        planId: plan.id,
        assetId: a.id,
        dueOn,
        // Anything whose date has already gone by is marked done, apart from the
        // most recent one or two — those stay Due so the calendar shows overdue work.
        status: dueOn < new Date(today.getTime() - 45 * 86_400_000) ? "Done" : "Due",
        doneOn: dueOn < new Date(today.getTime() - 45 * 86_400_000) ? dueOn : null,
      })),
      skipDuplicates: true,
    });

    plans += 1;
    visits += dates.length;
  }

  // Give products a default so the next GRN sets schedules up on its own.
  const products = await prisma.product.findMany({ select: { id: true, brand: true, productName: true } });
  let defaults = 0;
  for (const p of products) {
    const r = rule(`${p.brand} ${p.productName}`);
    await prisma.product.update({ where: { id: p.id }, data: { pmMonths: r.months, pmIntervalMonths: r.every } });
    defaults += 1;
  }

  console.log(`${plans} schedules, ${visits} services, and PM defaults on ${defaults} products.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
