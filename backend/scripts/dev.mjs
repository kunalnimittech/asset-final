









import { spawn, spawnSync } from "node:child_process";
import { existsSync, watch } from "node:fs";

const GENERATED = "generated/prisma";

function compile(reason) {
  const result = spawnSync(process.execPath, ["scripts/compile-prisma-client.mjs"], { stdio: "inherit" });
  if (result.status === 0) console.log(`[dev] Prisma client compiled (${reason})`);
  else console.error("[dev] Prisma client compile failed — run `npm run db:generate`");
}


if (!existsSync(`${GENERATED}/client.ts`)) {
  spawnSync("npx", ["prisma", "generate"], { stdio: "inherit", shell: true });
}
compile("start");



let timer = null;
watch(GENERATED, { recursive: true }, (_event, file) => {
  if (!file || !file.endsWith(".ts")) return; 
  clearTimeout(timer);
  timer = setTimeout(() => compile("prisma generate ran"), 400);
});

const server = spawn(
  process.execPath,
  
  
  ["--watch-path=src", "--watch-path=generated", "--watch-path=.env", "src/server.js"],
  { stdio: "inherit" },
);
server.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
