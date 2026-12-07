/**
 * Static checks over a report's expressions: syntax, unknown function / field / parameter / name.
 * Pure and DOM-free. It reads text exactly as `evaluateFormula` does (`splitFormulaText`), so a
 * check never fires on something the renderer prints correctly. Messages are not built here:
 * a `Problem` carries a code and the offending detail, and the panel localises it.
 *
 * Places scanned (enumerated from types/index.ts), on every design page:
 *  - TextElement.content
 *  - TableCell.content of every cell (`cells[r][c]`); the deprecated cell/text `dataField` and
 *    `expression` are folded into `content` on load, so they are not read
 *  - BarcodeElement.value, QRCodeElement.value (evaluated as expressions)
 *  - ImageElement.dataField, BarcodeElement.dataField, QRCodeElement.dataField (evaluated)
 *  - CrossTabElement.rowField / columnField / valueField (plain field names, read as row[name])
 *  - every element's `expressions` values and every band's `expressions` values
 *  - ConditionalFormat.condition (`conditionalFormats[i]`)
 *  - Band.printIf, Band.filterExpression, Band.groupExpression, Band.sortExpressions[i]
 *    (a leading "-" is stripped; a value not starting "=" is a plain field name)
 * Not scanned: subreport elements (another template; their parameter values are bound in the
 * parent but the spec skips subreports), ImageElement.src / ChartData text (static), `table.dataField`
 * (unused by the renderer), and elements no band lists.
 */
import type { Band, DataSource, Report, ReportElement } from "../types";
import { BU_PARAM_KEYS, PARAM_PREFIX, REPORT_PARAM_KEYS } from "../engine/params";
import { listPages } from "./reportPages";
import {
  FORMULA_FUNCTIONS,
  FORMULA_IDENTIFIERS,
  parseFormulaSyntax,
  splitFormulaText,
  walkFormula,
} from "./formulaEngine";

export type ProblemCode = "syntax" | "unknownFunction" | "unknownField" | "unknownParam" | "unknownName";

export interface Problem {
  level: "error" | "warning"; // syntax, unknownFunction = error; the rest = warning
  code: ProblemCode;
  target?: { kind: "element" | "band"; id: string };
  where: string; // "content", "expressions.visible", "cells[1][2]", "sortExpressions[0]", ...
  detail: string; // the offending name, or the parser's message for syntax
}

export interface ValidateContext {
  /** Host parameter names, when the designer is embedded (undefined = standalone). */
  parameterNames?: string[];
}

const BU_PREFIX = "BU.";
const REPORT_PREFIX = "Report.";

/** Keys the evaluator reads straight off the render context (`evalParam`, `Evaluator` Field/Parameter). */
const RENDER_CONTEXT_KEYS = ["pageNumber", "totalPages", "allData", "groupData", "rowIndices", "reportName", "parameters", "sources"];

function toSet(list: readonly string[], lower: boolean): Record<string, true> {
  const out: Record<string, true> = Object.create(null);
  for (let i = 0; i < list.length; i++) out[lower ? list[i].toLowerCase() : list[i]] = true;
  return out;
}

const FUNCTIONS = toSet(FORMULA_FUNCTIONS, true);
const IDENTIFIERS = toSet(FORMULA_IDENTIFIERS, true);
const CONTEXT_KEYS = toSet(RENDER_CONTEXT_KEYS, false);
const BU_KEYS = toSet(BU_PARAM_KEYS, false);
const REPORT_KEYS = toSet(REPORT_PARAM_KEYS, false);

function hasFields(src: DataSource | undefined): boolean {
  return !!src && !!src.fields && src.fields.length > 0;
}

