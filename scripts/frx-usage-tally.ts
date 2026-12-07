/**
 * Count which FastReport features real FRX templates use, for the FastReport gap matrix
 * (docs/report-designer/fastreport-gap-matrix.md).
 *
 *   CARMEN_TOKEN=<access token> bun scripts/frx-usage-tally.ts --fetch <outDir>
 *   bun scripts/frx-usage-tally.ts --tally <outDir>
 *
 * --fetch is GET-only against the backend in .env.dev: lists report templates, keeps the
 * FastReport ones (template_format, or sniffed when missing) and writes <outDir>/<id>.frx.
 * Keep <outDir> outside the repo: templates carry customer SQL and names.
 *
 * --tally parses every .frx and writes <outDir>/tally.json. Every count is the number of
 * templates that contain the feature at least once, not the number of occurrences.
 *
 *   bun scripts/frx-usage-tally.ts --fill <outDir> docs/report-designer/fastreport-gap-matrix.md
 *
 * --fill replaces each `–<!--n:|a:|d:Key,...-->` cell in the gap matrix with the counts from
 * tally.json, keeping the marker so it can be re-run when the sample grows.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { convertFrxCore } from "../src/plugins/reporting/carmenReportDesigner/convert/frx";
import { readXml, FrxConvertError, type XNode } from "../src/plugins/reporting/carmenReportDesigner/convert/frx/xmlReader";
import { templateFormat } from "../src/utils/designerReport";

const PAGE_SIZE = 100;

/** FRX attributes worth a matrix row; `Name=value` keys count only that value. */
const ATTRS = [
  "CanGrow", "CanShrink", "CanBreak", "KeepTogether", "KeepChild", "KeepWithData", "StartNewPage",
  "PrintOnBottom", "PrintOnFirstPage", "PrintOnLastPage", "PrintIfDetailEmpty", "RepeatOnEveryPage",
  "ResetPageNumber", "Columns.Count", "Duplicates", "HideZeros", "HideValue", "NullValue",
  "Hyperlink.Kind", "Hyperlink.Expression", "Visible", "VisibleExpression", "PrintableExpression",
  "Filter", "Sort", "Condition", "SortOrder", "AutoShrink", "WordWrap", "Angle", "RightToLeft",
  "TextRenderType", "Format", "Format.Format", "Highlight", "EvenStyle", "Style", "ParagraphFormat.LineSpacing",
  "Border.Lines", "Border.Shadow", "Fill.Color", "Exportable", "Dock", "Anchor", "GrowToBottom",
  "ShiftMode", "Watermark.Enabled", "Calculated", "IdColumn", "UnlimitedHeight", "ExtraDesignWidth", "MirrorMargins",
];

interface Tally {
  sample: { total: number; parsed: number; unparseable: number };
  objects: Record<string, number>;
  bands: Record<string, number>;
  attributes: Record<string, number>;
  dataSources: Record<string, number>;
  issues: Record<string, number>;
}

function loadEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

interface TemplateRow { id: string; template_format?: string; content: string }
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the list envelope differs per backend version
type Loose = any;

function unwrapList(res: Loose): { items: TemplateRow[]; total?: number } {
  const inner = res?.data?.data ?? res?.data ?? res;
  const items: TemplateRow[] = Array.isArray(inner) ? inner : (inner?.data ?? []);
  const total: number | undefined = (inner?.paginate ?? res?.data?.paginate ?? res?.paginate)?.total;
  return { items, total };
}

async function fetchAll(outDir: string): Promise<void> {
  const env = loadEnv(".env.dev");
  const base = env.REACT_APP_API_BASE_URL;
  const token = process.env.CARMEN_TOKEN;
  if (!base || !env.REACT_APP_API_APP_ID) throw new Error("REACT_APP_API_BASE_URL / REACT_APP_API_APP_ID missing in .env.dev");
  if (!token) throw new Error("set CARMEN_TOKEN to a DEV access token");
  const rel = relative(process.cwd(), resolve(outDir));
  if (!rel.startsWith("..")) throw new Error(`${outDir} is inside the repo; templates carry customer SQL — use a directory outside it`);
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "x-app-id": env.REACT_APP_API_APP_ID };
  if (env.REACT_APP_API_APP_SECRET) headers["x-app-secret"] = env.REACT_APP_API_APP_SECRET;
  const get = async (path: string): Promise<unknown> => {
    const r = await fetch(`${base}${path}`, { method: "GET", headers });
    if (!r.ok) throw new Error(`GET ${path} → ${r.status}`);
    return r.json();
  };

  // All non-deleted templates: filtering on template_format alone would miss rows where it is null.
  const advance = JSON.stringify({ where: { deleted_at: null } });
  const ids: string[] = [];
  for (let page = 1; ; page += 1) {
    const q = new URLSearchParams({ page: String(page), perpage: String(PAGE_SIZE), advance });
    const { items, total } = unwrapList(await get(`/api-system/report-templates?${q}`));
    for (const t of items) if (t.template_format !== "carmen_report_designer") ids.push(t.id);
    const seen = (page - 1) * PAGE_SIZE + items.length;
    if (items.length === 0 || (total !== undefined ? seen >= total : items.length < PAGE_SIZE)) break;
  }

  mkdirSync(outDir, { recursive: true });
  let kept = 0;
  for (const id of ids) {
    const res = (await get(`/api-system/report-templates/${id}`)) as Loose;
    const t: TemplateRow = res?.data?.data ?? res?.data ?? res;
    if (typeof t?.content !== "string" || templateFormat(t) !== "fastreport") continue;
    writeFileSync(join(outDir, `${id}.frx`), t.content);
    kept += 1;
  }
  console.log(`candidates ${ids.length}, FastReport kept ${kept} → ${outDir}`);
}

