/** FastReport page objects (TextObject, PictureObject, LineObject, ShapeObject) -> designer elements. */
import type { Borders, ElementType, ReportElement } from "../../types";
import { defaultElement } from "../../engine/xml/defaults";
import { convertText, fieldCode, type FrxFormat } from "./text";
import { issue, uniqueId, type ConvCtx } from "./ctx";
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
  return el;
}

function store(ctx: ConvCtx, el: Obj): string {
  ctx.elements[el.id] = el as unknown as ReportElement;
  return el.id as string;
}

function unknownColor(ctx: ConvCtx, band: BandInfo, name: string | undefined): (raw: string) => void {
  return (raw) => issue(ctx, "warning", "Colour '" + raw + "' is not known; a default was used", band.name, name);
}

function formatOf(ctx: ConvCtx, a: Record<string, string>, band: BandInfo): FrxFormat | null {
  const f = a.Format;
  if (!f) return null;
  if (f === "Number") {
    const digits = Math.max(0, Math.floor(num(a["Format.DecimalDigits"], 2)));
    let mask = "#,##0";
    if (digits > 0) {
      mask += ".";
      for (let i = 0; i < digits; i++) mask += "0";
    }
    return { kind: "Number", mask };
  }
  if (f === "Date") return { kind: "Date", mask: "dd/MM/yyyy" };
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

function textObject(ctx: ConvCtx, n: XNode, band: BandInfo, scopeFor: (name: string) => "group" | "report"): string {
  const a = n.attrs;
  const el = make(ctx, "text", a, "text");
  const font = parseFont(a.Font);
  const bad = unknownColor(ctx, band, a.Name);
  el.font = { family: "Sarabun", size: font.size, bold: font.bold, italic: font.italic, underline: font.underline, color: colorAttr(a.TextColor, "#000000", bad) };
  el.backgroundColor = colorAttr(a["Fill.Color"], "transparent", bad);
  const borders: Borders | undefined = parseBorders(a, bad);
  if (borders) el.borders = borders;
  el.padding = padding(a.Padding);
  el.horizontalAlign = horz(a.HorzAlign);
  el.verticalAlign = vert(a.VertAlign);
  el.wordWrap = a.WordWrap !== "false";
  el.autoSize = a.CanGrow === "true";
  if (a.VisibleExpression) issue(ctx, "warning", "VisibleExpression is not converted; the element is always shown", band.name, a.Name, a.VisibleExpression);

  const text = a.Text || "";
  const r = convertText(text, formatOf(ctx, a, band), ctx.sourceNames, {
    mainSource: ctx.mainSource,
    resolveTotal: (name) => resolveTotal(ctx, name, band, scopeFor(name)),
    fieldKind: (src, field) => {
      const k = ctx.fieldTypes[src + "." + field];
      return k === "boolean" ? "string" : k;
    },
  });
  if (r.converted) {
    el.content = r.content !== undefined ? r.content : "";
    if (r.expression !== undefined) el.expression = r.expression;
    if (r.translated) issue(ctx, "warning", "C# expression was translated to " + r.expression + ". Check it", band.name, a.Name, text);
  } else {
    el.content = text.replace(/\r\n/g, "\n");
    el.font.color = UNCONVERTED_RED;
    issue(ctx, "warning", "Text was not converted: " + (r.reason || "unsupported expression"), band.name, a.Name, text);
  }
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
function resolveTotal(ctx: ConvCtx, name: string, band: BandInfo, scope: "group" | "report"): { code: string } | { error: string } | null {
  const t = ctx.totals[name];
  if (!t) return null;
  const type = (t.totalType || "Sum").toLowerCase();
  const fn = Object.prototype.hasOwnProperty.call(AGG, type) ? AGG[type] : undefined;
  if (!fn) return { error: "Total [" + name + "] has TotalType " + t.totalType + ", which has no designer function" };
  if (type === "count" && (!t.expression || t.expression === "0")) return { code: "Count('" + scope + "')" };

  let field: string | null = null;
  let m = /^\[(\w+)\.(\w+)\]$/.exec(t.expression.trim());
  if (m) {
    if (m[1] !== ctx.mainSource) return { error: "Total [" + name + "] sums a field of '" + m[1] + "', which is not the main source" };
    field = m[2];
  } else if ((m = COUNT_IF_SET.exec(t.expression.trim())) && (type === "sum" || type === "count")) {
    // `[Src.F] != "" ? 1 : 0` counts the rows where F is set: FastReport's way of writing Count
    if (m[1] !== ctx.mainSource) return { error: "Total [" + name + "] counts a field of '" + m[1] + "', which is not the main source" };
    if (!ctx.inferredTotals[name]) {
      ctx.inferredTotals[name] = true;
      issue(ctx, "warning", "Total [" + name + "] (" + t.expression + ") became Count of '" + m[2] + "', which also counts rows where it is an empty string. Check it", band.name);
    }
    return { code: "Count('" + m[2] + "', '" + scope + "')" };
  } else if (t.expression.trim() === "0" || t.expression.trim() === "") {
    const stem = name.replace(/^(sum|group|total|grp|avg|min|max|count)_/i, "");
    const cols = ctx.mainSource ? ctx.fields[ctx.mainSource] || [] : [];
    for (let i = 0; i < cols.length; i++) if (cols[i].toLowerCase() === stem.toLowerCase()) field = cols[i];
    if (field && !ctx.inferredTotals[name]) {
      ctx.inferredTotals[name] = true;
      issue(ctx, "warning", "Total [" + name + "] has no expression in the template; " + fn + " of '" + field + "' was inferred from its name. Check it", band.name);
    }
  } else {
    return { error: "Total [" + name + "] uses a C# expression (" + t.expression + ")" };
  }
  if (!field && /^p_/i.test(name)) return { error: "[" + name + "] is a filter value the print service fills in; use [Param.<Control>] from the filter block" };
  if (!field) return { error: "Total [" + name + "] has no field to " + fn.toLowerCase() };
  return { code: fn + "('" + field + "', '" + scope + "')" };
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
  const scopeFor = (name: string) => totalScope(name, band.type);
  switch (n.tag) {
    case "TextObject":
      return textObject(ctx, n, band, scopeFor);
    case "PictureObject":
      return pictureObject(ctx, n, band);
    case "LineObject":
      return lineObject(ctx, n, band);
    case "ShapeObject":
      return shapeObject(ctx, n, band);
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
  if (p.text.charAt(0) === "=") {
    el.content = "";
    el.expression = p.text;
  } else {
    el.content = p.text;
  }
  return store(ctx, el);
}
