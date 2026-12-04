/** FastReport page objects (TextObject, PictureObject, LineObject, ShapeObject) -> designer elements. */
import type { Borders, ElementType, ReportElement } from "../../types";
import { defaultElement } from "../../engine/xml/defaults";
import { netDateMask } from "./csharp";
import { substituteFlags } from "./scriptFlags";
import { convertCondition, convertText, fieldCode, quote, type FrxFormat, type TextContext } from "./text";
import { issue, uniqueId, type ConvCtx } from "./ctx";
import { stripHtmlTags } from "./htmlTags";
import { borderEdges, borderLook, colorAttr, num, parseBorders, parseFont, round2 } from "./style";
import type { XNode } from "./xmlReader";

type Obj = Record<string, any>;

export interface BandInfo {
  id: string;
  type: string;
  /** FastReport band name, for issue reports. */
  name: string;
}

export const UNCONVERTED_RED = "#cc0000";

function make(ctx: ConvCtx, type: ElementType, a: Record<string, string>, fallback: string): Obj {
  const el = JSON.parse(JSON.stringify(defaultElement(type))) as Obj;
  el.id = uniqueId(ctx, a.Name, fallback);
  el.name = a.Name || el.id;
  el.x = round2(num(a.Left, 0));
  el.y = round2(num(a.Top, 0));
  el.width = round2(num(a.Width, 0));
  el.height = round2(num(a.Height, 0));
  el.zOrder = ++ctx.z;
  if (a.Visible === "false") el.visible = false;
  if (a.ShiftMode === "Never") el.shiftMode = "never";
  else if (a.ShiftMode === "WhenOverlapped") el.shiftMode = "whenOverlapped";
  if (a.GrowToBottom === "true") el.growToBottom = true;
  return el;
}

function store(ctx: ConvCtx, el: Obj): string {
  ctx.elements[el.id] = el as unknown as ReportElement;
  return el.id as string;
}

function unknownColor(ctx: ConvCtx, band: BandInfo, name: string | undefined): (raw: string) => void {
  return (raw) => issue(ctx, "warning", "Colour '" + raw + "' is not known; a default was used", band.name, name);
}

function noteDates(ctx: ConvCtx): void {
  if (ctx.dateNoted) return;
  ctx.dateNoted = true;
  issue(ctx, "info", "Dates read as th-TH: yyyy printed as Buddhist year");
}

/** "#,##0.00"-style placeholders for DecimalDigits / GroupSeparator ("" turns grouping off). */
function numberCore(a: Record<string, string>): string {
  const digits = Math.max(0, Math.floor(num(a["Format.DecimalDigits"], 2)));
  let core = a["Format.GroupSeparator"] === "" ? "0" : "#,##0";
  if (digits > 0) {
    core += ".";
    for (let i = 0; i < digits; i++) core += "0";
  }
  return core;
}

