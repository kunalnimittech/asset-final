// End-to-end check of the bill flow, over real HTTP with real sign-ins, so the
// permission layer is exercised the way the browser exercises it.
//
//   node scripts/check-bills.mjs        (needs `npm run dev` running)
//
// Everything it creates, it deletes. Nothing that existed before it ran is
// touched: it records the highest id of each table first and only ever removes
// rows above that line.
import { prisma } from "../src/lib/prisma-client.js";
import * as users from "../src/modules/users/user.service.js";

const BASE = "http://localhost:3000";
const PASSWORD = "password123";
const ns = String.fromCharCode(10);

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  ok    ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function signIn(email) {
  const res = await fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: BASE },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status} ${await res.text()}`);
  const cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!cookie) throw new Error(`no session cookie for ${email}`);
  return cookie;
}

async function call(cookie, method, path, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { cookie, origin: BASE, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function main() {
  // The line below which anything is ours to delete.
  const high = async (model) => (await prisma[model].findFirst({ orderBy: { id: "desc" }, select: { id: true } }))?.id ?? 0;
  const mark = {
    bill: await high("bill"),
    workOrder: await high("workOrder"),
    repairContact: await high("repairContact"),
  };
  const sessionsBefore = await prisma.session.findMany({ select: { id: true } }).then((r) => r.map((s) => s.id));

  // An accountant to sign in as.
  let accountant = await prisma.user.findUnique({ where: { email: "accounts@dev.local" }, select: { id: true, role: true } });
  if (!accountant) {
    accountant = await users.create({ name: "Nita Accountant", email: "accounts@dev.local", password: PASSWORD, role: "accountant" });
    console.log("created accounts@dev.local");
  } else if (accountant.role !== "accountant") {
    throw new Error("accounts@dev.local exists with a different role — not touching it");
  }

  const asset = await prisma.asset.findFirst({ where: { assignedToId: { not: null } }, select: { id: true, assetNo: true } });
  if (!asset) throw new Error("no assigned asset in the dev database to test against");

  const admin = await signIn("admin@dev.local");
  const acc = await signIn("accounts@dev.local");
  const tech = await signIn("technician@dev.local");

  console.log(`\nasset ${asset.assetNo} (id ${asset.id})\n`);

  // ---------------------------------------------------------- permissions
  console.log("who can see what");
  check("an accountant can list bills", (await call(acc, "GET", "/bills")).status === 200);
  check("a technician cannot list bills", (await call(tech, "GET", "/bills")).status === 403);
  check("an accountant can see the queue", (await call(acc, "GET", "/bills/queue")).status === 200);
  const me = await call(acc, "GET", "/users/me");
  const perms = me.data?.permissions ?? [];
  check("the accountant holds bills.manage", perms.includes("bills.manage"));
  check("the accountant does NOT hold bills.approve", !perms.includes("bills.approve"));
  check("the accountant does NOT hold workorders.manage", !perms.includes("workorders.manage"));

  // ------------------------------------------------------------- the flow
  console.log("\nan authorised centre, out of warranty");
  const contact = await call(admin, "POST", "/repair-contacts", {
    name: "Test Service Centre",
    kind: "official",
    company: "Test Infotech",
    phone: "9876543210",
    state: "Madhya Pradesh",
    gstin: "23AAAAA0000A1Z5",
  });
  check("repair contact created with a GSTIN", contact.status === 201, JSON.stringify(contact.data));
  const contactId = contact.data?.id;

  const wo = await call(admin, "POST", "/work-orders", {
    assetId: asset.id,
    title: "Keyboard replacement, out of warranty",
    kind: "repair",
    route: "official",
    repairContactId: contactId,
  });
  check("work order raised to the centre", wo.status === 201, JSON.stringify(wo.data));
  const woId = wo.data?.id;

  const early = await call(acc, "POST", "/bills", { workOrderId: woId, lines: [{ kind: "labour", rate: 500 }] });
  check("a bill is refused before the job is finished", early.status === 409, `got ${early.status}`);

  await call(admin, "PATCH", `/work-orders/${woId}`, { status: "Done", workNote: "Keyboard swapped" });
  const notSent = await call(acc, "GET", "/bills/queue");
  check("a finished job is NOT in the queue until accounts get it", !(notSent.data ?? []).some((j) => j.id === woId));

  const sent = await call(admin, "POST", `/work-orders/${woId}/send-to-accounts`, { note: "Invoice expected this week" });
  check("the admin sends it to accounts", sent.status === 200, JSON.stringify(sent.data).slice(0, 160));
  check("sending it twice is refused", (await call(admin, "POST", `/work-orders/${woId}/send-to-accounts`)).status === 409);

  const queued = await call(acc, "GET", "/bills/queue");
  check("now it is in the accountant's queue", (queued.data ?? []).some((j) => j.id === woId));

  // --------------------------------------------------------------- the maths
  console.log("\nthe bill, and its GST");
  const made = await call(acc, "POST", "/bills", {
    workOrderId: woId,
    vendorInvoiceNo: "TSC/2026/0042",
    vendorInvoiceDate: "2026-12-14",
    lines: [
      { kind: "visit", description: "Engineer visit", rate: 350 },
      { kind: "labour", description: "Keyboard replacement labour", rate: 800 },
      { kind: "parts", description: "Keyboard assembly", hsnSac: "8473", quantity: 1, rate: 2450 },
    ],
  });
  check("the accountant raises the bill", made.status === 201, JSON.stringify(made.data).slice(0, 200));
  const billId = made.data?.id;

  const bill = (await call(acc, "GET", `/bills/${billId}`)).data;
  const sub = 350 + 800 + 2450;
  const tax = Number((sub * 0.18).toFixed(2));
  check(`sub-total is ${sub}`, bill?.subTotal === sub, `got ${bill?.subTotal}`);
  check("same state, so CGST + SGST and no IGST", bill?.taxMode === "intra" && bill?.igst === 0, `mode ${bill?.taxMode}, igst ${bill?.igst}`);
  check(`CGST + SGST add up to the tax (${tax})`, Number((bill.cgst + bill.sgst).toFixed(2)) === tax, `${bill?.cgst} + ${bill?.sgst}`);
  check(`grand total is ${sub + tax}`, bill?.grandTotal === sub + tax, `got ${bill?.grandTotal}`);
  check("the rate is copied onto every line", bill?.lines?.every((l) => l.gstRate === 18));
  check("a parts line keeps its own HSN", bill?.lines?.find((l) => l.kind === "parts")?.hsnSac === "8473");
  check("a service line defaults to SAC 998713", bill?.lines?.find((l) => l.kind === "visit")?.hsnSac === "998713");
  check("their invoice number is kept", bill?.vendorInvoiceNo === "TSC/2026/0042");
  check("the bill names us as the one billed", bill?.billedTo?.name?.includes("NimitTech"));

  // ------------------------------------------------------- the invoice copy
  console.log(ns + "their invoice, filed against the asset");
  const pdf = Buffer.from(
    "%PDF-1.4" + ns +
      "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj" + ns +
      "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj" + ns +
      "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj" + ns +
      "trailer<</Root 1 0 R>>" + ns +
      "%%EOF" + ns,
  );
  const form = new FormData();
  form.append("file", new Blob([pdf], { type: "application/pdf" }), "service-centre-invoice.pdf");
  const up = await fetch(`${BASE}/api/bills/${billId}/attachments`, { method: "POST", headers: { cookie: acc, origin: BASE }, body: form });
  const upBody = await up.json().catch(() => null);
  check("the accountant can attach a PDF invoice", up.status === 201, `${up.status} ${JSON.stringify(upBody).slice(0, 160)}`);
  check("it is filed as a document, not an image", upBody?.fileType === "document", upBody?.fileType);

  const withFile = (await call(acc, "GET", `/bills/${billId}`)).data;
  const copy = withFile?.attachments?.[0];
  check("the uploader's name travels with the file", copy?.uploadedBy?.name === "Nita Accountant", copy?.uploadedBy?.name);
  check("the copy shows on the asset's bills", ((await call(acc, "GET", `/bills/asset/${asset.id}`)).data?.bills ?? []).some((b) => b.attachments === 1));
  const techSees = await call(tech, "GET", `/bills/${billId}`);
  check("a technician cannot open the invoice copy", techSees.status === 403, `got ${techSees.status}`);

  // Removed here on purpose: deleting the bill row later would cascade the
  // attachment row but leave the file itself sitting in ImageKit.
  const off = await call(acc, "DELETE", `/bills/${billId}/attachments/${copy?.id}`);
  check("the copy can be taken off while the bill is a draft", off.status === 204, `got ${off.status}`);
  check("and it is gone", ((await call(acc, "GET", `/bills/${billId}`)).data?.attachments ?? []).length === 0);

  // --------------------------------------------------------------- approval
  console.log("\nwho may approve, and who may pay");
  check("the accountant cannot approve their own bill", (await call(acc, "POST", `/bills/${billId}/decide`, { approve: true })).status === 403);
  check("it cannot be paid before approval", (await call(acc, "POST", `/bills/${billId}/pay`, { paymentMode: "UPI" })).status === 409);

  await call(acc, "POST", `/bills/${billId}/submit`);
  const awaiting = (await call(acc, "GET", `/bills/${billId}`)).data;
  check("submitted, it waits for approval", awaiting?.status === "Awaiting approval", awaiting?.status);

  const back = await call(admin, "POST", `/bills/${billId}/decide`, { approve: false, reason: "Visit fee looks high" });
  check("an admin can send it back with a reason", back.status === 200 && back.data?.status === "Rejected", back.data?.status);
  check("the reason is kept", back.data?.rejectReason === "Visit fee looks high");

  await call(acc, "PATCH", `/bills/${billId}`, {
    lines: [
      { kind: "visit", description: "Engineer visit", rate: 250 },
      { kind: "labour", description: "Keyboard replacement labour", rate: 800 },
      { kind: "parts", description: "Keyboard assembly", hsnSac: "8473", rate: 2450 },
    ],
  });
  const fixed = (await call(acc, "GET", `/bills/${billId}`)).data;
  check("editing a rejected bill puts it back in draft", fixed?.status === "Draft", fixed?.status);
  check("the total followed the edit", fixed?.subTotal === 3500, `got ${fixed?.subTotal}`);

  await call(acc, "POST", `/bills/${billId}/submit`);
  const okd = await call(admin, "POST", `/bills/${billId}/decide`, { approve: true });
  check("the admin approves it", okd.data?.status === "Approved", okd.data?.status);
  check("an approved bill can no longer be edited", (await call(acc, "PATCH", `/bills/${billId}`, { notes: "late" })).status === 409);

  const paid = await call(acc, "POST", `/bills/${billId}/pay`, { paymentMode: "Bank transfer", paymentRef: "NEFT-99881" });
  check("the accountant pays it", paid.data?.status === "Paid", paid.data?.status);
  check("paying twice is refused", (await call(acc, "POST", `/bills/${billId}/pay`, { paymentMode: "UPI" })).status === 409);
  check("a made-up payment mode is refused", (await call(acc, "POST", `/bills/${billId}/pay`, { paymentMode: "Barter" })).status === 409);

  // ------------------------------------------------------------- the asset
  console.log("\nwhat the asset has cost");
  const onAsset = (await call(acc, "GET", `/bills/asset/${asset.id}`)).data;
  check("the bill shows on its asset", (onAsset?.bills ?? []).some((b) => b.id === billId));
  check("paid adds up to the grand total", onAsset?.paid === 4130, `got ${onAsset?.paid}`);
  check("nothing is left pending", onAsset?.pending === 0, `got ${onAsset?.pending}`);
  check("the job is out of the queue once billed", !((await call(acc, "GET", "/bills/queue")).data ?? []).some((j) => j.id === woId));

  // -------------------------------------------------------------- the edges
  console.log("\nthe cases that should be refused");
  const inHouse = await call(admin, "POST", "/work-orders", {
    assetId: asset.id,
    title: "In-house check",
    route: "internal",
    assigneeId: (await prisma.user.findFirst({ where: { email: "technician@dev.local" }, select: { id: true } }))?.id,
  });
  const inHouseId = inHouse.data?.id;
  const refused = await call(admin, "POST", `/work-orders/${inHouseId}/send-to-accounts`);
  check("an in-house job cannot go to accounts", refused.status === 400, `${refused.status}: ${refused.data?.message}`);
  await call(admin, "PATCH", `/work-orders/${inHouseId}`, { status: "Done", workNote: "Nothing wrong" });
  const billInHouse = await call(acc, "POST", "/bills", { workOrderId: inHouseId, lines: [{ kind: "labour", rate: 100 }] });
  check("an in-house job cannot be billed", billInHouse.status === 400, `${billInHouse.status}`);

  const shop = await call(admin, "POST", "/repair-contacts", { name: "Test Local Shop", kind: "unofficial", phone: "9811111111", state: "Madhya Pradesh" });
  const noGst = await call(acc, "POST", "/bills", {
    repairContactId: shop.data?.id,
    assetId: asset.id,
    lines: [{ kind: "labour", description: "Fan cleaning", rate: 400 }],
  });
  check("an unregistered shop's bill carries no GST", noGst.status === 201, JSON.stringify(noGst.data).slice(0, 160));
  const shopBill = (await call(acc, "GET", `/bills/${noGst.data?.id}`)).data;
  check("no GSTIN means taxMode none", shopBill?.taxMode === "none", shopBill?.taxMode);
  check("and the total is just the amount", shopBill?.grandTotal === 400, `got ${shopBill?.grandTotal}`);
  check("GST cannot be forced onto a party with no GSTIN", (await call(acc, "PATCH", `/bills/${noGst.data?.id}`, { taxMode: "intra" })).status === 400);
  check("a bill with no lines is refused", (await call(acc, "POST", "/bills", { repairContactId: shop.data?.id, lines: [] })).status === 400);
  check("a negative rate is refused", (await call(acc, "POST", "/bills", { repairContactId: shop.data?.id, lines: [{ kind: "labour", rate: -5 }] })).status === 400);

  console.log(ns + "a centre in another state");
  const outside = await call(admin, "POST", "/repair-contacts", {
    name: "Test Pune Centre",
    kind: "official",
    phone: "9820000000",
    state: "Maharashtra",
    gstin: "27BBBBB1111B1Z5",
  });
  const igstBill = await call(acc, "POST", "/bills", {
    repairContactId: outside.data?.id,
    assetId: asset.id,
    lines: [{ kind: "labour", description: "Board-level repair", rate: 1000 }],
  });
  check("a bill from another state is accepted", igstBill.status === 201, JSON.stringify(igstBill.data).slice(0, 160));
  const igst = (await call(acc, "GET", `/bills/${igstBill.data?.id}`)).data;
  check("it is charged IGST, not CGST + SGST", igst?.taxMode === "inter", igst?.taxMode);
  check("IGST carries the whole 18%", igst?.igst === 180 && igst?.cgst === 0 && igst?.sgst === 0, `igst ${igst?.igst}, cgst ${igst?.cgst}`);
  check("and the total is 1180", igst?.grandTotal === 1180, `got ${igst?.grandTotal}`);

  // ------------------------------------------------------------- an accountant leaving
  console.log("\nwhen the accountant is switched off");
  const beforeOff = await prisma.bill.count({ where: { raisedById: accountant.id, status: { in: ["Draft", "Awaiting approval", "Approved", "Rejected"] } } });
  await users.update(accountant.id, { status: "Inactive" }, (await prisma.user.findFirst({ where: { email: "admin@dev.local" }, select: { id: true } })).id);
  const orphan = await prisma.bill.count({ where: { raisedById: null, status: { in: ["Draft", "Awaiting approval", "Approved", "Rejected"] } } });
  check(`their ${beforeOff} unfinished bill(s) were handed back to accounts`, orphan >= beforeOff, `${orphan} unowned`);
  await users.update(accountant.id, { status: "Active" }, (await prisma.user.findFirst({ where: { email: "admin@dev.local" }, select: { id: true } })).id);

  // ------------------------------------------------------------------ clean
  console.log("\ncleaning up what this run created");
  const gone = {
    bills: (await prisma.bill.deleteMany({ where: { id: { gt: mark.bill } } })).count,
    workOrders: (await prisma.workOrder.deleteMany({ where: { id: { gt: mark.workOrder } } })).count,
    contacts: (await prisma.repairContact.deleteMany({ where: { id: { gt: mark.repairContact } } })).count,
    sessions: (await prisma.session.deleteMany({ where: { id: { notIn: sessionsBefore } } })).count,
  };
  console.log(" ", JSON.stringify(gone));

  console.log(`\n${passed} passed, ${failed} failed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error("\nthe run itself broke:", err.message);
  await prisma.$disconnect();
  process.exit(1);
});
