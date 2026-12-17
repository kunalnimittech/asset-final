import { env } from "../src/config/env.js";

const host = new URL(env.databaseUrl.replace(/^postgres(ql)?:/, "http:")).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Refusing: DATABASE_URL points at "${host}", not this machine. This check only runs against the local Docker database.`);
  process.exit(1);
}

const { prisma } = await import("../src/lib/prisma-client.js");
const vendors = await import("../src/modules/vendors/vendor.service.js");
const budgets = await import("../src/modules/budgets/budget.service.js");
const po = await import("../src/modules/procurement/po.service.js");
const deliveries = await import("../src/modules/procurement/delivery.service.js");
const grns = await import("../src/modules/procurement/grn.service.js");
const requests = await import("../src/modules/requests/request.service.js");
const users = await import("../src/modules/users/user.service.js");
const assets = await import("../src/modules/assets/asset.service.js");
const { flushLocalCache, bump, TAG } = await import("../src/lib/cache.js");

const MARK = "[procurement check]";

let passed = 0;
const failures = [];

function ok(what, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${what}`);
  } else {
    failures.push(`${what}${detail ? ` — ${detail}` : ""}`);
    console.log(`  FAIL ${what}${detail ? ` — ${detail}` : ""}`);
  }
}

async function refuses(what, run, expect) {
  try {
    await run();
    failures.push(`${what} — it went through, and it shouldn't have`);
    console.log(`  FAIL ${what} — it went through, and it shouldn't have`);
  } catch (err) {
    const message = String(err.message ?? err);
    const matched = !expect || message.toLowerCase().includes(expect.toLowerCase());
    if (matched) {
      passed += 1;
      console.log(`  ok   ${what}`);
    } else {
      failures.push(`${what} — refused, but said "${message}"`);
      console.log(`  FAIL ${what} — refused, but said "${message}"`);
    }
  }
}

const as = async (email) => {
  const u = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, name: true } });
  if (!u) throw new Error(`No ${email} — run "npm run dev:seed" first`);
  return u;
};

/* The check needs a vendor-role login of its own. It can't borrow vendor@dev.local,
   because dev:procurement may already have that account signing in for a seeded
   vendor — and one account can only stand for one vendor. */
const PORTAL_EMAIL = "procurement-check@dev.local";

async function portalUser(boss) {
  const there = await prisma.user.findUnique({ where: { email: PORTAL_EMAIL }, select: { id: true, role: true, name: true } });
  if (there) return there;
  const made = await users.create({ name: `${MARK} vendor login`, email: PORTAL_EMAIL, password: "password123", role: "vendor" }, boss);
  return { id: made.id, role: "vendor", name: made.name };
}


