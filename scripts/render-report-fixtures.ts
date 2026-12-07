/**
 * Render every engine fixture to PDF with the pure-TS writer (src/plugins/reporting/carmenReportDesigner/engine/pdf).
 *
 *   bun scripts/render-report-fixtures.ts <outDir> [name...]
 *
 * For each fixtures/*.report.json (+ the matching .data.json) the report is paginated with the
 * render clock frozen to 2026-01-15T03:04:05Z / Asia/Bangkok, Sarabun is read from
 * public/report-designer/fonts/sarabun, images come from data: URIs or files next to the fixture
 * (http(s) sources are skipped), and <outDir>/<name>.pdf is written. Each PDF is checked: it starts
 * with %PDF- and has the golden's totalPages pages.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { withRenderClock } from "../src/plugins/reporting/carmenReportDesigner/engine/clock";
import { paginateReport } from "../src/plugins/reporting/carmenReportDesigner/engine/paginate";
import { imageSources, renderPdf } from "../src/plugins/reporting/carmenReportDesigner/engine/pdf";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "src/plugins/reporting/carmenReportDesigner/engine/fixtures");
const fontDir = join(root, "public/report-designer/fonts/sarabun");

const outDir = process.argv[2];
if (!outDir) {
  console.error("usage: bun scripts/render-report-fixtures.ts <outDir> [name...]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const only = process.argv.slice(3);

const font = (f: string) => new Uint8Array(readFileSync(join(fontDir, f)));
const fonts = {
  regular: font("Sarabun-Regular.ttf"),
  bold: font("Sarabun-Bold.ttf"),
  italic: font("Sarabun-Italic.ttf"),
  boldItalic: font("Sarabun-BoldItalic.ttf"),
};

function loadImage(src: string): Uint8Array | null {
  const m = /^data:[^;,]*(;base64)?,(.*)$/s.exec(src);
  if (m) return new Uint8Array(m[1] ? Buffer.from(m[2], "base64") : Buffer.from(decodeURIComponent(m[2])));
  if (/^(https?:|blob:)/i.test(src)) return null;
  const file = resolve(fixtures, src);
  return existsSync(file) ? new Uint8Array(readFileSync(file)) : null;
}

const names = readdirSync(fixtures)
  .filter((f) => f.endsWith(".report.json"))
  .map((f) => f.replace(/\.report\.json$/, ""))
  .filter((n) => only.length === 0 || only.includes(n))
  .sort();

let failed = 0;
for (const name of names) {
  try {
    const report = JSON.parse(readFileSync(join(fixtures, `${name}.report.json`), "utf8"));
    const dataFile = join(fixtures, `${name}.data.json`);
    const data = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, "utf8")) : {};
    const golden = JSON.parse(readFileSync(join(fixtures, "golden", `${name}.json`), "utf8")) as { totalPages: number };

    const rendered = withRenderClock({ now: "2026-01-15T03:04:05Z", timeZone: "Asia/Bangkok" }, () => paginateReport(report, data));
    const images = new Map<string, Uint8Array>();
    for (const src of imageSources(report, rendered)) {
      const bytes = loadImage(src);
      if (bytes) images.set(src, bytes);
    }
    const t0 = performance.now();
    const pdf = renderPdf(report, rendered, { fonts, images, locale: "en" });
    const ms = Math.round(performance.now() - t0);
    writeFileSync(join(outDir, `${name}.pdf`), pdf);

    const text = Buffer.from(pdf).toString("latin1");
    const pages = (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    const problems: string[] = [];
    if (!text.startsWith("%PDF-")) problems.push("missing %PDF- header");
    if (pages !== golden.totalPages) problems.push(`pages ${pages} != golden ${golden.totalPages}`);
    if (rendered.totalPages !== golden.totalPages) problems.push(`paginated ${rendered.totalPages} != golden ${golden.totalPages}`);
    console.log(`${problems.length ? "FAIL" : "ok  "} ${name.padEnd(16)} ${String(pages).padStart(3)} pages ${String(pdf.length).padStart(8)} bytes ${ms} ms${problems.length ? "  " + problems.join("; ") : ""}`);
    if (problems.length) failed++;
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
  }
}
console.log(`${names.length - failed}/${names.length} fixtures rendered`);
process.exit(failed ? 1 : 0);
