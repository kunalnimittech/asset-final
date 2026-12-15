








import { build } from "esbuild";
import { existsSync } from "node:fs";

const dir = "generated/prisma";
if (!existsSync(dir)) {
  console.error(`[compile-prisma-client] ${dir} not found — run "prisma generate" first.`);
  process.exit(1);
}

await build({
  entryPoints: [`${dir}/**/*.ts`],
  outdir: dir,
  outbase: dir,
  bundle: false,
  format: "esm",
  platform: "node",
  target: "node20",
  logLevel: "warning",
});

console.log("[compile-prisma-client] generated/prisma compiled to JavaScript");
