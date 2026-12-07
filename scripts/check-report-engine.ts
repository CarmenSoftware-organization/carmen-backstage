/**
 * Compare the report engine's pagination against the frozen goldens.
 *
 *   bun run check:report-engine [name...]
 *   bun run check:report-engine --update <name...>   write golden/<name>.json for the named fixtures only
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
 *
 * Stored XML omits every attribute equal to its default, so the defaults are frozen in
 * xml/defaults.frozen.json and the live table must match it. Change a default on purpose with
 * `bun run check:report-engine --update-defaults` (and bump the dialect if stored templates must
 * keep their look).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withRenderClock } from "../src/plugins/reporting/carmenReportDesigner/engine/clock";
import { catalogMismatch } from "../src/plugins/reporting/carmenReportDesigner/utils/formulaCatalog";
import { defaultsSnapshot } from "../src/plugins/reporting/carmenReportDesigner/engine/xml/defaults";
import {
  normalizeReport, parseReportContent, parseReportXml, ReportXmlError, serializeReportXml,
} from "../src/plugins/reporting/carmenReportDesigner/engine/xml";

const NOW = "2026-01-15T03:04:05Z";
const TIME_ZONE = "Asia/Bangkok";
const EPSILON = 1e-9;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "src/plugins/reporting/carmenReportDesigner/engine/fixtures");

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

const args = process.argv.slice(2);
const frozenPath = join(root, "src/plugins/reporting/carmenReportDesigner/engine/xml/defaults.frozen.json");
if (args.includes("--update-defaults")) {
  writeFileSync(frozenPath, JSON.stringify(defaultsSnapshot(), null, 2) + "\n");
  console.log(`wrote ${frozenPath}`);
  process.exit(0);
}
const updateIdx = args.indexOf("--update");
const requested = updateIdx >= 0 ? args.slice(updateIdx + 1) : args;
if (updateIdx >= 0) {
  if (requested.length === 0) {
    console.log("--update needs at least one fixture name");
    process.exit(1);
  }
  const { paginateReport } = await import("../src/plugins/reporting/carmenReportDesigner/engine/paginate");
  for (const name of requested) {
    const report = JSON.parse(readFileSync(join(fixtures, `${name}.report.json`), "utf8"));
    const dataFile = join(fixtures, `${name}.data.json`);
    const data = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, "utf8")) : {};
    const rendered = withRenderClock({ now: NOW, timeZone: TIME_ZONE }, () => paginateReport(report, data));
    const out = join(fixtures, "golden", `${name}.json`);
    writeFileSync(out, JSON.stringify(JSON.parse(JSON.stringify(rendered)), null, 2) + "\n");
    console.log(`wrote ${out}`);
  }
  process.exit(0);
}
const names = readdirSync(fixtures)
  .filter((f) => f.endsWith(".report.json"))
  .map((f) => f.slice(0, -".report.json".length))
  .filter((n) => requested.length === 0 || requested.includes(n))
  .sort();

const { paginateReport } = await import("../src/plugins/reporting/carmenReportDesigner/engine/paginate");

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

// Characters XML 1.0 cannot carry are dropped on write; the document must still parse (Go's
// encoding/xml would reject it otherwise) and the text must lack them. Both sides refuse them raw.
{
  const probe = JSON.parse(readFileSync(join(fixtures, "xml-escaping.report.json"), "utf8"));
  let patched = false;
  const walk = (v: unknown): void => {
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (!patched && typeof o.content === "string" && o.type === "text") {
      o.content = "a\u000Bb\uD800c\uFFFEd\u{1F600}e";
      patched = true;
      return;
    }
    for (const k of Object.keys(o)) walk(o[k]);
  };
  walk(probe);
  try {
    if (!patched) throw new Error("no text element in xml-escaping fixture");
    const xml = serializeReportXml(probe);
    const back = JSON.stringify(parseReportXml(xml));
    if (back.includes("\\u000b") || back.includes("\\ud800") || back.includes("\\ufffe")) throw new Error("illegal character survived");
    if (!back.includes("abcd\u{1F600}e")) throw new Error(`expected text "abcd😀e" in ${back.slice(0, 120)}`);
    console.log("PASS xml illegal characters dropped");
  } catch (e) {
    failed++;
    console.log(`FAIL xml illegal characters: ${e instanceof Error ? e.message : String(e)}`);
  }
  for (const [label, raw] of [
    ["raw U+000B", "<CarmenReport><Page>\u000B</Page></CarmenReport>"],
    ["&#11; reference", "<CarmenReport name=\"a&#11;b\"/>"],
  ] as const) {
    try {
      parseReportXml(raw);
      failed++;
      console.log(`FAIL negative ${label}: did not throw`);
    } catch (e) {
      if (e instanceof ReportXmlError && e.line > 0 && e.column > 0) console.log(`PASS negative ${label}`);
      else {
        failed++;
        console.log(`FAIL negative ${label}: got ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
}

// Frozen defaults: a changed default silently restyles every stored template that omits it.
{
  const live = JSON.stringify(defaultsSnapshot(), null, 2);
  const frozen = existsSync(frozenPath) ? JSON.stringify(JSON.parse(readFileSync(frozenPath, "utf8")), null, 2) : "";
  if (live === frozen) console.log("PASS element defaults frozen");
  else {
    failed++;
    console.log(
      "FAIL element defaults changed: stored CarmenReport XML omits defaults; bump the dialect or update defaults.frozen.json deliberately (bun run check:report-engine --update-defaults)",
    );
  }
}

// Formula function catalog (text-editor function list) must list exactly what the evaluator knows.
{
  const m = catalogMismatch();
  if (m.missing.length === 0 && m.extra.length === 0) console.log("PASS formula catalog in sync");
  else {
    failed++;
    console.log(`FAIL formula catalog: missing [${m.missing.join(", ")}] extra [${m.extra.join(", ")}]`);
  }
}

console.log(`${names.length} fixtures, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
