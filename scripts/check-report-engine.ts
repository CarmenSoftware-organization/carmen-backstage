/**
 * Compare the report engine's pagination against the frozen goldens.
 *
 *   bun run check:report-engine [name...]
 *
 * fixtures/golden/*.json were frozen from the TypeScript renderer at carmen-report-designer@97e04ad
 * (and the Rust engine was held to them by golden_check), so they are the contract for page
 * breaks, band order and element positions. Same rules as golden_check: "now" frozen to
 * 2026-01-15T03:04:05Z, time zone Asia/Bangkok, numbers equal within 1e-9, a missing key differs
 * from null. Exits non-zero on any failure.
 *
 * Every fixture is also pushed through the CarmenReport XML dialect (serialize -> parse): the
 * normalized report must survive unchanged and paginate to the same golden, and legacy JSON content
 * must parse to the normalized report. Two malformed inputs must throw ReportXmlError with a position.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withRenderClock } from "../src/carmenReportDesigner/engine/clock";
import {
  normalizeReport, parseReportContent, parseReportXml, ReportXmlError, serializeReportXml,
} from "../src/carmenReportDesigner/engine/xml";

const NOW = "2026-01-15T03:04:05Z";
const TIME_ZONE = "Asia/Bangkok";
const EPSILON = 1e-9;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "src/carmenReportDesigner/engine/fixtures");

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function firstDiff(expected: Json, actual: Json, path: string): string | null {
  if (typeof expected === "number" && typeof actual === "number") {
    return Math.abs(expected - actual) >= EPSILON ? `${path} (expected ${expected}, got ${actual})` : null;
  }
  if (Array.isArray(expected) && Array.isArray(actual)) {
    for (let i = 0; i < Math.min(expected.length, actual.length); i++) {
      const d = firstDiff(expected[i], actual[i], `${path}[${i}]`);
      if (d) return d;
    }
    return expected.length !== actual.length ? `${path} (array length ${expected.length} vs ${actual.length})` : null;
  }
  if (expected && actual && typeof expected === "object" && typeof actual === "object" && !Array.isArray(expected) && !Array.isArray(actual)) {
    for (const k of Object.keys(expected)) {
      if (!(k in actual)) return `${path}.${k} (missing in actual)`;
      const d = firstDiff(expected[k], actual[k], `${path}.${k}`);
      if (d) return d;
    }
    const extra = Object.keys(actual).find((k) => !(k in expected));
    return extra ? `${path}.${extra} (unexpected in actual)` : null;
  }
  if (JSON.stringify(expected) === JSON.stringify(actual)) return null;
  const brief = (v: Json) => {
    const s = JSON.stringify(v) ?? "undefined";
    return s.length > 60 ? `${s.slice(0, 60)}...` : s;
  };
  return `${path} (expected ${brief(expected)}, got ${brief(actual)})`;
}

const requested = process.argv.slice(2);
const names = readdirSync(fixtures)
  .filter((f) => f.endsWith(".report.json"))
  .map((f) => f.slice(0, -".report.json".length))
  .filter((n) => requested.length === 0 || requested.includes(n))
  .sort();

const { paginateReport } = await import("../src/carmenReportDesigner/engine/paginate");

let failed = 0;
for (const name of names) {
  try {
    const report = JSON.parse(readFileSync(join(fixtures, `${name}.report.json`), "utf8"));
    const dataFile = join(fixtures, `${name}.data.json`);
    // paginateReport writes report variables into the data rows it is given, so every run gets a fresh copy
    const loadData = (): Record<string, unknown[]> => (existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, "utf8")) : {});
    const golden = JSON.parse(readFileSync(join(fixtures, "golden", `${name}.json`), "utf8"));
    const rendered = withRenderClock({ now: NOW, timeZone: TIME_ZONE }, () => paginateReport(report, loadData()));
    // round-trip through JSON so undefined keys vanish exactly as in the frozen files
    const diff = firstDiff(golden, JSON.parse(JSON.stringify(rendered)), "$");
    if (diff) {
      failed++;
      console.log(`FAIL ${name}: first difference at ${diff}`);
    } else {
      console.log(`PASS ${name}`);
    }

    const xml = serializeReportXml(report);
    const reparsed = parseReportXml(xml);
    const rtDiff = firstDiff(normalizeReport(report), reparsed, "$");
    if (rtDiff) {
      failed++;
      console.log(`FAIL ${name} (xml round-trip): first difference at ${rtDiff}`);
    } else {
      console.log(`PASS ${name} (xml round-trip)`);
    }
    const xmlRendered = withRenderClock({ now: NOW, timeZone: TIME_ZONE }, () => paginateReport(reparsed, loadData()));
    const xmlDiff = firstDiff(golden, JSON.parse(JSON.stringify(xmlRendered)), "$");
    if (xmlDiff) {
      failed++;
      console.log(`FAIL ${name} (xml golden): first difference at ${xmlDiff}`);
    } else {
      console.log(`PASS ${name} (xml golden)`);
    }
    const legacyDiff = firstDiff(normalizeReport(report), parseReportContent(JSON.stringify(report)), "$");
    if (legacyDiff) {
      failed++;
      console.log(`FAIL ${name} (legacy json): first difference at ${legacyDiff}`);
    } else {
      console.log(`PASS ${name} (legacy json)`);
    }
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e instanceof Error ? e.stack : String(e)}`);
  }
}

const negatives: Array<[string, () => unknown]> = [
  ["mismatched tags", () => parseReportXml("<CarmenReport><Band></CarmenReport>")],
  ["foreign root", () => parseReportContent('<Report ScriptLanguage="CSharp"/>')],
];
for (const [label, run] of negatives) {
  try {
    run();
    failed++;
    console.log(`FAIL negative ${label}: did not throw`);
  } catch (e) {
    if (e instanceof ReportXmlError && e.line > 0 && e.column > 0) {
      console.log(`PASS negative ${label}`);
    } else {
      failed++;
      console.log(`FAIL negative ${label}: expected ReportXmlError with line/column, got ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

console.log(`${names.length} fixtures, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
