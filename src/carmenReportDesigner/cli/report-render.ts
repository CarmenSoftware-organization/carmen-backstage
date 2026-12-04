/**
 * report-render: render a report (CarmenReport XML or legacy JSON) + data JSON to a PDF or an Excel workbook with the report engine (Node).
 *
 * Drop-in replacement for the Rust binary of the same name that micro-report runs
 * (service/render/designer_renderer.go): same arguments, same exit status (0 = PDF written,
 * 1 = error on stderr). Bundled into one file by `bun run build:report-render`.
 *
 *   report-render <report.xml|report.json> <data.json> -o <out.pdf|out.xlsx> [--format pdf|xlsx] [--params p.json] [--fonts DIR]
 *     (--fonts DIR: a fonts root holding <family>/ dirs such as sarabun/, or a dir with Sarabun-*.ttf only)
 *     [--now RFC3339] [--tz IANA] [--locale en|th] [--allow-image-host HOST]...
 *     [--max-remote-images N] [--fetch-budget-secs N] [--max-image-bytes N] [--max-total-image-bytes N]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";
import type { Report } from "../types";
import { getT, setCurrentLocale, type Locale } from "../i18n/locale";
import { parseReportContent, ReportXmlError } from "../engine/xml";
import { paginateReport } from "../engine/paginate";
import { subreportIds, takeSubreports } from "../engine/subreports";
import { withRenderClock } from "../engine/clock";
import { imageSources, renderPdf, type FontSet } from "../engine/pdf";
import { FONT_FAMILIES, fontFileName, usedFamilies, type FontFamilyDef, type FontStyleKey } from "../engine/fontFamilies";
import { pagesToDataTable, pagesToLayoutGrid } from "../utils/exportGrid";
// writeWorkbook is DOM-free (exceljs only); the no-restricted-imports rule bans lib/ wholesale
// eslint-disable-next-line no-restricted-imports
import { addDataSheet, addLayoutSheet } from "../lib/export/writeWorkbook";
import { decodeDataUri, fetchHttp, redact, type FetchPolicy } from "./imagePolicy";

interface Args {
  report: string;
  data: string;
  output: string;
  format: "pdf" | "xlsx";
  params?: string;
  fonts?: string;
  now?: string;
  tz?: string;
  locale?: Locale;
  allowImageHost: string[];
  maxRemoteImages: number;
  fetchBudgetSecs: number;
  maxImageBytes: number;
  maxTotalImageBytes: number;
}

const USAGE =
  "usage: report-render <report.xml|report.json> <data.json> -o <out.pdf|out.xlsx> [--format pdf|xlsx] [--params FILE] [--fonts DIR] [--now RFC3339] [--tz IANA] [--locale en|th] [--allow-image-host HOST]... [--max-remote-images N] [--fetch-budget-secs N] [--max-image-bytes N] [--max-total-image-bytes N]\n  data.json may hold \"__subreports\": { \"<reportId>\": { \"report\": \"<XML or JSON string>\", \"data\": { \"<sourceId>\": [rows] } } } for subreport child templates\n  --fonts DIR: a fonts root with one directory per family (sarabun/, noto-sans-thai/, ...), or a directory holding Sarabun-*.ttf directly (other families are then read from DIR/..)";

function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const a: Partial<Args> & { allowImageHost: string[] } = {
    format: "pdf",
    allowImageHost: [],
    maxRemoteImages: 20,
    fetchBudgetSecs: 30,
    maxImageBytes: 10 * 1024 * 1024,
    maxTotalImageBytes: 64 * 1024 * 1024,
  };
  const int = (flag: string, v: string) => {
    if (!/^\d+$/.test(v)) throw new Error(`invalid ${flag} ${JSON.stringify(v)} (expected a non-negative integer)`);
    return Number(v);
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const flag = eq > 0 ? arg.slice(0, eq) : arg;
    const value = () => {
      if (eq > 0) return arg.slice(eq + 1);
      const v = argv[++i];
      if (v === undefined) throw new Error(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case "-o":
      case "--output":
        a.output = value();
        break;
      case "--format": {
        const v = value();
        if (v !== "pdf" && v !== "xlsx") throw new Error(`invalid --format ${JSON.stringify(v)} (expected "pdf" or "xlsx")`);
        a.format = v;
        break;
      }
      case "--params":
        a.params = value();
        break;
      case "--fonts":
        a.fonts = value();
        break;
      case "--now":
        a.now = value();
        break;
      case "--tz":
        a.tz = value();
        break;
      case "--locale": {
        const v = value();
        if (v !== "en" && v !== "th") throw new Error(`invalid --locale ${JSON.stringify(v)} (expected "en" or "th")`);
        a.locale = v;
        break;
      }
      case "--allow-image-host":
        a.allowImageHost.push(value());
        break;
      case "--max-remote-images":
        a.maxRemoteImages = int(flag, value());
        break;
      case "--fetch-budget-secs":
        a.fetchBudgetSecs = int(flag, value());
        break;
      case "--max-image-bytes":
        a.maxImageBytes = int(flag, value());
        break;
      case "--max-total-image-bytes":
        a.maxTotalImageBytes = int(flag, value());
        break;
      case "-h":
      case "--help":
        process.stdout.write(`${USAGE}\n`);
        process.exit(0);
        break;
      default:
        if (arg.startsWith("-") && arg !== "-") throw new Error(`unknown option ${arg}\n${USAGE}`);
        positional.push(arg);
    }
  }
  if (positional.length !== 2) throw new Error(`expected <report.xml|report.json> <data.json>\n${USAGE}`);
  if (!a.output) throw new Error(`missing -o <out.pdf>\n${USAGE}`);
  return { ...a, report: positional[0], data: positional[1] } as Args;
}

function readJson(path: string, what: string): unknown {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    throw new Error(`cannot read ${what} file ${path}: ${(e as Error).message}`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${what} file ${path} is not valid JSON: ${(e as Error).message}`);
  }
}

function readReport(path: string): Report {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    throw new Error(`cannot read report file ${path}: ${(e as Error).message}`);
  }
  try {
    return parseReportContent(text);
  } catch (e) {
    // ReportXmlError's message already ends with "(line L, column C)".
    if (e instanceof ReportXmlError) throw new Error(`report file ${path} is not a valid designer report: ${e.message}`);
    throw e;
  }
}

const SARABUN = FONT_FAMILIES[0];
const SARABUN_REGULAR = fontFileName(SARABUN, "regular");

/** Where each family lives: `root/<dir>/` per family; `sarabunDir` is where Sarabun's files are. */
interface FontLayout {
  root: string;
  sarabunDir: string;
}