/** Text as Format() mask literal: double-quoted only when it holds a mask character (0 # , . % ; quotes). */
function lit(text: string): string {
  const t = text.replace(/"/g, "");
  return /[0#,.%;'\\]/.test(t) ? '"' + t + '"' : t;
}

/** .NET currency patterns: n is the number, $ the symbol, - the sign. */
const CURRENCY_POS = ["$n", "n$", "$ n", "n $"];
const CURRENCY_NEG = ["($n)", "-$n", "$-n", "$n-", "(n$)", "-n$", "n-$", "n$-", "-n $", "-$ n", "n $-", "$ n-", "$ -n", "n- $", "($ n)", "(n $)"];
/** .NET percent patterns: n is the number, % the symbol, - the sign. */
const PERCENT_POS = ["n %", "n%", "%n", "% n"];
const PERCENT_NEG = ["-n %", "-n%", "-%n", "%-n", "%n-", "n-%", "n%-", "-% n", "n %-", "% n-", "% -n", "n- %"];

/** A .NET pattern as a mask section: `n` -> the placeholders, `sym` -> the symbol mask text. */
function patternSection(pattern: string, core: string, symChar: string, sym: string): string {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern.charAt(i);
    if (c === "n") out += core;
    else if (c === symChar) out += sym;
    else out += c === " " ? " " : lit(c);
  }
  return out;
}

function formatOf(ctx: ConvCtx, a: Record<string, string>, band: BandInfo): FrxFormat | null {
  const f = a.Format;
  if (!f) return null;
  // UseLocale (the FastReport default) reads the report's culture, which the converter takes as th-TH
  const locale = a["Format.UseLocale"] !== "false";
  const pick = (key: string, fallback: number, max: number): number => {
    const v = locale ? fallback : Math.floor(num(a[key], fallback));
    return v >= 0 && v <= max ? v : fallback;
  };
  if (f === "Number") {
    const mask = numberCore(a);
    // NegativePattern 0 is "(n)"; the default 1 is "-n", which a plain mask already prints
    if (a["Format.NegativePattern"] === "0") return { kind: "Number", mask: mask + ";(" + mask + ")" };
    return { kind: "Number", mask };
  }
  if (f === "Currency") {
    // th-TH: ฿n, -฿n
    const core = numberCore(locale ? {} : a);
    const sym = lit(locale ? "฿" : (a["Format.CurrencySymbol"] ?? "฿"));
    const pos = patternSection(CURRENCY_POS[pick("Format.PositivePattern", 0, 3)], core, "$", sym);
    const neg = patternSection(CURRENCY_NEG[pick("Format.NegativePattern", 1, 15)], core, "$", sym);
    return { kind: "Number", mask: pos + ";" + neg };
  }
  if (f === "Percent") {
    // th-TH: n%, -n%. The mask's % multiplies by 100 as FastReport does; another symbol cannot.
    const symbol = locale ? "%" : (a["Format.PercentSymbol"] ?? "%");
    if (symbol !== "%") issue(ctx, "info", "Percent symbol '" + symbol + "' printed as %", band.name, a.Name);
    const core = numberCore(locale ? {} : a);
    const pos = patternSection(PERCENT_POS[pick("Format.PositivePattern", 1, 3)], core, "%", "%");
    const neg = patternSection(PERCENT_NEG[pick("Format.NegativePattern", 1, 11)], core, "%", "%");
    return { kind: "Number", mask: pos + ";" + neg };
  }
  if (f === "Custom") {
    const spec = a["Format.Format"] ?? "";
    if (/[#0]/.test(spec.replace(/'[^']*'|"[^"]*"|\\./g, ""))) return { kind: "Number", mask: spec };
    const mask = spec ? netDateMask(spec) : null;
    if (mask !== null) {
      noteDates(ctx);
      return { kind: "Date", mask };
    }
    issue(ctx, "info", "Custom format '" + spec + "' is not converted", band.name, a.Name);
    return null;
  }
  if (f === "Date") {
    const spec = a["Format.Format"] ?? "d";
    const mask = netDateMask(spec);
    if (mask === null) {
      issue(ctx, "info", "Date format '" + spec + "' is not converted; printed as dd/MM/bbbb", band.name, a.Name);
      return { kind: "Date", mask: "dd/MM/bbbb" };
    }
    noteDates(ctx);
    return { kind: "Date", mask };
  }
  issue(ctx, "info", "Format '" + f + "' is not converted", band.name, a.Name);
  return null;
}

function horz(v: string | undefined): "left" | "center" | "right" {
  if (v === "Center") return "center";
  if (v === "Right") return "right";
  return "left";
}

function vert(v: string | undefined): "top" | "middle" | "bottom" {
  if (v === "Center") return "middle";
  if (v === "Bottom") return "bottom";
  return "top";
}

/** FastReport Padding is "Left, Top, Right, Bottom" (default 2, 1, 2, 1). */
function padding(v: string | undefined): { top: number; right: number; bottom: number; left: number } {
  const p = (v || "2, 1, 2, 1").split(",");
  return { left: num(p[0], 2), top: num(p[1], 1), right: num(p[2], 2), bottom: num(p[3], 1) };
}

/** What a reference inside a text or a condition of this band resolves against. */
function textContext(ctx: ConvCtx, band: BandInfo): TextContext {
  return {
    mainSource: ctx.mainSource,
    substitute: ctx.scriptFlags ? (cs) => substituteFlags(cs, ctx.scriptFlags as Record<string, string>) : undefined,
    onDateMask: () => noteDates(ctx),
    resolveTotal: (name) => resolveTotal(ctx, name, band, totalScope(name, band.type)),
    fieldKind: (src, field) => {
      const k = ctx.fieldTypes[src + "." + field];
      return k === "boolean" ? "string" : k;
    },
    fieldInt: (src, field) => !!(ctx.intFields && ctx.intFields[src + "." + field]),
  };
}

/**
 * A successful C# translation: `info` when the formula cannot differ from C# (isPlainFormula), else a
 * `warning` the person reviews in the Check tab.
 */
function translatedIssue(ctx: ConvCtx, plain: boolean, what: string, band: string, element: string | undefined, original: string): void {
  if (plain) issue(ctx, "info", what, band, element, original);
  else issue(ctx, "warning", what + ". Check it", band, element, original);
}

/**
 * FastReport `VisibleExpression` -> the `visible` property expression of an element or a band.
 * Returns null (with a warning) when the condition cannot be translated: the target stays shown.
 */
export function visibleExpression(ctx: ConvCtx, expr: string, band: BandInfo, element: string | undefined): string | null {
  const what = element === undefined ? "Band VisibleExpression" : "VisibleExpression";
  const r = convertCondition(expr, ctx.sourceNames, textContext(ctx, band));
  if ("error" in r) {
    issue(ctx, "warning", what + " is not converted (" + r.error + "); the " + (element === undefined ? "band" : "element") + " is always shown", band.name, element, expr);
    return null;
  }
  translatedIssue(ctx, r.plain, what + " was translated to =" + r.code, band.name, element, expr);
  return "=" + r.code;
}

/**
 * A group `Condition` or a `Sort` expression that is not a plain field, as a `=formula` key the
 * engine evaluates per row. Returns null (with a warning) when it cannot be translated.
 */
export function keyExpression(ctx: ConvCtx, expr: string, band: BandInfo, what: "Group condition" | "Sort expression", lost: string): string | null {
  const r = convertCondition(expr, ctx.sourceNames, textContext(ctx, band));
  if ("error" in r) {
    issue(ctx, "warning", what + " was not converted (" + r.error + "); " + lost, band.name, undefined, expr);
    return null;
  }
  translatedIssue(ctx, r.plain, what + " was translated to =" + r.code, band.name, undefined, expr);
  return "=" + r.code;
}

/** A data band `Filter` as a `filterExpression`, or null (with a warning) when it cannot be translated. */
export function filterExpression(ctx: ConvCtx, expr: string, band: BandInfo): string | null {
  const r = convertCondition(expr, ctx.sourceNames, textContext(ctx, band));
  if ("error" in r) {
    issue(ctx, "warning", "Data band Filter is not converted (" + r.error + "); rows FastReport hid will print", band.name, undefined, expr);
    return null;
  }
  translatedIssue(ctx, r.plain, "Data band Filter was translated to =" + r.code, band.name, undefined, expr);
  return "=" + r.code;
}

/**
 * FastReport `<Highlight><Condition .../></Highlight>` -> `font.color` / `font.bold` property
 * expressions. The first condition that holds wins, as in FastReport.
 */
function highlight(ctx: ConvCtx, n: XNode, band: BandInfo, el: Obj): void {
  const conds: XNode[] = [];
  for (let i = 0; i < n.children.length; i++) {
    if (n.children[i].tag !== "Highlight") continue;
    const kids = n.children[i].children;
    for (let j = 0; j < kids.length; j++) if (kids[j].tag === "Condition") conds.push(kids[j]);
  }
  if (conds.length === 0) return;
  const name = n.attrs.Name;
  let color = quote(el.font.color as string);
  let bold = el.font.bold ? "true" : "false";
  let colored = false;
  let bolded = false;
  for (let i = conds.length - 1; i >= 0; i--) {
    const c = conds[i].attrs;
    const expr = c.Expression || "";
    const r = convertCondition(expr, ctx.sourceNames, textContext(ctx, band));
    if ("error" in r) {
      issue(ctx, "warning", "Highlight condition is not converted (" + r.error + ")", band.name, name, expr);
      continue;
    }
    const raw = c["TextFill.Color"] !== undefined ? c["TextFill.Color"] : c.TextColor;
    // FastReport's highlight text colour defaults to red
    const to = colorAttr(raw, "#ff0000", unknownColor(ctx, band, name));
    color = "If(" + r.code + ", " + quote(to) + ", " + color + ")";
    colored = true;
    if (c.ApplyFont === "true" && parseFont(c.Font).bold !== el.font.bold) {
      bold = "If(" + r.code + ", " + (parseFont(c.Font).bold ? "true" : "false") + ", " + bold + ")";
      bolded = true;
    }
    if (c["Fill.Color"] !== undefined || c.ApplyFill === "true") issue(ctx, "info", "Highlight fill colour is not converted", band.name, name, expr);
  }
  if (!colored) return;
  const exprs: Record<string, string> = el.expressions || {};
  exprs["font.color"] = "=" + color;
  if (bolded) exprs["font.bold"] = "=" + bold;
  el.expressions = exprs;
}

function textObject(ctx: ConvCtx, n: XNode, band: BandInfo): string {
  const a = n.attrs;
  const el = make(ctx, "text", a, "text");
  const font = parseFont(a.Font);
  const bad = unknownColor(ctx, band, a.Name);
  // the designer writes the text colour as TextFill.Color; older hand-written templates use TextColor
  const textColor = a["TextFill.Color"] !== undefined ? a["TextFill.Color"] : a.TextColor;
  el.font = { family: "Sarabun", size: font.size, bold: font.bold, italic: font.italic, underline: font.underline, color: colorAttr(textColor, "#000000", bad) };
  el.backgroundColor = colorAttr(a["Fill.Color"], "transparent", bad);
  const borders: Borders | undefined = parseBorders(a, bad);
  if (borders) el.borders = borders;
  el.padding = padding(a.Padding);
  el.horizontalAlign = horz(a.HorzAlign);
  el.verticalAlign = vert(a.VertAlign);
  el.wordWrap = a.WordWrap !== "false";
  el.autoSize = a.CanGrow === "true";
  if (a.CanShrink === "true") el.canShrink = true;
  if (a.VisibleExpression) {
    const visible = visibleExpression(ctx, a.VisibleExpression, band, a.Name);
    if (visible) el.expressions = { visible };
  }
  if (a.HideZeros === "true") el.hideZeros = true;
  if (a.AutoShrink === "FontSize") {
    el.autoShrink = true;
    el.autoShrinkMinSize = num(a.AutoShrinkMinSize, 6);
  } else if (a.AutoShrink !== undefined && a.AutoShrink !== "None") {
    issue(ctx, "info", "AutoShrink " + a.AutoShrink + " is not converted; long text is clipped instead of shrunk", band.name, a.Name);
  }

  let text = a.Text || "";
  if (a.TextRenderType === "HtmlTags") {
    const h = stripHtmlTags(text);
    text = h.text;
    if (h.lostFormatting) issue(ctx, "info", "HtmlTags: bold/italic/underline on part of the text is not converted; that part prints in the element's own font", band.name, a.Name);
    if (h.unknownTags.length > 0) issue(ctx, "warning", "HtmlTags: <" + h.unknownTags.join(">, <") + "> is not converted and prints as text", band.name, a.Name);
  }
  const r = convertText(text, formatOf(ctx, a, band), ctx.sourceNames, textContext(ctx, band));
  if (r.converted) {
    // One Text field: a formula replaces the label it used to sit beside (that label never printed).
    el.content = r.expression !== undefined ? r.expression : r.content !== undefined ? r.content : "";
    if (r.translated) translatedIssue(ctx, r.plain === true, "C# expression was translated to " + r.expression, band.name, a.Name, text);
  } else {
    el.content = text.replace(/\r\n/g, "\n");
    el.font.color = UNCONVERTED_RED;
    issue(ctx, "warning", "Text was not converted: " + (r.reason || "unsupported expression"), band.name, a.Name, text);
  }
  highlight(ctx, n, band, el);
  return store(ctx, el);
}

/** Check mark glyph (U+2713) and the one bundled font that has it (Sarabun, Noto, Prompt, Kanit, Liberation do not). */
const TICK = "\u2713";
const TICK_FONT = "IBM Plex Sans Thai";

/**
 * `CheckBoxObject` with `HideIfUnchecked="true"`: a box that prints only when checked is a check mark
 * in the same box, visible when the `Expression` holds. An always-printed box needs an empty square
 * as well, which is not converted.
 */
function checkBoxObject(ctx: ConvCtx, n: XNode, band: BandInfo): string | null {
  const a = n.attrs;
  if (a.HideIfUnchecked !== "true") {
    issue(ctx, "warning", "CheckBox without HideIfUnchecked is not converted", band.name, a.Name);
    return null;
  }
  const expr = a.Expression || "";
  if (!expr.trim()) {
    issue(ctx, "warning", "CheckBox has no Expression; it is not converted", band.name, a.Name);
    return null;
  }
  const r = convertCondition(expr, ctx.sourceNames, textContext(ctx, band));
  if ("error" in r) {
    issue(ctx, "warning", "CheckBox Expression is not converted (" + r.error + "); the box is not converted", band.name, a.Name, expr);
    return null;
  }
  let code = r.code;
  if (a.VisibleExpression) {
    const v = convertCondition(a.VisibleExpression, ctx.sourceNames, textContext(ctx, band));
    if ("error" in v) {
      issue(ctx, "warning", "CheckBox VisibleExpression is not converted (" + v.error + "); the box is not converted", band.name, a.Name, a.VisibleExpression);
      return null;
    }
    code = "(" + code + ") && (" + v.code + ")";
  }
  const el = make(ctx, "text", a, "checkBox");
  el.font = { family: TICK_FONT, size: Math.max(6, Math.floor(Math.min(el.width as number, el.height as number) * 0.8)), bold: false, italic: false, underline: false, color: "#000000" };
  el.backgroundColor = "transparent";
  el.padding = { left: 0, top: 0, right: 0, bottom: 0 };
  el.horizontalAlign = "center";
  el.verticalAlign = "middle";
  el.wordWrap = false;
  el.autoSize = false;
  el.content = TICK;
  el.expressions = { visible: "=" + code };
  issue(ctx, "warning", "CheckBox was converted to a check mark shown when =" + code + ". Check it", band.name, a.Name, expr);
  return store(ctx, el);
}

const SCOPE_BY_PREFIX: Array<[RegExp, "group" | "report"]> = [
  [/^group_/i, "group"],
  [/^sum_/i, "report"],
];

/** Scope of a total: its name prefix when it has one, otherwise the band it prints in. */
export function totalScope(name: string, bandType: string): "group" | "report" {
  for (let i = 0; i < SCOPE_BY_PREFIX.length; i++) if (SCOPE_BY_PREFIX[i][0].test(name)) return SCOPE_BY_PREFIX[i][1];
  return bandType === "groupHeader" || bandType === "groupFooter" ? "group" : "report";
}

/** `[Src.F] != "" ? 1 : 0` (or `!= null`), optionally parenthesised before the `?`. */
const COUNT_IF_SET = /^\(?\s*\[(\w+)\.(\w+)\]\s*!=\s*(?:""|null)\s*\)?\s*\?\s*1\s*:\s*0$/;

const AGG: Record<string, string> = { sum: "Sum", avg: "Avg", min: "Min", max: "Max", count: "Count" };

/** `[Total]` -> `Sum('Field', 'scope')`. The engine takes the field as a quoted name, not `{Field}`. */
/**
 * `exact`: the aggregate is what FastReport computes — Sum/Avg/Min/Max of a named field or of a
 * per-row number, or a count — so a condition on it (`[Total] == 0`) needs no review. Engine sums are
 * decimal-exact (formulaEngine decimalSum). A total inferred from its name is not exact.
 */
function resolveTotal(ctx: ConvCtx, name: string, band: BandInfo, scope: "group" | "report"): { code: string; exact?: boolean; int?: boolean } | { error: string } | null {
  // a count, or Sum/Min/Max of a whole-number column, is a whole number (`int`)
  const intOf = (fn: string, field: string | null) =>
    fn !== "Avg" && !!field && !!ctx.mainSource && !!ctx.intFields && ctx.intFields[ctx.mainSource + "." + field] === true;
  const t = ctx.totals[name];
  if (!t) return null;
  const type = (t.totalType || "Sum").toLowerCase();
  const fn = Object.prototype.hasOwnProperty.call(AGG, type) ? AGG[type] : undefined;
  if (!fn) return { error: "Total [" + name + "] has TotalType " + t.totalType + ", which has no designer function" };
  if (type === "count" && (!t.expression || t.expression === "0")) return { code: "Count('" + scope + "')", exact: true, int: true };

  let field: string | null = null;
  let inferred = false;
  let m = /^\[(\w+)\.(\w+)\]$/.exec(t.expression.trim());
  if (m) {
    if (m[1] !== ctx.mainSource) return { error: "Total [" + name + "] sums a field of '" + m[1] + "', which is not the main source" };
    field = m[2];
  } else if ((m = COUNT_IF_SET.exec(t.expression.trim())) && (type === "sum" || type === "count")) {
    // `[Src.F] != "" ? 1 : 0` counts the rows where F is set. Not Count('F'): the engine's Count
    // skips only null, and FastReport (ConvertNulls) reads null as "" and skips both.
    if (m[1] !== ctx.mainSource) return { error: "Total [" + name + "] counts a field of '" + m[1] + "', which is not the main source" };
    if (!ctx.inferredTotals[name]) {
      ctx.inferredTotals[name] = true;
      issue(ctx, "info", "Total [" + name + "] (" + t.expression + ") counts rows where '" + m[2] + "' is not empty", band.name);
    }
    return { code: "Sum('=If(({" + m[2] + '} ?? "") != "", 1, 0)\', \'' + scope + "')", exact: true, int: true };
  } else if (t.expression.trim() === "0" || t.expression.trim() === "") {
    const stem = name.replace(/^(sum|group|total|grp|avg|min|max|count)_/i, "");
    const cols = ctx.mainSource ? ctx.fields[ctx.mainSource] || [] : [];
    for (let i = 0; i < cols.length; i++) if (cols[i].toLowerCase() === stem.toLowerCase()) field = cols[i];
    inferred = true;
    // micro-report rewrites Sum_X (report summary) / Group_X (the only group footer) to a sum of X
    const kind = /^(Sum|Group)_/.exec(name);
    const printed =
      t.printService === true && field === stem && kind !== null &&
      (kind[1] === "Sum" ? band.type === "reportFooter" : band.type === "groupFooter" && ctx.groupFooterCount === 1);
    if (printed) {
      // own key: a correct use must not silence the warning for a later misplaced use
      if (!ctx.inferredTotals[name + "|printService"]) {
        ctx.inferredTotals[name + "|printService"] = true;
        issue(ctx, "info", "Total [" + name + "] has no expression in the template; the print service sums '" + field + "' (" + (scope === "group" ? "per group" : "report") + "), as converted", band.name);
      }
      return { code: fn + "('" + field + "', '" + scope + "')", exact: true, int: intOf(fn, field) };
    }
    if (field && !ctx.inferredTotals[name]) {
      ctx.inferredTotals[name] = true;
      issue(ctx, "warning", "Total [" + name + "] has no expression in the template; " + fn + " of '" + field + "' was inferred from its name. Check it", band.name);
    }
  } else if (type !== "count") {
    // a computed total: the aggregate evaluates the translated expression for every row
    const r = convertCondition(t.expression, ctx.sourceNames, {
      mainSource: ctx.mainSource,
      fieldKind: (src, f) => {
        const k = ctx.fieldTypes[src + "." + f];
        return k === "boolean" ? "string" : k;
      },
    });
    if ("error" in r) return { error: "Total [" + name + "] uses a C# expression (" + t.expression + ") that " + r.error };
    // a number per row (number fields joined by + - *, or a typed If) sums as FastReport does
    const numeric = r.arith === true || (r.plain && r.type === "n");
    if (!ctx.inferredTotals[name]) {
      ctx.inferredTotals[name] = true;
      issue(ctx, numeric ? "info" : "warning", "Total [" + name + "] (" + t.expression + ") became " + fn + " of =" + r.code + (numeric ? "" : ". Check it"), band.name);
    }
    const code = fn + "(" + quote("=" + r.code) + ", '" + scope + "')";
    return numeric ? { code, exact: true } : { code };
  } else {
    return { error: "Total [" + name + "] uses a C# expression (" + t.expression + ")" };
  }
  if (!field && /^p_/i.test(name)) return { error: "[" + name + "] is a filter value the print service fills in; use [Param.<Control>] from the filter block" };
  if (!field) return { error: "Total [" + name + "] has no field to " + fn.toLowerCase() };
  const code = fn + "('" + field + "', '" + scope + "')";
  return inferred ? { code } : { code, exact: true, int: type === "count" || intOf(fn, field) };
}

function pictureObject(ctx: ConvCtx, n: XNode, band: BandInfo): string {
  const a = n.attrs;
  const el = make(ctx, "image", a, "image");
  const mode = a.SizeMode;
  el.objectFit = mode === "StretchImage" ? "fill" : "contain";
  const col = a.DataColumn;
  if (col) {
    if (col === "ADMIN_Bu.BuLogo") el.dataField = "[BU.Logo]";
    else {
      const m = /^([A-Za-z_]\w*)\.(\w+)$/.exec(col);
      const code = m ? fieldCode(m[1], m[2], ctx.sourceNames, ctx.mainSource) : null;
      if (code) el.dataField = code;
      else issue(ctx, "warning", "Picture binding '" + col + "' was not converted", band.name, a.Name, col);
    }
  } else {
    issue(ctx, "warning", "Picture has no data binding; its image was not carried over", band.name, a.Name);
  }
  return store(ctx, el);
}

function lineObject(ctx: ConvCtx, n: XNode, band: BandInfo): string {
  const a = n.attrs;
  const el = make(ctx, "line", a, "line");
  const w = num(a.Width, 0);
  const h = num(a.Height, 0);
  const look = borderLook(a, unknownColor(ctx, band, a.Name));
  el.color = look.color;
  el.lineWidth = look.width;
  el.style = look.style;
  if (h === 0) {
    el.direction = "horizontal";
    el.height = 1;
  } else if (w === 0) {
    el.direction = "vertical";
    el.width = 1;
  } else {
    el.direction = "diagonal";
  }
  return store(ctx, el);
}

function shapeObject(ctx: ConvCtx, n: XNode, band: BandInfo): string {
  const a = n.attrs;
  const el = make(ctx, "rectangle", a, "shape");
  const bad = unknownColor(ctx, band, a.Name);
  const look = borderLook(a, bad);
  el.fillColor = colorAttr(a["Fill.Color"], "transparent", bad);
  el.borderColor = look.color;
  el.borderWidth = look.width;
  const shape = a.Shape || "Rectangle";
  if (shape === "RoundRectangle") el.borderRadius = num(a.Curve, 0);
  else if (shape !== "Rectangle") issue(ctx, "info", "Shape '" + shape + "' is drawn as a rectangle", band.name, a.Name);
  return store(ctx, el);
}

/** Band-level `Border.Lines`, drawn as elements because designer bands carry no border. */
export function bandBorderElements(ctx: ConvCtx, n: XNode, band: BandInfo, width: number, height: number): string[] {
  const edges = borderEdges(n.attrs["Border.Lines"]);
  if (edges.length === 0) return [];
  const look = borderLook(n.attrs, unknownColor(ctx, band, undefined));
  const ids: string[] = [];
  const mk = (suffix: string, type: ElementType): Obj => {
    const el = make(ctx, type, { Name: band.id + suffix }, "border");
    return el;
  };
  if (edges.length === 4) {
    const el = mk("Border", "rectangle");
    el.x = 0;
    el.y = 0;
    el.width = round2(width);
    el.height = round2(height);
    el.fillColor = "transparent";
    el.borderColor = look.color;
    el.borderWidth = look.width;
    ids.push(store(ctx, el));
    return ids;
  }
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const horizontal = e === "top" || e === "bottom";
    const el = mk("Border" + e.charAt(0).toUpperCase() + e.substring(1), "line");
    el.color = look.color;
    el.lineWidth = look.width;
    el.style = look.style;
    el.direction = horizontal ? "horizontal" : "vertical";
    el.x = e === "right" ? round2(width - 1) : 0;
    el.y = e === "bottom" ? round2(height - 1) : 0;
    el.width = horizontal ? round2(width) : 1;
    el.height = horizontal ? 1 : round2(height);
    ids.push(store(ctx, el));
  }
  return ids;
}

/** Convert one child of a band; returns the element id, or null (with an issue) when not convertible. */
export function convertObject(ctx: ConvCtx, n: XNode, band: BandInfo): string | null {
  switch (n.tag) {
    case "TextObject":
      return textObject(ctx, n, band);
    case "PictureObject":
      return pictureObject(ctx, n, band);
    case "LineObject":
      return lineObject(ctx, n, band);
    case "ShapeObject":
      return shapeObject(ctx, n, band);
    case "CheckBoxObject":
      return checkBoxObject(ctx, n, band);
    default:
      issue(ctx, "info", "not converted: " + n.tag, band.name, n.attrs.Name);
      return null;
  }
}

export interface PlainText {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Static text, or a `=formula` when it starts with `=`. */
  text: string;
  size: number;
  bold: boolean;
  align: "left" | "right";
  /** Wrap long values onto more lines (growing the element) instead of clipping. */
  wrap?: boolean;
}

/** A single-line text element the converter adds itself (the baked print header). */
export function addPlainText(ctx: ConvCtx, p: PlainText): string {
  const el = make(ctx, "text", { Name: p.name, Left: String(p.x), Top: String(p.y), Width: String(p.width), Height: String(p.height) }, "text");
  el.font = { family: "Sarabun", size: p.size, bold: p.bold, italic: false, underline: false, color: "#000000" };
  el.horizontalAlign = p.align;
  el.verticalAlign = "top";
  el.wordWrap = !!p.wrap;
  el.autoSize = !!p.wrap;
  el.content = p.text;
  return store(ctx, el);
}

/** A QR code the converter adds itself; `value` may be a `[Param]` token resolved at print time. */
export function addQrCode(ctx: ConvCtx, p: { name: string; x: number; y: number; size: number; value: string }): string {
  const el = make(ctx, "qrcode", { Name: p.name, Left: String(p.x), Top: String(p.y), Width: String(p.size), Height: String(p.size) }, "qr");
  el.value = p.value;
  el.errorLevel = "L";
  el.size = p.size;
  return store(ctx, el);
}
