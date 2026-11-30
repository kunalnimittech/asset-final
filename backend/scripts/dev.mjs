// `npm run dev`: the API with auto-restart, plus a guard for the Prisma client.
//
// Prisma 7 writes the client as .ts only; scripts/compile-prisma-client.mjs
// turns it into the .js files Node runs. Anything that runs `prisma generate`
// by itself (the Prisma VS Code extension, `npx prisma generate`,
// `prisma migrate dev`) wipes those .js files and the server crashes with
// "Cannot find module .../generated/prisma/internal/class.js".
//
// So this script watches generated/prisma for new .ts files and recompiles
// them right away. The server (node --watch) then restarts on the fresh .js.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, watch } from "node:fs";

const GENERATED = "generated/prisma";

function compile(reason) {
  const result = spawnSync(process.execPath, ["scripts/compile-prisma-client.mjs"], { stdio: "inherit" });
  if (result.status === 0) console.log(`[dev] Prisma client compiled (${reason})`);
  else console.error("[dev] Prisma client compile failed — run `npm run db:generate`");
}

// Start from a compiled client, generating it first if it isn't there at all.
if (!existsSync(`${GENERATED}/client.ts`)) {
  spawnSync("npx", ["prisma", "generate"], { stdio: "inherit", shell: true });
}
compile("start");

// Recompile when Prisma rewrites its .ts files. Generate writes many files at
// once, so wait until it has been quiet for a moment.
let timer = null;
watch(GENERATED, { recursive: true }, (_event, file) => {
  if (!file || !file.endsWith(".ts")) return; // our own .js output doesn't count
  clearTimeout(timer);
  timer = setTimeout(() => compile("prisma generate ran"), 400);
});

const server = spawn(
  process.execPath,
  // .env too: switching databases or Redis restarts the server, instead of it
  // quietly running on the old settings until someone restarts it by hand.
  ["--watch-path=src", "--watch-path=generated", "--watch-path=.env", "src/server.js"],
  { stdio: "inherit" },
);
server.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