/**
 * Fonts root = a directory holding `sarabun/Sarabun-Regular.ttf`. The older layout (`DIR` holds
 * Sarabun's files directly, as micro-report's env does) keeps Sarabun in DIR and looks for the
 * other families under `DIR/..`.
 */
function layoutOf(dir: string): FontLayout | null {
  if (existsSync(join(dir, SARABUN.dir, SARABUN_REGULAR))) return { root: dir, sarabunDir: join(dir, SARABUN.dir) };
  if (existsSync(join(dir, SARABUN_REGULAR))) return { root: resolve(dir, ".."), sarabunDir: dir };
  return null;
}

/** `--fonts`, else `fonts/` next to this script, else `public/report-designer/fonts` under the cwd. */
function fontsLayout(explicit?: string): FontLayout {
  if (explicit) {
    const found = layoutOf(explicit);
    if (!found) {
      throw new Error(`Sarabun fonts not found in ${explicit}; pass --fonts <fonts root with sarabun/${SARABUN_REGULAR}> (or a directory holding ${SARABUN_REGULAR})`);
    }
    return found;
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [join(here, "fonts"), resolve("public/report-designer/fonts")];
  for (const d of candidates) {
    const found = layoutOf(d);
    if (found) return found;
  }
  throw new Error(`Sarabun fonts not found (looked in: ${candidates.join(", ")}); pass --fonts <fonts root with sarabun/${SARABUN_REGULAR}>`);
}

function readFamily(def: FontFamilyDef, dir: string): FontSet | null {
  const read = (style: FontStyleKey) => {
    try {
      return Uint8Array.from(readFileSync(join(dir, fontFileName(def, style))));
    } catch {
      return undefined;
    }
  };
  const regular = read("regular");
  if (!regular) return null;
  const set: FontSet = { regular };
  for (const style of def.styles) {
    if (style === "regular") continue;
    const bytes = read(style);
    if (bytes) set[style] = bytes;
  }
  return set;
}

function loadFonts(layout: FontLayout, families: string[]): { fonts: FontSet; families: Record<string, FontSet> } {
  const sarabun = readFamily(SARABUN, layout.sarabunDir);
  if (!sarabun) throw new Error(`missing font file ${join(layout.sarabunDir, SARABUN_REGULAR)}`);
  const out: Record<string, FontSet> = { [SARABUN.name]: sarabun };
  for (const def of FONT_FAMILIES) {
    if (def.name === SARABUN.name || !families.includes(def.name)) continue;
    const dir = join(layout.root, def.dir);
    const set = readFamily(def, dir);
    if (set) out[def.name] = set;
    else process.stderr.write(`warning: font family "${def.name}" not found in ${dir}; printing it with Sarabun\n`);
  }
  return { fonts: sarabun, families: out };
}

function systemTimeZone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz && tz !== "Etc/Unknown") return tz;
  process.stderr.write("warning: system time zone name unavailable, using UTC\n");
  return "UTC";
}