async function scrub() {
  const mine = await prisma.purchaseOrder.findMany({ where: { vendor: { name: { startsWith: MARK } } }, select: { id: true } });
  const ids = mine.map((p) => p.id);
  if (ids.length) {
    const lines = await prisma.pOLine.findMany({ where: { poId: { in: ids } }, select: { id: true } });
    const grnLines = await prisma.grnLine.findMany({ where: { poLineId: { in: lines.map((l) => l.id) } }, select: { id: true } });
    
    await prisma.assetHistory.deleteMany({ where: { asset: { grnLineId: { in: grnLines.map((g) => g.id) } } } });
    await prisma.asset.deleteMany({ where: { grnLineId: { in: grnLines.map((g) => g.id) } } });
    await prisma.license.deleteMany({ where: { notes: { contains: "PO-" }, vendor: { startsWith: MARK } } });
    await prisma.purchaseOrder.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.vendor.deleteMany({ where: { name: { startsWith: MARK } } });
  await prisma.budget.deleteMany({ where: { name: { startsWith: MARK } } });
  
  const reqs = await prisma.assetRequest.findMany({ where: { remarks: { startsWith: MARK } }, select: { id: true, items: { select: { id: true } } } });
  if (reqs.length) {
    const itemIds = reqs.flatMap((r) => r.items.map((i) => i.id));
    await prisma.assetHistory.deleteMany({ where: { asset: { requestItemId: { in: itemIds } } } });
    await prisma.asset.updateMany({ where: { requestItemId: { in: itemIds } }, data: { requestItemId: null, assignedToId: null, status: "In stock" } });
    await prisma.licenseSeat.deleteMany({ where: { requestItemId: { in: itemIds } } });
    await prisma.assetRequest.deleteMany({ where: { id: { in: reqs.map((r) => r.id) } } });
  }
  
  const login = await prisma.user.findUnique({ where: { email: PORTAL_EMAIL }, select: { id: true } });
  if (login) {
    await prisma.notification.deleteMany({ where: { OR: [{ userId: login.id }, { actorId: login.id }] } });
    await prisma.session.deleteMany({ where: { userId: login.id } });
    await prisma.account.deleteMany({ where: { userId: login.id } });
    await prisma.user.delete({ where: { id: login.id } }).catch(() => {});
  }
  await flushLocalCache();
}

try {
  await scrub();

  const [admin, manager, employee, assetMgr] = await Promise.all([
    as("admin@dev.local"),
    as("manager@dev.local"),
    as("esha@dev.local"),
    as("assets@dev.local"),
  ]);
  const vendorUser = await portalUser(admin);

  
  const laptop = await prisma.product.findFirst({
    where: { status: "Active", category: { kind: "HARDWARE" } },
    select: { id: true, brand: true, productName: true, unitPrice: true, category: { select: { kind: true } } },
    orderBy: { id: "asc" },
  });
  if (!laptop) throw new Error("No hardware product in the catalogue — run the seed first");

  console.log("\n1. Vendor master");
  const vendor = await vendors.create(admin, {
    name: `${MARK} Rashi Peripherals`,
    company: "Rashi Peripherals Pvt Ltd",
    phone: "9876543210",
    state: env.company.state || "Uttar Pradesh",
    gstin: "09ABCDE1234F1Z5",
    supplies: "both",
    paymentTerms: "30 days",
    leadTimeDays: 10,
    warrantyMonths: 36,
  });
  ok("a vendor gets a V- number", /^V-\d{4}$/.test(vendor.vendorNo), vendor.vendorNo);

  await refuses("a bad GSTIN is refused", () => vendors.create(admin, { name: `${MARK} Bad`, phone: "9876543210", gstin: "NOTAGSTIN" }), "GSTIN is 15 characters");
  await refuses("a vendor with no phone is refused", () => vendors.create(admin, { name: `${MARK} NoPhone` }), "phone number");
  await refuses("the asset manager can't switch a portal on for an unknown email", () =>
    vendors.setPortal(vendor.id, admin, { enabled: true, email: "nobody@dev.local" }), "No account on");

  const withPortal = await vendors.setPortal(vendor.id, admin, { enabled: true, email: PORTAL_EMAIL });
  ok("the vendor's portal switches on against their login", withPortal.portalEnabled && withPortal.user?.id === vendorUser.id);

  console.log("\n2. Budget");
  const budget = await budgets.create(admin, { name: `${MARK} FY IT hardware`, allocated: 300000 });
  const budgetRow = await budgets.getById(budget.id, admin);
  ok("a new budget has its whole allocation left", budgetRow.left === 300000 && budgetRow.committed === 0, `left ${budgetRow.left}`);
  ok("a budget gets this financial year's label", /^\d{4}-\d{2}$/.test(budgetRow.fyLabel), budgetRow.fyLabel);

  console.log("\n3. A request runs out of stock");
  const created = await requests.create(employee, {
    items: [{ productId: laptop.id, quantity: 2 }],
    remarks: `${MARK} need two laptops`,
  });
  const requestId = created.id ?? created.requestId ?? created;
  await requests.route(requestId, manager.id, admin);
  const detail = await requests.getById(requestId, manager);
  const line = detail.items[0];
  await requests.askForStock(line.id, "Nothing left on the shelf, please buy two", manager);
  const forwarded = await requests.getById(requestId, manager);
  ok("the line is now waiting on stock", forwarded.items[0].itemStatus === "Awaiting stock", forwarded.items[0].itemStatus);

  console.log("\n4. Buy list");
  const buyList = await po.buyList(assetMgr);
  const want = buyList.find((r) => r.product.id === laptop.id);
  ok("the forwarded line shows on the buy list", Boolean(want), "not found");
  ok("the buy list counts what the request still needs", want?.fromRequests >= 2, `fromRequests ${want?.fromRequests}`);
  ok("the buy list names who it is for", want?.demands?.some((d) => d.requestNo === forwarded.requestNo));

  console.log("\n4b. The reorder level");
  
  const before = await prisma.product.findUnique({ where: { id: laptop.id }, select: { reorderLevel: true, reorderQty: true } });
  await prisma.product.update({ where: { id: laptop.id }, data: { reorderLevel: 9999, reorderQty: 3 } });
  await bump(TAG.CATALOG, TAG.INVENTORY, TAG.ORDERS);

  const levels = await assets.stockLevels();
  const level = levels.find((r) => r.product.id === laptop.id);
  ok("the keep level reaches the stock screen", level?.product.reorderLevel === 9999, `reorderLevel ${level?.product.reorderLevel}`);
  ok("being under the keep level reads as low", level?.low === true && level?.under > 0, `low ${level?.low} under ${level?.under}`);

  const lowList = await po.buyList(assetMgr);
  const lowRow = lowList.find((r) => r.product.id === laptop.id);
  ok("a shortfall against the keep level reaches the buy list", (lowRow?.fromReorder ?? 0) > 0, `fromReorder ${lowRow?.fromReorder}`);
  ok("it still remembers who asked, alongside the restock", (lowRow?.fromRequests ?? 0) >= 2, `fromRequests ${lowRow?.fromRequests}`);

  await prisma.product.update({ where: { id: laptop.id }, data: before });
  await bump(TAG.CATALOG, TAG.INVENTORY, TAG.ORDERS);

  console.log("\n5. Purchase order");
  const demandItemId = forwarded.items[0].id;

  
  await refuses("more can't be promised to requests than the line buys", () =>
    po.create(assetMgr, { vendorId: vendor.id, lines: [{ productId: laptop.id, quantity: 1, rate: 24800, demands: [{ requestItemId: demandItemId, quantity: 2 }] }] }),
    "promised to requests");
  await refuses("a request line can't be promised more than it needs", () =>
    po.create(assetMgr, { vendorId: vendor.id, lines: [{ productId: laptop.id, quantity: 9, rate: 24800, demands: [{ requestItemId: demandItemId, quantity: 5 }] }] }),
    "only needs");

  const order = await po.create(assetMgr, {
    vendorId: vendor.id,
    expectedDate: new Date(Date.now() + 10 * 86_400_000).toISOString(),
    deliverTo: "Head office, Noida",
    lines: [{ productId: laptop.id, quantity: 5, rate: 24800, gstRate: 18, demands: [{ requestItemId: demandItemId, quantity: 2 }] }],
  });
  ok("the order gets a PO-FY-number", /^PO-\d{4}-\d{4}$/.test(order.poNo), order.poNo);
  ok("GST is added on top of the line total", order.grandTotal === 146320, `got ${order.grandTotal}`);

  const draft = await po.getById(order.id, assetMgr);
  ok("the order remembers which request line it is buying for", draft.lines[0].demands[0]?.requestNo === forwarded.requestNo);
  ok("a draft can be edited", draft.can.edit && draft.can.submit);
  ok("a draft can't be received yet", !draft.can.receive);

  await refuses("the same request line can't go on a second order", () =>
    po.create(assetMgr, { vendorId: vendor.id, lines: [{ productId: laptop.id, quantity: 2, rate: 24800, demands: [{ requestItemId: demandItemId, quantity: 2 }] }] }),
    "already covered");

  console.log("\n6. Approval and the budget");
  await refuses("the asset manager can't approve their own order", () => po.decide(order.id, assetMgr, { approve: true, budgetId: budget.id }), "can't approve");
  await po.submit(order.id, assetMgr);
  const awaiting = await po.getById(order.id, admin);
  ok("a submitted order waits with the admin", awaiting.status === "Awaiting approval", awaiting.status);
  ok("the admin can approve it", awaiting.can.approve);

  await refuses("approving without a budget is refused", () => po.decide(order.id, admin, { approve: true }), "Pick the budget");

  const small = await budgets.create(admin, { name: `${MARK} tiny budget`, allocated: 1000 });
  await refuses("an order over budget needs a written reason", () => po.decide(order.id, admin, { approve: true, budgetId: small.id }), "over");

  const overridden = await po.decide(order.id, admin, { approve: true, budgetId: small.id, overBudgetReason: "Needed before the new joiners start" });
  ok("an over-budget order goes through once a reason is given", overridden.status === "Approved", overridden.status);
  ok("the order is stamped over budget", Boolean(overridden.overBudgetReason));
  const tiny = await budgets.getById(small.id, admin);
  ok("the budget shows it is overspent", tiny.overspent && tiny.left < 0, `left ${tiny.left}`);

  console.log("\n7. Off to the vendor");
  const sent = await po.sendToVendor(order.id, assetMgr);
  ok("the order goes to the vendor", sent.status === "With vendor", sent.status);
  ok("it knows the vendor is on the portal", sent.onPortal === true);

  const vendorScope = await vendors.requirePortalVendor(vendorUser);
  const mine = await po.listForVendor(vendorScope);
  ok("the vendor sees the order in their list", mine.orders.some((o) => o.id === order.id));
  ok("the vendor is told one order needs an answer", mine.counts.toAnswer === 1, `toAnswer ${mine.counts.toAnswer}`);

  const vendorView = await po.getById(order.id, vendorUser, { vendorId: vendorScope.id });
  ok("the vendor can't see our budget", vendorView.budget === undefined);
  ok("the vendor can't see our timeline", vendorView.timeline === undefined);
  ok("the vendor can answer", vendorView.can.respond);

  
  const other = await vendors.create(admin, { name: `${MARK} Someone Else`, phone: "9000000000" });
  await refuses("a vendor can't open another vendor's order", () => po.getById(order.id, vendorUser, { vendorId: other.id }), "not found");

  console.log("\n8. The vendor accepts and dispatches");
  const answered = await po.vendorRespond(order.id, vendorUser, vendorScope, { accept: true, note: "Taken, shipping in a week" });
  ok("accepting moves the order on", answered.status === "Accepted", answered.status);

  const poLines = await prisma.pOLine.findMany({ where: { poId: order.id }, select: { id: true } });
  await refuses("a vendor can't dispatch more than the order", () =>
    deliveries.create(order.id, vendorUser, { vendor: vendorScope }, { lines: [{ poLineId: poLines[0].id, quantity: 9 }] }),
    "still due");

  const dispatch = await deliveries.create(
    order.id,
    vendorUser,
    { vendor: vendorScope },
    {
      transporter: "Gati",
      vehicleNo: "UP32AB1234",
      lrNo: "88213",
      boxes: 3,
      invoiceNo: "RP/26-27/4412",
      invoiceDate: new Date().toISOString(),
      lines: [{ poLineId: poLines[0].id, quantity: 5 }],
    },
  );
  ok("the dispatch is saved with the vehicle number", dispatch.vehicleNo === "UP32AB1234", dispatch.vehicleNo);
  const dispatched = await po.getById(order.id, assetMgr);
  ok("the order shows as dispatched", dispatched.status === "Dispatched", dispatched.status);
  ok("the dispatch is not marked as filled on their behalf", dispatched.deliveries[0].onBehalf === false);
  ok("the asset manager can now receive", dispatched.can.receive);

  console.log("\n9. Receiving, short and damaged");
  await refuses("receiving more than is due is refused", () =>
    grns.receive(order.id, assetMgr, { lines: [{ poLineId: poLines[0].id, qtyAccepted: 9 }] }), "still due");
  await refuses("rejected units need a reason", () =>
    grns.receive(order.id, assetMgr, { lines: [{ poLineId: poLines[0].id, qtyAccepted: 1, qtyRejected: 1 }] }), "what's wrong");
  await refuses("the serial count has to match what was accepted", () =>
    grns.receive(order.id, assetMgr, { lines: [{ poLineId: poLines[0].id, qtyAccepted: 2, serialNumbers: ["ONE"] }] }), "serial number");

  const first = await grns.receive(order.id, assetMgr, {
    deliveryId: dispatch.id,
    remarks: "Two boxes opened at the gate",
    lines: [{ poLineId: poLines[0].id, qtyAccepted: 2, qtyRejected: 1, rejectReason: "Screen cracked in transit", serialNumbers: [`${MARK}-SN-1`, `${MARK}-SN-2`] }],
  });
  ok("the receipt gets a GRN-FY-number", /^GRN-\d{4}-\d{4}$/.test(first.grnNo), first.grnNo);
  ok("accepted units become stock", first.created === 2, `created ${first.created}`);
  ok("the order is only partly received", first.status === "Partly received", first.status);
  ok("what is still due is counted", first.due === 2, `due ${first.due}`);

  const stock = await prisma.asset.findMany({ where: { serialNumber: { startsWith: `${MARK}-SN-` } }, select: { status: true, purchaseCost: true, vendorId: true, warrantyTill: true, barcode: true } });
  ok("new stock is in stock, not handed to anybody", stock.length === 2 && stock.every((a) => a.status === "In stock"));
  ok("new stock carries what we paid for it", stock.every((a) => Number(a.purchaseCost) === 24800));
  ok("new stock remembers the vendor", stock.every((a) => a.vendorId === vendor.id));
  ok("new stock gets a warranty date from the vendor's terms", stock.every((a) => a.warrantyTill > new Date()));
  ok("new stock gets a QR barcode", stock.every((a) => /^NT-/.test(a.barcode)));

  await refuses("a serial number can't be used twice", () =>
    grns.receive(order.id, assetMgr, { lines: [{ poLineId: poLines[0].id, qtyAccepted: 1, serialNumbers: [`${MARK}-SN-1`] }] }), "already in the register");

  const onRequest = await requests.getById(requestId, manager);
  ok("the request shows the order it is waiting on", onRequest.items[0].orders?.[0]?.poNo === order.poNo);
  ok("the request's timeline says the stock arrived", onRequest.timeline.some((t) => t.event.includes(first.grnNo)));

  console.log("\n10. The rest arrives");
  const second = await grns.receive(order.id, assetMgr, {
    lines: [{ poLineId: poLines[0].id, qtyAccepted: 2, serialNumbers: [`${MARK}-SN-3`, `${MARK}-SN-4`] }],
  });
  ok("the order is fully received once nothing is due", second.status === "Received" && second.due === 0, `${second.status} / ${second.due}`);

  const received = await po.getById(order.id, assetMgr);
  ok("the order counts what was rejected", received.lines[0].qtyRejected === 1, `rejected ${received.lines[0].qtyRejected}`);
  ok("the order can't be closed while a request still waits", !received.can.close);
  ok("the order can't be cancelled once goods are in", !received.can.cancel);

  console.log("\n11. The request finally closes");
  await requests.assignFromStock(demandItemId, assetMgr);
  const closed = await requests.getById(requestId, manager);
  ok("the request is fulfilled", closed.status === "Fulfilled", closed.status);

  const closable = await po.getById(order.id, assetMgr);
  ok("now the order can be closed", closable.can.close);
  const done = await po.close(order.id, assetMgr);
  ok("closing the order sticks", done.status === "Closed", done.status);

  const spent = await budgets.getById(small.id, admin);
  ok("a closed order counts as spent, not committed", spent.spent > 0 && spent.committed === 0, `spent ${spent.spent} committed ${spent.committed}`);
} catch (err) {
  failures.push(`the run itself broke: ${err.message}`);
  console.error("\n" + (err.stack ?? err));
} finally {
  console.log("\nTidying up…");
  await scrub().catch((err) => console.warn(`  couldn't tidy everything: ${err.message}`));

  console.log(`\n${passed} checks passed, ${failures.length} failed.`);
  if (failures.length) {
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
  process.exit(0);
}
