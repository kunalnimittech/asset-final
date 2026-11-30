// LOCAL DEVELOPMENT ONLY: one test account per role, plus demo licences,
// hardware and a few requests, so every role's dashboard has something in it.
//
//   npm run dev:seed            add (skips anything already there)
//   npm run dev:seed -- --reset wipe the local database's data (keeps the
//                               catalog and roles) and seed again
//
// Refuses to run unless DATABASE_URL points at this machine (localhost), so it
// can never write test accounts into production.
//
// The same accounts are listed on the login page in development
// (frontend/src/features/auth/DevLogins.jsx). Keep the two lists in sync.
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
const { invalidate, keys } = await import("../src/lib/cache.js");

export const PASSWORD = "password123";
// [name, email, role, reports to (email)]
const ACCOUNTS = [
  ["Asha Admin", "admin@dev.local", "admin", null],
  ["Manoj Manager", "manager@dev.local", "employee", null],
  ["Esha Employee", "esha@dev.local", "employee", "manager@dev.local"],
  ["Ravi Employee", "ravi@dev.local", "employee", "manager@dev.local"],
  ["Priya Procurer", "procurer@dev.local", "procurer", null],
  ["Tara Technician", "technician@dev.local", "technician", null],
  ["Arjun Asset Manager", "assets@dev.local", "asset_manager", null],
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
  for (const t of ["asset_request", "request_item", "request_timeline", "license", "license_seat", "asset"]) {
    await prisma.$executeRawUnsafe(`ALTER SEQUENCE "${t}_id_seq" RESTART WITH 1`);
  }
  console.log("Local data wiped (catalog and roles kept).");
}

async function seed() {
  // Accounts (managers first, so "reports to" can point at them)
  const byEmail = {};
  for (const [name, email, role, reportsTo] of ACCOUNTS) {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    byEmail[email] = existing ?? (await users.create({ name, email, password: PASSWORD, role, reportingToId: reportsTo ? byEmail[reportsTo].id : null }));
  }
  console.log(`Accounts ready: ${ACCOUNTS.length} (password for all: ${PASSWORD})`);

  // Licences, hardware, seat/laptop assignments
  await addDemo();

  // A few requests so dashboards and lists aren't empty
  if ((await prisma.assetRequest.count()) === 0) {
    const product = (name) => prisma.product.findFirstOrThrow({ where: { productName: name }, select: { id: true } });
    const esha = { id: byEmail["esha@dev.local"].id, role: "employee" };
    const ravi = { id: byEmail["ravi@dev.local"].id, role: "employee" };
    await requests.create(esha, {
      items: [
        { productId: (await product("Latitude 5440")).id, quantity: 1 },
        { productId: (await product("MX Master 3S")).id, quantity: 1 },
      ],
      remarks: "Laptop for the new project",
    });
    await requests.create(esha, { items: [{ productId: (await product("Professional")).id, quantity: 1 }], remarks: "Figma for UI work" });
    await requests.create(ravi, { items: [{ productId: (await product("Workplace Pro")).id, quantity: 1 }], remarks: "Client calls" });
    console.log("Added 3 requests (Esha x2, Ravi x1).");
  }

  await invalidate(keys.users(), keys.allRequests(), keys.licenses(), keys.allHardware());
}

try {
  if (process.argv.includes("--reset")) await reset();
  await seed();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
  process.exit();
}