const BAND_RE = /Band$/;

function walk(node: XNode, visit: (n: XNode, inBand: boolean) => void, inBand = false): void {
  visit(node, inBand);
  const nowInBand = inBand || BAND_RE.test(node.tag);
  for (const c of node.children) walk(c, visit, nowInBand);
}

/** Strip names, numbers and quoted text so the same kind of issue lands in one bucket. */
function issueKey(message: string): string {
  return message
    .replace(/"[^"]*"|'[^']*'|`[^`]*`|\[[^\]]*\]/g, "…")
    .replace(/\d+(\.\d+)?/g, "#")
    .replace(/\s+/g, " ")
    .trim();
}

function bump(map: Record<string, number>, keys: Set<string>): void {
  keys.forEach((k) => { map[k] = (map[k] ?? 0) + 1; });
}

function tally(outDir: string): void {
  const files = readdirSync(outDir).filter((f) => f.endsWith(".frx"));
  const t: Tally = { sample: { total: files.length, parsed: 0, unparseable: 0 }, objects: {}, bands: {}, attributes: {}, dataSources: {}, issues: {} };
  for (const f of files) {
    const xml = readFileSync(join(outDir, f), "utf8");
    let root: XNode;
    try {
      root = readXml(xml);
    } catch (e) {
      // FrxConvertError for malformed XML; anything else is still a template we could not read.
      t.sample.unparseable += 1;
      if (!(e instanceof FrxConvertError)) console.warn(`${f}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const objects = new Set<string>(), bands = new Set<string>(), attrs = new Set<string>(), sources = new Set<string>();
    walk(root, (n, inBand) => {
      if (BAND_RE.test(n.tag) || /Page$/.test(n.tag)) bands.add(n.tag);
      else if (inBand && /Object$/.test(n.tag)) objects.add(n.tag);
      else if (/DataSource$|Connection$|^Parameter$|^Total$|^Relation$/.test(n.tag)) sources.add(n.tag);
      if (n.tag === "Highlight" || n.tag === "Condition") attrs.add("Highlight (conditional style)");
      if (n.tag === "Sort") attrs.add("Sort");
      if (n.tag === "ScriptText") attrs.add("ScriptText (C# script)");
      if (n.tag === "Style") attrs.add("Styles collection");
      for (const a of ATTRS) if (n.attrs[a] !== undefined) attrs.add(a === "Format" ? `Format=${n.attrs[a]}` : a);
      if (n.attrs["Text"]?.includes("[") && /\[[^\]]*\(/.test(n.attrs["Text"])) attrs.add("Text uses function call");
    });
    try {
      const { issues } = convertFrxCore(xml, { name: f });
      bump(t.issues, new Set(issues.map((i) => `${i.level}: ${issueKey(i.message)}`)));
    } catch (e) {
      bump(t.issues, new Set([`error: ${issueKey(e instanceof Error ? e.message : String(e))}`]));
    }
    t.sample.parsed += 1;
    bump(t.objects, objects); bump(t.bands, bands); bump(t.attributes, attrs); bump(t.dataSources, sources);
  }
  const sortDesc = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]));
  const out = { ...t, objects: sortDesc(t.objects), bands: sortDesc(t.bands), attributes: sortDesc(t.attributes), dataSources: sortDesc(t.dataSources), issues: sortDesc(t.issues) };
  writeFileSync(join(outDir, "tally.json"), JSON.stringify(out, null, 2));
  console.log(`templates ${t.sample.total}: parsed ${t.sample.parsed}, unparseable ${t.sample.unparseable} → ${join(outDir, "tally.json")}`);
}

function fill(outDir: string, docPath: string): void {
  const t = JSON.parse(readFileSync(join(outDir, "tally.json"), "utf8")) as Tally;
  const maps: Record<string, Record<string, number>> = { n: { ...t.objects, ...t.bands }, a: t.attributes, d: t.dataSources };
  let doc = readFileSync(docPath, "utf8");
  doc = doc.replace(/[^|]*?(<!--([nad]):([^>]+?)-->)/g, (_m, marker: string, kind: string, keys: string) => {
    const vals = keys.split(",").map((k) => [k.trim(), maps[kind][k.trim()] ?? 0] as const);
    const shown = vals.length === 1 ? String(vals[0][1]) : vals.map(([k, v]) => `${k.replace(/Object$|Band$/, "")} ${v}`).join(" · ");
    return ` ${shown}${marker}`;
  });
  doc = doc.replace(/[^|]*?(<!--sample-->)/, (_m, marker: string) => ` ${t.sample.parsed}/${t.sample.total}${marker}`);
  writeFileSync(docPath, doc);
  console.log(`filled from ${t.sample.parsed}/${t.sample.total} templates → ${docPath}`);
}

const [mode, outDir, docPath] = process.argv.slice(2);
if (!outDir || !["--fetch", "--tally", "--fill"].includes(mode) || (mode === "--fill" && !docPath)) {
  console.error("usage: bun scripts/frx-usage-tally.ts --fetch|--tally <outDir> | --fill <outDir> <doc.md>");
  process.exit(2);
}
if (mode === "--fetch") await fetchAll(outDir);
else if (mode === "--tally") tally(outDir);
else fill(outDir, docPath);
