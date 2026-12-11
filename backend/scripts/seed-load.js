// LOCAL DEVELOPMENT ONLY: bulk data, to see how the app feels with a real
// amount in it — pagination, the menu counts, the bell, list speed.
//
//   npm run dev:load                 ~44 people, 150 requests, 80 complaints
//   npm run dev:load-assets          laptops only: no made-up people at all
//   npm run dev:load -- --scale=3    three times as much
//   npm run dev:load -- --remove     take all of it back out
//
// Everything it writes is tagged, so --remove touches nothing you made by
// hand: people have @load.local emails, laptops have LOAD- serial numbers,
// technicians are noted "Load test data", and every request, complaint and
// notification belongs to those people.
//
// Refuses to run unless DATABASE_URL points at this machine, so it can never
// reach production.
import { randomUUID } from "node:crypto";
import { env } from "../src/config/env.js";

const host = new URL(env.databaseUrl.replace(/^postgres(ql)?:/, "http:")).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Refusing: DATABASE_URL points at "${host}", not this machine. dev:load only runs against the local Docker database.`);
  process.exit(1);
}

const { prisma } = await import("../src/lib/prisma-client.js");
const { auth } = await import("../src/lib/auth.js");
const { TAG, bump } = await import("../src/lib/cache.js");
const { newBarcode } = await import("../src/modules/assets/stock.js");

const DOMAIN = "@load.local";
const SERIAL = "LOAD-";
const TECH_NOTE = "Load test data";
export const PASSWORD = "password123";

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? Number(hit.split("=")[1]) || fallback : fallback;
};
const SCALE = arg("scale", 1);
const REMOVE = process.argv.includes("--remove");
// Just stock to play with: no made-up people, requests or complaints. The
// laptops that go out are handed to whoever already has an account.
const ASSETS_ONLY = process.argv.includes("--assets");

const DAY = 86_400_000;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const some = (list, n) => [...list].sort(() => Math.random() - 0.5).slice(0, n);
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const chance = (p) => Math.random() < p;

const FIRST = "Aarav Isha Rohan Neha Kabir Diya Arjun Meera Vikram Tara Nikhil Sana Yash Pooja Aman Kavya Dev Riya Harsh Anita Manish Sneha Rahul Nisha Varun Ira Gaurav Leela Sahil Preeti".split(" ");
const LAST = "Sharma Verma Iyer Nair Patel Reddy Khan Bose Gupta Rao Joshi Mehta Das Pillai Chopra Sinha".split(" ");
const PROBLEMS = [
  ["Screen flickers", "The screen flickers every few minutes, worse on battery."],
  ["Battery drains fast", "Goes from full to empty in about an hour of normal work."],
  ["Keyboard keys stuck", "The E and R keys need a hard press to register."],
  ["Very slow to start", "Takes close to five minutes to reach the desktop."],
  ["Fan always loud", "The fan runs at full speed even when nothing is open."],
  ["Wi-Fi keeps dropping", "Disconnects every twenty minutes and needs a restart."],
  ["Charger not working", "The light does not come on and it stops charging."],
  ["Licence won't activate", "It asks to sign in again every morning and then fails."],
  ["App crashes on open", "Closes straight away, nothing on screen."],
  ["Cannot print", "The printer is not listed any more since last week."],
];
const TECHNICIANS = [
  ["Dell Service Centre", "company", "Dell", "Dell India Service", "+91 98100 11001"],
  ["HP Care", "company", "HP", "HP World Service", "+91 98100 11002"],
  ["Lenovo Support", "company", "Lenovo", "Lenovo Exclusive Store", "+91 98100 11003"],
  ["Apple Authorised Service", "company", "Apple", "Imagine Service", "+91 98100 11004"],
  ["CompuCare Systems", "official", null, "CompuCare Pvt Ltd", "+91 98100 22001"],
  ["TechNova Service", "official", null, "TechNova Solutions", "+91 98100 22002"],
  ["Raju Computer Repairs", "unofficial", null, "Raju Computers", "+91 98100 33001"],
  ["Nehru Place Fix-It", "unofficial", null, null, "+91 98100 33002"],
];

// ---------------------------------------------------------------- remove

async function remove() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const assets = await prisma.asset.findMany({ where: { serialNumber: { startsWith: SERIAL } }, select: { id: true } });
  const assetIds = assets.map((a) => a.id);

  if (ids.length) {
    const complaints = await prisma.complaint.findMany({ where: { raisedById: { in: ids } }, select: { id: true } });
    const cIds = complaints.map((c) => c.id);
    const requests = await prisma.assetRequest.findMany({ where: { requestedById: { in: ids } }, select: { id: true } });
    const rIds = requests.map((r) => r.id);
    await prisma.notification.deleteMany({ where: { OR: [{ userId: { in: ids } }, { actorId: { in: ids } }] } });
    await prisma.complaintTimeline.deleteMany({ where: { complaintId: { in: cIds } } });
    await prisma.complaintAttachment.deleteMany({ where: { complaintId: { in: cIds } } });
    await prisma.complaint.deleteMany({ where: { id: { in: cIds } } });
    await prisma.requestTimeline.deleteMany({ where: { requestId: { in: rIds } } });
    // Anything handed out on these requests goes back on the shelf.
    await prisma.asset.updateMany({
      where: { requestItem: { requestId: { in: rIds } } },
      data: { status: "In stock", assignedToId: null, assignedOn: null, requestItemId: null, heldBeforeId: null },
    });
    await prisma.licenseSeat.deleteMany({ where: { OR: [{ userId: { in: ids } }, { requestItem: { requestId: { in: rIds } } }] } });
    await prisma.requestItem.deleteMany({ where: { requestId: { in: rIds } } });
    await prisma.assetRequest.deleteMany({ where: { id: { in: rIds } } });
    await prisma.asset.updateMany({ where: { assignedToId: { in: ids } }, data: { status: "In stock", assignedToId: null, assignedOn: null } });
    await prisma.asset.updateMany({ where: { heldBeforeId: { in: ids } }, data: { heldBeforeId: null } });
  }
  // The laptops this script added go with it (their history cascades).
  await prisma.asset.deleteMany({ where: { id: { in: assetIds } } });
  if (ids.length) {
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.account.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.technician.deleteMany({ where: { notes: TECH_NOTE } });
  await bump(TAG.USERS, TAG.REQUESTS, TAG.INVENTORY, TAG.COMPLAINTS, TAG.REPAIR, TAG.WORK_ORDERS, TAG.NOTIFICATIONS, TAG.PERMISSIONS);
  console.log(`Removed: ${ids.length} people, ${assetIds.length} laptops, and everything of theirs.`);
}

// ---------------------------------------------------------------- add

async function add() {
  const t0 = Date.now();
  const hardware = await prisma.product.findMany({ where: { status: "Active", category: { kind: "HARDWARE" } }, select: { id: true, unitPrice: true, brand: true } });
  const software = await prisma.product.findMany({ where: { status: "Active", category: { kind: "SOFTWARE" } }, select: { id: true, unitPrice: true } });
  if (!hardware.length) {
    console.error("No hardware products in the catalog. Run `npm run dev:seed` first.");
    process.exit(1);
  }
  const admin = await prisma.user.findFirst({ where: { role: "admin" }, select: { id: true } });

  // --- technicians
  if (!ASSETS_ONLY)
    await prisma.technician.createMany({
    data: TECHNICIANS.map(([name, kind, brand, company, phone]) => ({ name, kind, brand, company, phone, notes: TECH_NOTE, createdById: admin?.id ?? null })),
      skipDuplicates: true,
    });
  const technicians = await prisma.technician.findMany({ where: { notes: TECH_NOTE }, select: { id: true, kind: true } });

  // --- people (one password hash, reused: hashing 40 times is slow and pointless here)
  const managerCount = ASSETS_ONLY ? 0 : 4 * SCALE;
  const employeeCount = ASSETS_ONLY ? 0 : 40 * SCALE;
  const ctx = await auth.$context;
  const hash = employeeCount ? await ctx.password.hash(PASSWORD) : "";
  const taken = new Set((await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { email: true } })).map((u) => u.email));
  let n = 0;
  const makePerson = (role) => {
    let email;
    do {
      n += 1;
      email = `load${n}${DOMAIN}`;
    } while (taken.has(email));
    taken.add(email);
    return { id: randomUUID(), name: `${pick(FIRST)} ${pick(LAST)}`, email, role, createdAt: daysAgo(Math.floor(Math.random() * 300) + 30) };
  };
  const managers = Array.from({ length: managerCount }, () => makePerson("manager"));
  const employees = Array.from({ length: employeeCount }, () => makePerson("employee"));
  const people = [...managers, ...employees];
  if (people.length) {
    await prisma.user.createMany({ data: managers });
    await prisma.user.createMany({ data: employees.map((e) => ({ ...e, reportingToId: pick(managers).id })) });
    await prisma.account.createMany({ data: people.map((u) => ({ id: randomUUID(), userId: u.id, accountId: u.id, providerId: "credential", password: hash })) });
  }
  // Who the laptops go to: the people just made, or the real accounts already there.
  const holders = people.length ? employees : await prisma.user.findMany({ where: { status: "Active" }, select: { id: true } });

  // --- laptops, most of them with someone
  const assetCount = 120 * SCALE;
  const made = [];
  for (let i = 0; i < assetCount; i++) {
    const product = pick(hardware);
    const holder = holders.length && chance(0.6) ? pick(holders) : null;
    made.push({
      productId: product.id,
      serialNumber: `${SERIAL}${String(i + 1).padStart(5, "0")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      barcode: newBarcode(),
      status: holder ? "Assigned" : "In stock",
      assignedToId: holder?.id ?? null,
      assignedOn: holder ? daysAgo(Math.floor(Math.random() * 200)) : null,
      purchaseCost: product.unitPrice,
      purchasedOn: daysAgo(Math.floor(Math.random() * 500) + 60),
      // A third are out of warranty, so the repair flow has both cases to show.
      warrantyTill: chance(0.33) ? daysAgo(Math.floor(Math.random() * 200)) : new Date(Date.now() + Math.floor(Math.random() * 500) * DAY),
    });
  }
  await prisma.asset.createMany({ data: made });
  const assets = await prisma.asset.findMany({ where: { serialNumber: { startsWith: SERIAL }, assetNo: null }, select: { id: true, assignedToId: true } });
  // assetNo comes from the id, the same way the app does it.
  await prisma.$transaction(assets.map((a) => prisma.asset.update({ where: { id: a.id }, data: { assetNo: `AST-${String(a.id).padStart(5, "0")}` } })));
  await prisma.assetHistory.createMany({
    data: assets.flatMap((a) => [
      { assetId: a.id, event: "Added to stock", eventById: admin?.id ?? null },
      ...(a.assignedToId ? [{ assetId: a.id, event: "Assigned", eventById: admin?.id ?? null, toUserId: a.assignedToId }] : []),
    ]),
  });

  // --- requests, spread across every step of the flow
  const requestCount = ASSETS_ONLY ? 0 : 150 * SCALE;
  const STATES = [
    ...Array(35).fill("Submitted"),
    ...Array(25).fill("In review"),
    ...Array(15).fill("Awaiting stock"),
    ...Array(15).fill("Fulfilled"),
    ...Array(10).fill("Rejected"),
  ];
  const STAGE = { Submitted: "With admin", "In review": "With manager", "Awaiting stock": "With asset manager", Fulfilled: "Closed", Rejected: "Closed" };
  const free = await prisma.asset.findMany({ where: { serialNumber: { startsWith: SERIAL }, status: "In stock" }, select: { id: true } });
  let spare = free.map((a) => a.id);

  for (let i = 0; i < requestCount; i++) {
    const who = pick(employees);
    const status = pick(STATES);
    const withManager = status !== "Submitted";
    const lines = some(hardware, 1 + Math.floor(Math.random() * 2)).map((p) => ({ productId: p.id, quantity: 1 + Math.floor(Math.random() * 2), price: p.unitPrice }));
    if (chance(0.25) && software.length) lines.push({ productId: pick(software).id, quantity: 1, price: pick(software).unitPrice });
    const made_ = await prisma.assetRequest.create({
      data: {
        requestedById: who.id,
        reportingToId: withManager ? pick(managers).id : null,
        requestedDate: daysAgo(Math.floor(Math.random() * 120)),
        expectedDate: chance(0.5) ? new Date(Date.now() + Math.floor(Math.random() * 30) * DAY) : null,
        status,
        stage: STAGE[status],
        ...(status === "Rejected" && { rejectReason: "Not needed this quarter.", closedAt: daysAgo(Math.floor(Math.random() * 60)) }),
        ...(status === "Fulfilled" && { closedAt: daysAgo(Math.floor(Math.random() * 60)) }),
        items: {
          create: lines.map((l) => ({
            ...l,
            itemStatus: status === "Fulfilled" ? "Assigned" : status === "Awaiting stock" ? "Awaiting stock" : "Pending",
            ...(status === "Awaiting stock" && { forwardNote: "Not in stock, please order.", forwardedAt: daysAgo(Math.floor(Math.random() * 20)) }),
          })),
        },
        timeline: { create: { event: "Request raised", eventById: who.id } },
      },
      select: { id: true, items: { select: { id: true, quantity: true } } },
    });
    await prisma.assetRequest.update({ where: { id: made_.id }, data: { requestNo: `REQ-${String(made_.id).padStart(5, "0")}` } });
    // Fulfilled ones really hold a laptop, so the Assets page adds up.
    if (status === "Fulfilled") {
      for (const line of made_.items) {
        const take = spare.splice(0, line.quantity);
        if (!take.length) break;
        await prisma.asset.updateMany({
          where: { id: { in: take } },
          data: { status: "Assigned", assignedToId: who.id, assignedOn: daysAgo(Math.floor(Math.random() * 60)), requestItemId: line.id },
        });
      }
    }
  }

  // --- complaints at every step, some already with a technician
  const complaintCount = ASSETS_ONLY ? 0 : 80 * SCALE;
  const held = await prisma.asset.findMany({ where: { serialNumber: { startsWith: SERIAL }, assignedToId: { not: null } }, select: { id: true, assignedToId: true, assetNo: true, warrantyTill: true, product: { select: { brand: true, productName: true } } } });
  const C_STATES = [...Array(30).fill("Open"), ...Array(30).fill("In progress"), ...Array(25).fill("Resolved"), ...Array(15).fill("Closed")];
  for (let i = 0; i < complaintCount && held.length; i++) {
    const asset = pick(held);
    const [title, description] = pick(PROBLEMS);
    const status = pick(C_STATES);
    const onIt = status !== "Open";
    const inWarranty = asset.warrantyTill && asset.warrantyTill > new Date();
    const route = !onIt ? null : chance(0.3) ? "internal" : inWarranty ? "warranty" : chance(0.5) ? "official" : "unofficial";
    const technician = route && route !== "internal" ? pick(technicians.filter((t) => t.kind === (route === "warranty" ? "company" : route))) : null;
    const c = await prisma.complaint.create({
      data: {
        raisedById: asset.assignedToId,
        kind: "HARDWARE",
        assetId: asset.id,
        itemLabel: `${asset.assetNo} · ${asset.product.brand} ${asset.product.productName}`,
        title,
        description,
        priority: pick(["Low", "Medium", "Medium", "High"]),
        status,
        createdAt: daysAgo(Math.floor(Math.random() * 90)),
        ...(route && { repairRoute: route, assignedAt: daysAgo(Math.floor(Math.random() * 30)) }),
        ...(technician && { technicianId: technician.id }),
        ...(route === "internal" && admin && { handlerId: admin.id }),
        ...(["Resolved", "Closed"].includes(status) && { resolutionNote: "Part replaced and tested.", resolvedAt: daysAgo(Math.floor(Math.random() * 20)) }),
        timeline: { create: { event: "Complaint raised", eventById: asset.assignedToId } },
      },
      select: { id: true },
    });
    await prisma.complaint.update({ where: { id: c.id }, data: { complaintNo: `CMP-${String(c.id).padStart(5, "0")}` } });
  }

  // --- a bell full of news for the admin
  if (admin && !ASSETS_ONLY) {
    const openOnes = await prisma.complaint.findMany({ where: { status: "Open", raisedBy: { email: { endsWith: DOMAIN } } }, take: 12, select: { id: true, complaintNo: true, title: true, raisedBy: { select: { id: true, name: true } } } });
    const waiting = await prisma.assetRequest.findMany({ where: { status: "Submitted", requestedBy: { email: { endsWith: DOMAIN } } }, take: 12, select: { id: true, requestNo: true, requestedBy: { select: { id: true, name: true } } } });
    await prisma.notification.createMany({
      data: [
        ...openOnes.map((c) => ({ userId: admin.id, kind: "complaint", title: `${c.complaintNo}: ${c.title}`, body: c.raisedBy.name, link: `/complaints/${c.id}`, actorId: c.raisedBy.id, readAt: chance(0.4) ? new Date() : null })),
        ...waiting.map((r) => ({ userId: admin.id, kind: "request", title: `${r.requestNo} needs a manager`, body: `Raised by ${r.requestedBy.name}.`, link: `/requests/${r.id}`, actorId: r.requestedBy.id, readAt: chance(0.4) ? new Date() : null })),
      ],
    });
  }

  await bump(TAG.USERS, TAG.REQUESTS, TAG.INVENTORY, TAG.COMPLAINTS, TAG.REPAIR, TAG.WORK_ORDERS, TAG.NOTIFICATIONS, TAG.PERMISSIONS);
  const totals = {
    people: people.length,
    laptops: assetCount,
    requests: requestCount,
    complaints: Math.min(complaintCount, held.length ? complaintCount : 0),
    technicians: technicians.length,
  };
  console.log(`Added in ${((Date.now() - t0) / 1000).toFixed(1)}s:`, totals);
  if (people.length) console.log(`Sign in as any of them with ${PASSWORD} (e.g. load1${DOMAIN}).`);
  else console.log("Laptops only — no made-up people. Take them all out again with: npm run dev:unload");
}

await (REMOVE ? remove() : add());
await prisma.$disconnect();
process.exit(0);
