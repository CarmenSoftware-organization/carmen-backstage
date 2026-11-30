/**
 * report-render: render a report (CarmenReport XML or legacy JSON) + data JSON to a PDF with the report engine (Node).
 *
 * Drop-in replacement for the Rust binary of the same name that micro-report runs
 * (service/render/designer_renderer.go): same arguments, same exit status (0 = PDF written,
 * 1 = error on stderr). Bundled into one file by `bun run build:report-render`.
 *
 *   report-render <report.xml|report.json> <data.json> -o <out.pdf> [--params p.json] [--fonts DIR]
 *     [--now RFC3339] [--tz IANA] [--locale en|th] [--allow-image-host HOST]...
 *     [--max-remote-images N] [--fetch-budget-secs N] [--max-image-bytes N] [--max-total-image-bytes N]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Report } from "../types";
import { setCurrentLocale, type Locale } from "../i18n/locale";
import { parseReportContent, ReportXmlError } from "../engine/xml";
import { paginateReport, type RowsBySource } from "../engine/paginate";
import { withRenderClock } from "../engine/clock";
import { imageSources, renderPdf, type FontSet } from "../engine/pdf";
import { decodeDataUri, fetchHttp, redact, type FetchPolicy } from "./imagePolicy";

interface Args {
  report: string;
  data: string;
  output: string;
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
  "usage: report-render <report.xml|report.json> <data.json> -o <out.pdf> [--params FILE] [--fonts DIR] [--now RFC3339] [--tz IANA] [--locale en|th] [--allow-image-host HOST]... [--max-remote-images N] [--fetch-budget-secs N] [--max-image-bytes N] [--max-total-image-bytes N]";

function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const a: Partial<Args> & { allowImageHost: string[] } = {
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

const FONT_FILES = {
  regular: "Sarabun-Regular.ttf",
  bold: "Sarabun-Bold.ttf",
  italic: "Sarabun-Italic.ttf",
  boldItalic: "Sarabun-BoldItalic.ttf",
} as const;

/** `--fonts`, else `fonts/sarabun` next to this script, else `public/report-designer/fonts/sarabun` under the cwd. */
function fontsDir(explicit?: string): string {
  if (explicit) return explicit;
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [join(here, "fonts/sarabun"), resolve("public/report-designer/fonts/sarabun")];
  const found = candidates.find((d) => existsSync(join(d, FONT_FILES.regular)));
  if (!found) {
    throw new Error(`Sarabun fonts not found (looked in: ${candidates.join(", ")}); pass --fonts <dir> with Sarabun-{Regular,Bold,Italic,BoldItalic}.ttf`);
  }
  return found;
}

function loadFonts(dir: string): FontSet {
  const read = (file: string) => {
    const path = join(dir, file);
    try {
      return Uint8Array.from(readFileSync(path));
    } catch {
      throw new Error(`missing font file ${path}`);
    }
  };
  return {
    regular: read(FONT_FILES.regular),
    bold: read(FONT_FILES.bold),
    italic: read(FONT_FILES.italic),
    boldItalic: read(FONT_FILES.boldItalic),
  };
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
  const data = readJson(args.data, "data");
  if (!data || typeof data !== "object" || Array.isArray(data) || Object.values(data).some((v) => !Array.isArray(v))) {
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

  const fonts = loadFonts(fontsDir(args.fonts));
  setCurrentLocale(args.locale ?? "en");

  const clock = { now: args.now ?? new Date().toISOString(), timeZone };
  const rendered = withRenderClock(clock, () => paginateReport(report, data as RowsBySource, params));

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
  const pdf = withRenderClock(clock, () => renderPdf(report, rendered, { fonts, images }));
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