async function run(argv: string[]): Promise<void> {
  const args = parseArgs(argv);

  const report = readReport(args.report);
  if (!report || typeof report !== "object" || !Array.isArray((report as Report).dataSources)) {
    throw new Error(`report file ${args.report} is not a valid report: missing dataSources`);
  }
  const rawData = readJson(args.data, "data");
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    throw new Error(`data file ${args.data} must be { "<dataSourceId>": [rows...] }`);
  }
  const { rows: data, subreports } = takeSubreports(rawData as Record<string, unknown>, (m) =>
    process.stderr.write(`warning: ${m}\n`),
  );
  for (const id of subreportIds(report)) {
    if (!(id in subreports)) process.stderr.write(`warning: subreport "${id}" not provided; it prints empty\n`);
  }
  if (Object.values(data).some((v) => !Array.isArray(v))) {
    throw new Error(`data file ${args.data} must be { "<dataSourceId>": [rows...] }`);
  }
  let params: Record<string, string> = {};
  if (args.params !== undefined) {
    const raw = readJson(args.params, "params");
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.values(raw).some((v) => typeof v !== "string")) {
      throw new Error("params file must be a JSON object of string values");
    }
    params = raw as Record<string, string>;
  }

  const RFC3339 = /^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})$/;
  if (args.now !== undefined && (!RFC3339.test(args.now) || Number.isNaN(Date.parse(args.now)))) {
    throw new Error(`invalid --now ${JSON.stringify(args.now)} (expected RFC 3339, e.g. 2026-01-15T03:04:05Z)`);
  }
  const timeZone = args.tz ?? systemTimeZone();
  try {
    new Intl.DateTimeFormat("en", { timeZone });
  } catch {
    throw new Error(`unknown --tz ${JSON.stringify(timeZone)} (expected an IANA name, e.g. Asia/Bangkok)`);
  }

  // fonts are only read for the PDF
  const { fonts, families } =
    args.format === "pdf"
      ? loadFonts(fontsLayout(args.fonts), Array.from(new Set([...usedFamilies(report), ...Object.values(subreports).flatMap((s) => usedFamilies(s.report))])))
      : { fonts: {} as FontSet, families: {} as Record<string, FontSet> };
  setCurrentLocale(args.locale ?? "en");

  const clock = { now: args.now ?? new Date().toISOString(), timeZone };
  const rendered = withRenderClock(clock, () => paginateReport(report, data, params, subreports));

  if (args.format === "xlsx") {
    const wb = new ExcelJS.Workbook();
    const t = getT();
    addLayoutSheet(wb, t.menu.excelLayoutSheet, pagesToLayoutGrid(rendered.pages));
    addDataSheet(wb, t.menu.excelDataSheet, pagesToDataTable(rendered.pages));
    const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
    try {
      writeFileSync(args.output, xlsx);
    } catch (e) {
      throw new Error(`cannot write ${args.output}: ${(e as Error).message}`);
    }
    process.stderr.write(`${args.output}: ${rendered.totalPages} pages, ${xlsx.length} bytes\n`);
    return;
  }

  const policy: FetchPolicy = {
    allowedHosts: args.allowImageHost.map((h) => h.trim().replace(/\.$/, "").toLowerCase()),
    deadline: Date.now() + args.fetchBudgetSecs * 1000,
  };
  const images = new Map<string, Uint8Array>();
  let total = 0;
  let remote = 0;
  for (const src of imageSources(report, rendered)) {
    if (images.has(src)) continue;
    const lower = src.slice(0, 8).toLowerCase();
    const isRemote = lower.startsWith("http://") || lower.startsWith("https://");
    try {
      let bytes: Uint8Array;
      if (lower.startsWith("data:")) bytes = decodeDataUri(src, args.maxImageBytes);
      else if (isRemote) {
        if (remote >= args.maxRemoteImages) throw new Error(`remote image limit (${args.maxRemoteImages}) reached`);
        remote++;
        bytes = await fetchHttp(policy, src, args.maxImageBytes);
      } else {
        throw new Error("unsupported image source (only data: and allowed http(s): are loaded)");
      }
      if (total + bytes.length > args.maxTotalImageBytes) {
        process.stderr.write(`warning: image ${redact(src)} skipped: total image budget of ${args.maxTotalImageBytes} bytes exceeded\n`);
        continue;
      }
      total += bytes.length;
      images.set(src, bytes);
    } catch (e) {
      process.stderr.write(`warning: image ${redact(src)} skipped: ${(e as Error).message}\n`);
    }
  }

  // PDF drawing evaluates [Date] / NOW() too: same clock as the pagination
  const pdf = withRenderClock(clock, () => renderPdf(report, rendered, { fonts, families, images }));
  try {
    writeFileSync(args.output, pdf);
  } catch (e) {
    throw new Error(`cannot write ${args.output}: ${(e as Error).message}`);
  }
  process.stderr.write(`${args.output}: ${rendered.totalPages} pages, ${pdf.length} bytes\n`);
}

run(process.argv.slice(2)).catch((e: unknown) => {
  process.stderr.write(`error: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
