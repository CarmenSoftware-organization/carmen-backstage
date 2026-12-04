/**
 * FastReport (.frx) -> Carmen Report Designer report. DOM-free, ES5-safe.
 *
 * Mapping follows docs/superpowers/specs/2026-11-30-fastreport-to-designer-conversion-design.md.
 */
import type { DataField, DataSource, Report, ReviewNote, ReviewNoteTarget } from "../../types";
import { normalizeReport, serializeReportXml } from "../../engine/xml";
import { convertBands } from "./bands";
import { parseScriptFlags } from "./scriptFlags";
import { convertCondition } from "./text";
import { issue, type ConvCtx, type ConversionIssue, type TotalDef } from "./ctx";
import { bakeQrAndRevision } from "./qrRevision";
import { bakePrintHeader } from "./printHeader";
import { mmToPx, num } from "./style";
import { FrxConvertError, readXml, type XNode } from "./xmlReader";

export type { ConversionIssue } from "./ctx";

export interface ConvertOptions {
  name: string;
  dialogXml?: string;
}

export interface FrxCoreResult {
  report: Report;
  issues: ConversionIssue[];
  /** Field names of the main source ([] when the template has none). */
  mainFields: string[];
  /** Number of FRX objects converted (excludes baked header, BU block and band borders). */
  objectCount: number;
}

function fieldType(dataType: string | undefined): DataField["type"] {
  const t = dataType || "";
  if (t === "System.String") return "string";
  if (t === "System.Boolean") return "boolean";
  if (t === "System.DateTime") return "date";
  if (/^System\.(Int\d+|UInt\d+|Decimal|Double|Single|Byte|SByte)$/.test(t)) return "number";
  return "string";
}

function findFirst(n: XNode, tag: string): XNode | null {
  if (n.tag === tag) return n;
  for (let i = 0; i < n.children.length; i++) {
    const f = findFirst(n.children[i], tag);
    if (f) return f;
  }
  return null;
}

function slug(name: string): string {
  const s = name.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase();
  return s || "report";
}

/** Everything except `ADMIN_Bu` (the BU values come from `[BU.*]`). */
function readSources(ctx: ConvCtx, dict: XNode | undefined): DataSource[] {
  const out: DataSource[] = [];
  if (!dict) return out;
  for (let i = 0; i < dict.children.length; i++) {
    const n = dict.children[i];
    if (n.tag === "Total") {
      const t: TotalDef = { name: n.attrs.Name || "", expression: n.attrs.Expression || "", totalType: n.attrs.TotalType || "" };
      const keys = Object.keys(n.attrs).sort().join(",");
      if (keys === "Evaluator,Expression,Name" && n.attrs.Expression === "0" && /^(Sum|Group)_\w+$/.test(t.name)) t.printService = true;
      if (t.name) ctx.totals[t.name] = t;
      continue;
    }
    if (n.tag !== "TableDataSource" || n.attrs.Name === "ADMIN_Bu") continue;
    const name = n.attrs.Name || "";
    const fields: DataField[] = [];
    for (let j = 0; j < n.children.length; j++) {
      const c = n.children[j];
      if (c.tag === "Column" && c.attrs.Name) {
        const f: DataField = { name: c.attrs.Name, type: fieldType(c.attrs.DataType) };
        fields.push(f);
        ctx.fieldTypes[name + "." + f.name] = f.type as "number" | "date" | "string" | "boolean";
        if (/^System\.(U?Int\d+|S?Byte)$/.test(c.attrs.DataType || "")) (ctx.intFields = ctx.intFields || {})[name + "." + f.name] = true;
      }
    }
    ctx.sourceNames.push(name);
    ctx.fields[name] = fields.map((f) => f.name);
    out.push({ id: name, name, type: "json", fields });
  }
  return out;
}

/** The main source: the data band's DataSource, else the one list source, else the first non-DocHeader one. */
function pickMain(ctx: ConvCtx, page: XNode): string | undefined {
  const band = findFirst(page, "DataBand");
  const named = band ? band.attrs.DataSource : undefined;
  if (named && ctx.sourceNames.indexOf(named) >= 0) return named;
  if (ctx.sourceNames.length === 1) return ctx.sourceNames[0];
  for (let i = 0; i < ctx.sourceNames.length; i++) if (ctx.sourceNames[i] !== "DocHeader") return ctx.sourceNames[i];
  return undefined;
}

/** The converter's warnings as review notes (info issues are not for the team to act on). */
export function notesFromIssues(issues: ConversionIssue[]): ReviewNote[] {
  const out: ReviewNote[] = [];
  for (let i = 0; i < issues.length; i++) {
    const is = issues[i];
    if (is.level !== "warning") continue;
    const n: ReviewNote = { id: "n" + out.length, message: is.message };
    if (is.target) n.target = is.target;
    if (is.original !== undefined) n.original = is.original;
    out.push(n);
  }
  return out;
}

/** Point each issue at its element (by FRX name) or band; done once the report is built. */
function resolveTargets(ctx: ConvCtx): void {
  const byName: Record<string, string> = Object.create(null);
  for (const id in ctx.elements) {
    const nm = (ctx.elements[id] as { name?: string }).name;
    if (nm && byName[nm] === undefined) byName[nm] = id;
  }
  for (let i = 0; i < ctx.issues.length; i++) {
    const is = ctx.issues[i];
    let t: ReviewNoteTarget | undefined;
    if (is.element !== undefined && byName[is.element] !== undefined) t = { kind: "element", id: byName[is.element], name: is.element };
    else if (is.band !== undefined && ctx.bandIds[is.band] !== undefined) t = { kind: "band", id: ctx.bandIds[is.band], name: is.band };
    if (t) is.target = t;
  }
}

