/**
 * Bundle the report engine's Node CLI into one self-contained file (no node_modules at run time).
 *
 *   bun run build:report-render [-- --out <dir>]
 *
 * Writes <dir>/report-render.mjs (default dir: build-report-render/) plus <dir>/fonts/sarabun/
 * (the CLI looks there by default) and <dir>/report-render.sha256. micro-report vendors that dir
 * as report-render/ at its repo root (see docs/superpowers/specs/2026-11-30-report-designer-in-tree-design.md 5.3).
 */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outFlag = process.argv.indexOf("--out");
const outDir = resolve(outFlag >= 0 ? process.argv[outFlag + 1] : join(root, "build-report-render"));
mkdirSync(outDir, { recursive: true });

const result = await Bun.build({
  entrypoints: [join(root, "src/plugins/reporting/carmenReportDesigner/cli/report-render.ts")],
  target: "node",
  format: "esm",
  minify: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
if (result.outputs.length !== 1) {
  console.error(`expected one bundle, got ${result.outputs.length}`);
  process.exit(1);
}
const code = "#!/usr/bin/env node\n" + (await result.outputs[0].text());
const file = join(outDir, "report-render.mjs");
writeFileSync(file, code, { mode: 0o755 });
cpSync(join(root, "public/report-designer/fonts"), join(outDir, "fonts"), { recursive: true });
const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
writeFileSync(join(outDir, "report-render.sha256"), `${sha}  report-render.mjs\n`);
console.log(`${file} (${(code.length / 1024).toFixed(0)} KiB) sha256 ${sha}`);