/** Root of a path: `a.b[0]` -> `a`. */
function rootOf(path: string): string {
  const m = /^[^.[]*/.exec(path);
  return m ? m[0] : path;
}

function fieldDeclared(src: DataSource, path: string): boolean {
  const root = rootOf(path);
  for (let i = 0; i < src.fields.length; i++) {
    const f = src.fields[i];
    if (f.name === path || f.name === root || f.path === path) return true;
  }
  return false;
}

interface Scope {
  src: DataSource | undefined;
  sources: DataSource[];
}

/** True when `path` is a field the scope's source (or a `Source.field` reference) provides, or cannot be judged. */
function fieldKnown(path: string, scope: Scope): boolean {
  if (CONTEXT_KEYS[rootOf(path)]) return true;
  if (hasFields(scope.src) && fieldDeclared(scope.src as DataSource, path)) return true;
  const dot = path.indexOf(".");
  if (dot > 0) {
    const prefix = path.substring(0, dot);
    for (let i = 0; i < scope.sources.length; i++) {
      const s = scope.sources[i];
      if (s.name !== prefix || s.type === "dataset") continue;
      return !hasFields(s) || fieldDeclared(s, path.substring(dot + 1));
    }
  }
  return !hasFields(scope.src);
}

interface Sink {
  target?: Problem["target"];
  where: string;
  seen: Record<string, true>;
  out: Problem[];
}

function emit(sink: Sink, code: ProblemCode, detail: string): void {
  const key = code + "\u0000" + detail;
  if (sink.seen[key]) return;
  sink.seen[key] = true;
  const level = code === "syntax" || code === "unknownFunction" ? "error" : "warning";
  const p: Problem = { level, code, where: sink.where, detail };
  if (sink.target) p.target = sink.target;
  sink.out.push(p);
}

interface Names {
  host?: Record<string, true>; // undefined when not embedded
}

function hostHas(names: Names, name: string): boolean {
  const h = names.host;
  if (!h) return false;
  if (h[name]) return true;
  return name.indexOf(PARAM_PREFIX) === 0 && !!h[name.substring(PARAM_PREFIX.length)];
}

/** A `[name]` reference: only `Param.` (when embedded), `BU.` and `Report.` prefixes are judged. */
function checkParamName(name: string, names: Names, sink: Sink): void {
  const lower = name.toLowerCase();
  if (lower === "rowindex" || lower === "rownumber" || lower === "absrownumber") return;
  if (name.indexOf(BU_PREFIX) === 0) {
    if (!BU_KEYS[name]) emit(sink, "unknownParam", name);
  } else if (name.indexOf(REPORT_PREFIX) === 0) {
    if (!REPORT_KEYS[name]) emit(sink, "unknownParam", name);
  } else if (name.indexOf(PARAM_PREFIX) === 0) {
    if (names.host && !hostHas(names, name)) emit(sink, "unknownParam", name);
  }
}

function checkAst(ast: unknown, scope: Scope, names: Names, sink: Sink): void {
  walkFormula(ast, (node) => {
    if (node.type === "FunctionCall") {
      if (!FUNCTIONS[String(node.name).toLowerCase()]) emit(sink, "unknownFunction", String(node.name));
    } else if (node.type === "Identifier") {
      if (!IDENTIFIERS[String(node.name).toLowerCase()]) emit(sink, "unknownName", String(node.name));
    } else if (node.type === "Field") {
      const path = String(node.path).trim();
      if (!fieldKnown(path, scope)) emit(sink, "unknownField", path);
    } else if (node.type === "Parameter") {
      checkParamName(String(node.name).trim(), names, sink);
    }
  });
}

function checkFormulaSource(source: string, scope: Scope, names: Names, sink: Sink): void {
  const r = parseFormulaSyntax(source);
  if (r.error !== undefined) emit(sink, "syntax", r.error);
  else checkAst(r.ast, scope, names, sink);
}

/** Known name a `[…]` reference with spaces/Thai may be looked up as at run time. */
function lookupKnown(key: string, names: Names): boolean {
  return !!BU_KEYS[key] || !!REPORT_KEYS[key] || !!CONTEXT_KEYS[key] || hostHas(names, key);
}

/** Check one expression text the way `evaluateFormula` reads it. */
function checkText(text: string | undefined, scope: Scope, names: Names, sink: Sink): void {
  if (text === undefined || text === null || typeof text !== "string" || text.length === 0) return;
  const parts = splitFormulaText(text);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.kind === "formula") {
      if (p.lookupKey !== undefined) {
        if (!names.host) continue; // not embedded: host names are unknown, say nothing
        if (lookupKnown(p.lookupKey, names)) continue;
        const r = parseFormulaSyntax(p.source);
        if (r.error !== undefined) emit(sink, "unknownParam", p.lookupKey);
        else checkAst(r.ast, scope, names, sink);
      } else {
        checkFormulaSource(p.source, scope, names, sink);
      }
    } else if (p.kind === "field") {
      if (!fieldKnown(p.path, scope)) emit(sink, "unknownField", p.path);
    } else if (p.kind === "param") {
      checkParamName(p.path, names, sink);
    }
  }
}

/** A value read as `row[name]` (sort / group key, crosstab field): braces stripped, no formula. */
function checkPlainField(value: string | undefined, scope: Scope, sink: Sink): void {
  if (!value) return;
  const name = value.replace(/^\{|\}$/g, "").trim();
  if (name && !fieldKnown(name, scope)) emit(sink, "unknownField", name);
}