/** Keep the script's bool flags that translate; the others stay unconvertible (today's warning). */
function collectScriptFlags(ctx: ConvCtx, script: string): void {
  const found = parseScriptFlags(script);
  const flags: Record<string, string> = Object.create(null);
  for (const name in found) {
    const r = convertCondition(found[name], ctx.sourceNames, { mainSource: ctx.mainSource });
    if ("error" in r) continue;
    flags[name] = found[name];
    issue(ctx, "info", "Script flag " + name + " is replaced by its assignment " + name + " = " + found[name] + " (=" + r.code + ")");
  }
  if (Object.keys(flags).length > 0) ctx.scriptFlags = flags;
}

function countTag(n: XNode, tag: string): number {
  let c = n.tag === tag ? 1 : 0;
  for (let i = 0; i < n.children.length; i++) c += countTag(n.children[i], tag);
  return c;
}

/** Build the report, including the baked print header. */
export function convertFrxCore(frxXml: string, opts: ConvertOptions): FrxCoreResult {
  const root = readXml(frxXml);
  if (root.tag !== "Report") throw new FrxConvertError("Not a FastReport file: root element is <" + root.tag + ">, expected <Report>");

  const ctx: ConvCtx = {
    issues: [],
    sourceNames: [],
    fields: Object.create(null),
    totals: Object.create(null),
    fieldTypes: Object.create(null),
    inferredTotals: Object.create(null),
    elements: {},
    usedIds: Object.create(null),
    bandIds: Object.create(null),
    z: 0,
    objectCount: 0,
  };

  let dict: XNode | undefined;
  let script: string | undefined;
  const pages: XNode[] = [];
  for (let i = 0; i < root.children.length; i++) {
    const c = root.children[i];
    if (c.tag === "Dictionary") dict = c;
    else if (c.tag === "ReportPage") pages.push(c);
    else if (c.tag === "ScriptText") script = c.text || "";
    else issue(ctx, "info", "not converted: " + c.tag);
  }
  if (pages.length === 0) throw new FrxConvertError("The FastReport file has no <ReportPage>");
  if (pages.length > 1) issue(ctx, "warning", "The template has " + pages.length + " pages; only the first was converted");
  const page = pages[0];
  ctx.groupFooterCount = countTag(page, "GroupFooterBand");

  const dataSources = readSources(ctx, dict);
  ctx.mainSource = pickMain(ctx, page);
  for (let i = 0; i < dataSources.length; i++) if (dataSources[i].name === ctx.mainSource) dataSources[i].role = "main";
  if (!ctx.mainSource) issue(ctx, "warning", "The template declares no data source for its data band");
  if (script !== undefined) {
    issue(ctx, "info", "not converted: ScriptText");
    collectScriptFlags(ctx, script);
  }

  // Page: mm -> px, orientation from the size.
  const a = page.attrs;
  let w = mmToPx(num(a.PaperWidth, 210));
  let h = mmToPx(num(a.PaperHeight, 297));
  if (a.Landscape === "true" && w < h) {
    const t = w;
    w = h;
    h = t;
  }
  const ml = mmToPx(num(a.LeftMargin, 10));
  const mr = mmToPx(num(a.RightMargin, 10));
  const mt = mmToPx(num(a.TopMargin, 10));
  const mb = mmToPx(num(a.BottomMargin, 10));

  const lists = convertBands(ctx, page, w - ml - mr);
  const bands = lists.reportHeader.concat(lists.pageHeader, lists.body, lists.reportFooter, lists.pageFooter);

  const report: Report = {
    id: "frx_" + slug(opts.name),
    name: opts.name,
    version: "1.0.0",
    pageSettings: {
      width: w,
      height: h,
      orientation: w > h ? "landscape" : "portrait",
      marginTop: mt,
      marginBottom: mb,
      marginLeft: ml,
      marginRight: mr,
      columns: 1,
      columnGap: 0,
    },
    bands,
    elements: ctx.elements,
    dataSources,
    parameters: [],
    styles: [],
    variables: {},
  };

  const mainFields = ctx.mainSource ? ctx.fields[ctx.mainSource] || [] : [];
  bakePrintHeader(ctx, report, { dialogXml: opts.dialogXml, declaresCalculationMethod: mainFields.indexOf("CalculationMethod") >= 0 });
  bakeQrAndRevision(ctx, report);

  resolveTargets(ctx);
  const notes = notesFromIssues(ctx.issues);
  if (notes.length > 0) report.reviewNotes = notes;
  return { report, issues: ctx.issues, mainFields, objectCount: ctx.objectCount };
}

export function convertFrx(frxXml: string, opts: ConvertOptions): { report: Report; issues: ConversionIssue[]; elementCount: number } {
  const r = convertFrxCore(frxXml, opts);
  return { report: r.report, issues: r.issues, elementCount: r.objectCount };
}

export function convertFrxToXml(frxXml: string, opts: ConvertOptions): { xml: string; issues: ConversionIssue[]; elementCount: number } {
  const r = convertFrx(frxXml, opts);
  return { xml: serializeReportXml(normalizeReport(r.report)), issues: r.issues, elementCount: r.elementCount };
}
