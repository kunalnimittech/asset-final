














import { env } from "../src/config/env.js";

const host = new URL(env.databaseUrl.replace(/^postgres(ql)?:/, "http:")).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Refusing: DATABASE_URL points at "${host}", not this machine. dev:seed only runs against the local Docker database.`);
  process.exit(1);
}

const { prisma } = await import("../src/lib/prisma-client.js");
const users = await import("../src/modules/users/user.service.js");
const requests = await import("../src/modules/requests/request.service.js");
const { addDemo, removeDemo } = await import("./seed-demo.js");
const { TAG, bump, flushLocalCache } = await import("../src/lib/cache.js");

export const PASSWORD = "password123";
const FRESH = process.argv.includes("--fresh");

const ACCOUNTS = [
  ["Asha Admin", "admin@dev.local", "admin", null],
  ["Manoj Manager", "manager@dev.local", "manager", null],
  ["Esha Employee", "esha@dev.local", "employee", "manager@dev.local"],
  ["Ravi Employee", "ravi@dev.local", "employee", "manager@dev.local"],
  ["Priya Procurer", "procurer@dev.local", "procurer", null],
  ["Tara Technician", "technician@dev.local", "technician", null],
  ["Arjun Asset Manager", "assets@dev.local", "asset_manager", null],
  ["Nita Accountant", "accounts@dev.local", "accountant", null],
  ["Vikram Vendor", "vendor@dev.local", "vendor", null],
];

async function reset() {
  await removeDemo();
  await prisma.$transaction([
    prisma.assetRequest.deleteMany({}),
    prisma.licenseSeat.deleteMany({}),
    prisma.license.deleteMany({}),
    prisma.asset.deleteMany({}),
    prisma.session.deleteMany({}),
    prisma.account.deleteMany({}),
    prisma.verification.deleteMany({}),
    prisma.user.deleteMany({}),
  ]);
  for (const t of ["asset_request", "request_item", "request_timeline", "license", "license_seat", "asset", "asset_history"]) {
    await prisma.$executeRawUnsafe(`ALTER SEQUENCE "${t}_id_seq" RESTART WITH 1`);
  }
  
  await flushLocalCache();
  console.log("Local data and local Redis wiped (catalog and roles kept).");
}

async function seed() {
  
  const byEmail = {};
  for (const [name, email, role, reportsTo] of ACCOUNTS) {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    byEmail[email] = existing ?? (await users.create({ name, email, password: PASSWORD, role, reportingToId: reportsTo ? byEmail[reportsTo].id : null }));
  }
  console.log(`Accounts ready: ${ACCOUNTS.length} (password for all: ${PASSWORD})`);

  
  await addDemo();

  if (FRESH) {
    
    
    await prisma.$transaction([
      prisma.assetHistory.deleteMany({}),
      prisma.licenseSeat.deleteMany({}),
      prisma.asset.updateMany({ data: { status: "In stock", assignedToId: null, assignedOn: null, requestItemId: null } }),
    ]);
    const assets = await prisma.asset.findMany({ select: { id: true, createdAt: true } });
    await prisma.assetHistory.createMany({ data: assets.map((a) => ({ assetId: a.id, event: "Added to stock", eventTime: a.createdAt })) });
    await bump(TAG.USERS, TAG.REQUESTS, TAG.INVENTORY);
    console.log(`Fresh start: ${assets.length} assets in stock, all licence seats free, no requests.`);
    return;
  }

  
  
  if ((await prisma.assetRequest.count()) === 0) {
    const product = (name) => prisma.product.findFirstOrThrow({ where: { productName: name }, select: { id: true } });
    const as = (email, role) => ({ id: byEmail[email].id, role });
    const esha = as("esha@dev.local", "employee");
    const ravi = as("ravi@dev.local", "employee");
    const admin = as("admin@dev.local", "admin");
    const manoj = as("manager@dev.local", "manager");
    const linesOf = async (id) => (await prisma.requestItem.findMany({ where: { requestId: id }, orderBy: { id: "asc" }, select: { id: true } })).map((l) => l.id);

    
    const r1 = await requests.create(esha, {
      items: [
        { productId: (await product("Latitude 5440")).id, quantity: 1 },
        { productId: (await product("MX Master 3S")).id, quantity: 1 },
      ],
      remarks: "Laptop for the new project",
    });
    await requests.route(r1.id, manoj.id, admin);
    for (const line of await linesOf(r1.id)) await requests.assignFromStock(line, manoj);

    
    const r2 = await requests.create(esha, { items: [{ productId: (await product("Professional")).id, quantity: 1 }], remarks: "Figma for UI work" });
    await requests.route(r2.id, manoj.id, admin);

    
    const r3 = await requests.create(ravi, { items: [{ productId: (await product("Creative Cloud All Apps")).id, quantity: 1 }], remarks: "Video edits for the launch" });
    await requests.route(r3.id, manoj.id, admin);
    await requests.askForStock((await linesOf(r3.id))[0], "No free Creative Cloud seats. Please buy one more for Ravi.", manoj);

    
    const r4 = await requests.create(ravi, { items: [{ productId: (await product("iPhone 15")).id, quantity: 2 }], remarks: "Test devices for the app" });
    await requests.route(r4.id, manoj.id, admin);
    const [phones] = await linesOf(r4.id);
    await requests.assignFromStock(phones, manoj);
    await requests.askForStock(phones, "Only one iPhone 15 in stock. Need one more.", manoj);

    
    await requests.create(ravi, { items: [{ productId: (await product("Workplace Pro")).id, quantity: 1 }], remarks: "Client calls" });

    console.log("Added 5 requests: 1 fulfilled, 1 with Manoj, 2 waiting on the asset manager, 1 waiting for the admin.");
  }

  await bump(TAG.USERS, TAG.REQUESTS, TAG.INVENTORY);
}

try {
  if (process.argv.includes("--reset") || FRESH) await reset();
  await seed();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  process.exit();
}