function scopeFor(el: ReportElement | undefined, band: Band, report: Report): Scope {
  const sources = report.dataSources || [];
  const elSourceId = el ? (el as unknown as { dataSourceId?: string }).dataSourceId : undefined;
  const id = elSourceId || band.dataSourceId;
  let src: DataSource | undefined;
  if (id) {
    for (let i = 0; i < sources.length; i++) if (sources[i].id === id) src = sources[i];
  } else {
    for (let i = 0; i < sources.length; i++) if (sources[i].role === "main") src = sources[i];
    if (!src) for (let i = 0; i < sources.length && !src; i++) if (sources[i].type !== "dataset") src = sources[i];
  }
  return { src, sources };
}

function exprMap(map: Record<string, string> | undefined, scope: Scope, names: Names, mk: (where: string) => Sink): void {
  if (!map) return;
  const keys = Object.keys(map);
  for (let i = 0; i < keys.length; i++) {
    const v = map[keys[i]];
    if (typeof v === "string" && v.trim()) checkText(v, scope, names, mk("expressions." + keys[i]));
  }
}

function checkElement(el: ReportElement, band: Band, report: Report, names: Names, out: Problem[]): void {
  if (el.type === "subreport") return;
  const scope = scopeFor(el, band, report);
  const target = { kind: "element" as const, id: el.id };
  const mk = (where: string): Sink => ({ target, where, seen: Object.create(null), out });

  switch (el.type) {
    case "text":
      checkText(el.content, scope, names, mk("content"));
      break;
    case "table": {
      const cells = el.tableData && el.tableData.cells;
      if (cells) {
        for (let r = 0; r < cells.length; r++) {
          const row = cells[r] || [];
          for (let c = 0; c < row.length; c++) {
            if (row[c]) checkText(row[c].content, scope, names, mk("cells[" + r + "][" + c + "]"));
          }
        }
      }
      break;
    }
    case "barcode":
    case "qrcode":
      checkText(el.value, scope, names, mk("value"));
      checkText(el.dataField, scope, names, mk("dataField"));
      break;
    case "image":
      checkText(el.dataField, scope, names, mk("dataField"));
      break;
    case "crosstab":
      checkPlainField(el.rowField, scope, mk("rowField"));
      checkPlainField(el.columnField, scope, mk("columnField"));
      checkPlainField(el.valueField, scope, mk("valueField"));
      break;
    default:
      break;
  }

  exprMap(el.expressions, scope, names, mk);
  const cfs = el.conditionalFormats;
  if (cfs) {
    for (let i = 0; i < cfs.length; i++) checkText(cfs[i].condition, scope, names, mk("conditionalFormats[" + i + "]"));
  }
}

function checkBand(band: Band, report: Report, names: Names, out: Problem[]): void {
  const scope = scopeFor(undefined, band, report);
  const target = { kind: "band" as const, id: band.id };
  const mk = (where: string): Sink => ({ target, where, seen: Object.create(null), out });

  checkText(band.printIf, scope, names, mk("printIf"));
  checkText(band.filterExpression, scope, names, mk("filterExpression"));
  const sorts = band.sortExpressions;
  if (sorts) {
    for (let i = 0; i < sorts.length; i++) {
      const s = sorts[i];
      if (typeof s !== "string") continue;
      const v = s.charAt(0) === "-" ? s.substring(1) : s;
      const sink = mk("sortExpressions[" + i + "]");
      if (v.charAt(0) === "=") checkText(v, scope, names, sink);
      else checkPlainField(v, scope, sink);
    }
  }
  const g = band.groupExpression;
  if (g) {
    if (g.charAt(0) === "=") checkText(g, scope, names, mk("groupExpression"));
    else checkPlainField(g, scope, mk("groupExpression"));
  }
  exprMap(band.expressions, scope, names, mk);

  for (let i = 0; i < band.elements.length; i++) {
    const el = report.elements[band.elements[i]];
    if (el) checkElement(el, band, report, names, out);
  }
}

/** Static expression checks over every design page of `report`. */
export function validateReport(report: Report, ctx: ValidateContext): Problem[] {
  const out: Problem[] = [];
  const names: Names = { host: ctx && ctx.parameterNames ? toSet(ctx.parameterNames, false) : undefined };
  const pages = listPages(report);
  for (let p = 0; p < pages.length; p++) {
    const bands = pages[p].bands || [];
    for (let b = 0; b < bands.length; b++) checkBand(bands[b], report, names, out);
  }
  return out;
}

/** Check one expression text with no field scope (field checks are skipped). Same Problem shape, `where: "content"`, no target. */
export function validateExpressionText(text: string, ctx: ValidateContext): Problem[] {
  const out: Problem[] = [];
  const names: Names = { host: ctx && ctx.parameterNames ? toSet(ctx.parameterNames, false) : undefined };
  const scope: Scope = { src: undefined, sources: [] };
  checkText(text, scope, names, { where: "content", seen: Object.create(null), out });
  return out;
}
