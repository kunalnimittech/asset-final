














import { env } from "../src/config/env.js";

const host = new URL(env.databaseUrl.replace(/^postgres(ql)?:/, "http:")).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Refusing: DATABASE_URL points at "${host}", not this machine. dev:bills only runs against the local Docker database.`);
  process.exit(1);
}

const { prisma } = await import("../src/lib/prisma-client.js");
const workOrders = await import("../src/modules/work-orders/work-order.service.js");
const repair = await import("../src/modules/repair/repair.service.js");
const bills = await import("../src/modules/bills/bill.service.js");
const { TAG, bump } = await import("../src/lib/cache.js");

const MARK = "[demo bills]";
const DAY = 86_400_000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const asDate = (d) => d.toISOString().slice(0, 10);



const STATE_CODE = {
  "jammu and kashmir": "01", "himachal pradesh": "02", punjab: "03", chandigarh: "04", uttarakhand: "05",
  haryana: "06", delhi: "07", rajasthan: "08", "uttar pradesh": "09", bihar: "10",
  sikkim: "11", "arunachal pradesh": "12", nagaland: "13", manipur: "14", mizoram: "15",
  tripura: "16", meghalaya: "17", assam: "18", "west bengal": "19", jharkhand: "20",
  odisha: "21", chhattisgarh: "22", "madhya pradesh": "23", gujarat: "24", maharashtra: "27",
  karnataka: "29", goa: "30", kerala: "32", "tamil nadu": "33", puducherry: "34",
  telangana: "36", "andhra pradesh": "37",
};
const codeFor = (state) => STATE_CODE[String(state).trim().toLowerCase()] ?? "23";
const gstinFor = (state, middle) => `${codeFor(state)}${middle}`;



const OURS = env.company.state?.trim() || "Madhya Pradesh";
const ELSEWHERE = OURS.toLowerCase() === "maharashtra" ? "Karnataka" : "Maharashtra";

export async function removeBills() {
  const where = { notes: { endsWith: MARK } };
  const gone = await prisma.bill.deleteMany({ where }); 
  const jobs = await prisma.workOrder.findMany({ where: { details: { endsWith: MARK } }, select: { id: true } });
  const ids = jobs.map((j) => j.id);
  if (ids.length) {
    await prisma.workOrderTimeline.deleteMany({ where: { workOrderId: { in: ids } } });
    await prisma.workOrder.deleteMany({ where: { id: { in: ids } } });
  }
  const shops = await prisma.repairContact.deleteMany({ where });
  await bump(TAG.BILLS, TAG.WORK_ORDERS, TAG.REPAIR);
  console.log(`Removed ${gone.count} demo bills, ${ids.length} demo work orders and ${shops.count} demo repair contacts.`);
}

async function addBills() {
  if (await prisma.bill.count({ where: { notes: { endsWith: MARK } } })) {
    console.log("Demo bills are already there. Run with --remove first to start over.");
    return;
  }
  const admin = await prisma.user.findFirst({ where: { role: "admin", status: "Active" }, select: { id: true, name: true, role: true } });
  if (!admin) throw new Error('No admin to raise the jobs. Run "npm run dev:seed" first.');
  const accountant = await prisma.user.findFirst({ where: { role: "accountant", status: "Active" }, select: { id: true, name: true, role: true } });
  if (!accountant) throw new Error('No accountant to write the bills. Run "npm run dev:seed" first.');

  
  
  const shop = async (data) => repair.create({ ...data, notes: `Sample data ${MARK}` }, admin);
  const brand = await shop({
    name: "Dell Service — Indore",
    kind: "company",
    brand: "Dell",
    company: "Dell International Services India Pvt Ltd",
    phone: "+91 731 400 1180",
    email: "indore.service@dell-demo.local",
    address: "2nd floor, Vijay Nagar, Indore",
    state: OURS,
    gstin: gstinFor(OURS, "AABCD1234E1Z5"),
  });
  const centre = await shop({
    name: "Mahesh Patil",
    kind: "official",
    company: "Sai Authorised Service Centre",
    phone: "+91 98220 41107",
    email: "sai.service@demo.local",
    address: "Shop 14, Andheri East, Mumbai",
    state: ELSEWHERE,
    gstin: gstinFor(ELSEWHERE, "AAFCN5678K1Z9"),
  });
  const local = await shop({
    name: "Imran Khan",
    kind: "unofficial",
    company: "Khan Computers",
    phone: "+91 90390 22841",
    address: "Near Bhanwarkuan square, Indore",
    state: OURS,
  });
  console.log(`Repair contacts: ${brand.name} (${OURS}, registered) · ${centre.name} (${ELSEWHERE}, registered) · ${local.name} (no GSTIN)`);

  
  
  const pool = await prisma.asset.findMany({
    where: { serialNumber: { startsWith: "DEMO-" } },
    select: { id: true, assetNo: true, warrantyTill: true, product: { select: { brand: true, productName: true } } },
    orderBy: { id: "asc" },
  });
  if (pool.length < 5) throw new Error('Not enough demo hardware to bill against. Run "npm run dev:seed" first.');
  const used = new Set();
  const pick = (underWarranty) => {
    const now = new Date();
    const a = pool.find((x) => !used.has(x.id) && (underWarranty ? x.warrantyTill && new Date(x.warrantyTill) > now : true));
    if (!a) throw new Error(underWarranty ? "No demo asset left that is still under warranty." : "No demo asset left.");
    used.add(a.id);
    return a;
  };

  async function job({ route, contact, asset, title, didWhat, finished = true }) {
    const w = await workOrders.create(admin, {
      assetId: asset.id,
      title,
      kind: "repair",
      priority: "Medium",
      route,
      repairContactId: contact.id,
      details: `Sample data ${MARK}`,
    });
    await workOrders.update(w.id, admin, { status: "In progress" });
    if (finished) await workOrders.update(w.id, admin, { status: "Done", workNote: didWhat });
    await workOrders.sendToAccounts(w.id, admin);
    return w;
  }

  const w1 = await job({
    route: "warranty",
    contact: brand,
    asset: pick(true),
    title: "Screen flickers on the left edge",
    didWhat: "Display cable reseated and panel swapped under warranty. No charge for the part.",
  });
  const w2 = await job({
    route: "official",
    contact: centre,
    asset: pick(false),
    title: "Keyboard dead after a spill",
    didWhat: "Keyboard assembly replaced, board cleaned. Tested for two hours.",
  });
  const w3 = await job({
    route: "unofficial",
    contact: local,
    asset: pick(false),
    title: "Won't charge past 20%",
    didWhat: "Charging port resoldered. Battery is fine.",
  });
  const w4 = await job({
    route: "official",
    contact: centre,
    asset: pick(false),
    title: "Fan noise under load",
    didWhat: "Fan cleaned and thermal paste redone.",
  });
  
  
  const w5 = await job({
    route: "unofficial",
    contact: local,
    asset: pick(false),
    title: "Hinge cracked near the left screw",
    didWhat: "Hinge bracket replaced and the lid realigned. Invoice handed over on the day.",
  });
  
  
  const w6 = await job({
    route: "official",
    contact: centre,
    asset: pick(false),
    title: "Dead pixels along the top edge",
    finished: false,
  });
  console.log(`Work orders: ${[w1, w2, w3, w4, w5, w6].map((w) => w.workOrderNo).join(", ")} (the last one is still being worked on)`);

  
  
  const note = (why) => `${why} ${MARK}`;
  const raise = (body) => bills.create(accountant, { ...body, notes: note(body.notes ?? "Sample data") });

  
  const b1 = await raise({
    workOrderId: w1.id,
    vendorInvoiceNo: "DL/SVC/2026/4417",
    vendorInvoiceDate: asDate(daysAgo(9)),
    lines: [{ kind: "visit", description: "Engineer visit / conveyance — warranty call", quantity: 1, rate: 450 }],
    notes: "Panel replaced free under warranty; only the visit is chargeable.",
  });
  await bills.submit(b1.id, accountant);
  await bills.decide(b1.id, admin, { approve: true });
  await bills.pay(b1.id, accountant, { paymentMode: "UPI", paymentRef: "UPI/447120938211", paidOn: asDate(daysAgo(6)) });

  
  const b2 = await raise({
    workOrderId: w2.id,
    vendorInvoiceNo: "SAI-2026-1182",
    vendorInvoiceDate: asDate(daysAgo(5)),
    lines: [
      { kind: "parts", description: "Keyboard assembly (Latitude 5440)", hsnSac: "8473", quantity: 1, rate: 3200 },
      { kind: "labour", description: "Fitting and testing", quantity: 2, rate: 400 },
      { kind: "transport", description: "Pickup and drop", quantity: 1, rate: 250 },
    ],
    notes: "Spill damage, out of warranty.",
  });
  await bills.submit(b2.id, accountant);
  await bills.decide(b2.id, admin, { approve: true });

  
  const b3 = await raise({
    workOrderId: w3.id,
    vendorInvoiceNo: "KC/2026/311",
    vendorInvoiceDate: asDate(daysAgo(3)),
    lines: [
      { kind: "labour", description: "Charging port resoldering", quantity: 1, rate: 600 },
      { kind: "parts", description: "DC jack", hsnSac: "8536", quantity: 1, rate: 180 },
    ],
    notes: "Khan Computers is not GST registered, so there is no tax on this one.",
  });
  await bills.submit(b3.id, accountant);

  
  const b4 = await raise({
    workOrderId: w4.id,
    vendorInvoiceNo: "SAI-2026-1190",
    vendorInvoiceDate: asDate(daysAgo(2)),
    lines: [
      { kind: "labour", description: "Fan cleaning and thermal paste", quantity: 1, rate: 900 },
      { kind: "parts", description: "Thermal compound", hsnSac: "3824", quantity: 1, rate: 350 },
    ],
  });
  await bills.submit(b4.id, accountant);
  await bills.decide(b4.id, admin, { approve: false, reason: "₹900 for a fan clean is above what we agreed with Sai. Ask them to revise it to ₹600." });

  
  
  const walkIn = pick(false);
  const b5 = await raise({
    repairContactId: local.id,
    assetId: walkIn.id,
    vendorInvoiceNo: "KC/2026/318",
    vendorInvoiceDate: asDate(daysAgo(1)),
    lines: [{ kind: "labour", description: "Mouse sensor cleaned, cable replaced", quantity: 1, rate: 250 }],
    notes: "Walked in with it, no work order was raised.",
  });

  const all = await prisma.bill.findMany({
    where: { notes: { endsWith: MARK } },
    select: { billNo: true, status: true, partyName: true, taxMode: true, grandTotal: true, vendorInvoiceNo: true },
    orderBy: { id: "asc" },
  });
  const tax = { intra: "CGST+SGST", inter: "IGST", none: "no GST" };
  for (const b of all) {
    console.log(`  ${b.billNo}  ${String(b.status).padEnd(18)} ₹${String(b.grandTotal).padEnd(9)} ${tax[b.taxMode].padEnd(9)} their invoice ${b.vendorInvoiceNo} — ${b.partyName}`);
  }
  console.log(`\n${all.length} bills ready, every one with their invoice number on it (${b1.billNo}–${b5.billNo}).`);
  console.log(`${w5.workOrderNo} is under "Waiting to be billed" with nothing billed against it yet; ${w6.workOrderNo} isn't finished, so it stays off that list.`);
  console.log(`Sign in as ${accountant.name} to write them, as ${admin.name} to approve them.`);
  console.log("No invoice copies were uploaded — attaching one hits ImageKit, so do that by hand on a bill's page if you want to see it.");
}

try {
  if (process.argv.includes("--remove")) await removeBills();
  else await addBills();
} catch (err) {
  console.error(err.details?.length ? `${err.message}: ${err.details.join("; ")}` : err.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  process.exit();
}
