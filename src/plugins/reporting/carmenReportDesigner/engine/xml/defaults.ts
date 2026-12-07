/**
 * Defaults for the CarmenReport XML dialect. Values come from utils/elementFactory.ts (via
 * createElement) so the dialect never drifts from what the designer creates.
 */
import { createElement } from "../../utils/elementFactory";
import type { Band, ElementType, PageSettings, Report, ReportElement, ReportPage } from "../../types";

export const ELEMENT_TYPES: ElementType[] = [
  "text", "rectangle", "line", "image", "barcode", "qrcode", "chart", "table", "subreport", "crosstab",
];

/** Keys that are always written (or have no meaningful default): never omitted, never filled. */
export const ALWAYS_WRITTEN = ["id", "type", "x", "y", "width", "height", "name", "zOrder", "content", "chartData", "tableData"];

/** Optional string keys that have no default but are written as attributes. */
export const OPTIONAL_STRING_KEYS = ["dataField", "expression", "reportId", "reportPath", "masterField", "childField"];

/**
 * Optional boolean ("b") / number ("n") element attributes that are not in the defaults: absent means
 * off, so adding one leaves the frozen defaults and every golden untouched. A parser older than a key
 * rejects it as an unknown attribute — ship report-render before the editor that writes it.
 */
export const OPTIONAL_TYPED_KEYS: Record<string, "b" | "n"> = { autoShrink: "b", autoShrinkMinSize: "n" };

/** Struct-valued element keys written as child elements. */
export const STRUCT_KEYS = ["font", "borders", "padding"];

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  width: 794,
  height: 1123,
  orientation: "portrait",
  marginTop: 40,
  marginBottom: 40,
  marginLeft: 40,
  marginRight: 40,
  columns: 1,
  columnGap: 0,
};

export const DEFAULT_BAND = { backgroundColor: "transparent", visible: true } as const;

const cache: Record<string, Record<string, unknown>> = {};

/** A full default element of `type` (template for value types and omitted attributes). */
export function defaultElement(type: ElementType): Record<string, unknown> {
  if (!cache[type]) cache[type] = createElement(type, 0, 0) as unknown as Record<string, unknown>;
  return cache[type];
}

export function isElementType(v: string): v is ElementType {
  return ELEMENT_TYPES.indexOf(v as ElementType) >= 0;
}


/**
 * Every default the dialect omits from stored XML, as plain JSON: the element defaults per type
 * (minus keys that are always written), the page settings and the band defaults. Compared against
 * defaults.frozen.json by `bun run check:report-engine`.
 */
export function defaultsSnapshot(): Record<string, unknown> {
  const elements: Record<string, unknown> = {};
  for (let i = 0; i < ELEMENT_TYPES.length; i++) {
    const def = defaultElement(ELEMENT_TYPES[i]);
    const o: Record<string, unknown> = {};
    const keys = Object.keys(def).sort();
    for (let j = 0; j < keys.length; j++) if (ALWAYS_WRITTEN.indexOf(keys[j]) < 0) o[keys[j]] = def[keys[j]];
    elements[ELEMENT_TYPES[i]] = o;
  }
  return JSON.parse(JSON.stringify({ elements, pageSettings: DEFAULT_PAGE_SETTINGS, band: DEFAULT_BAND })) as Record<string, unknown>;
}

/* ─── normalizeReport ─── */

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function normalizeElement(el: ReportElement): ReportElement {
  const src = el as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const def = isElementType(String(src.type)) ? defaultElement(src.type as ElementType) : null;
  if (def) {
    const dk = Object.keys(def);
    for (let i = 0; i < dk.length; i++) {
      if (ALWAYS_WRITTEN.indexOf(dk[i]) >= 0) continue;
      out[dk[i]] = clone(def[dk[i]]);
    }
  }
  const keys = Object.keys(src);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = src[k];
    if (v === undefined) continue;
    if (def && (k === "font" || k === "padding") && isObj(v) && isObj(def[k])) {
      out[k] = { ...(def[k] as object), ...v };
    } else {
      out[k] = v;
    }
  }
  return out as unknown as ReportElement;
}

function normalizeBand(b: Band): Band {
  return { ...DEFAULT_BAND, ...b, elements: b.elements || [] } as Band;
}

function normalizePage(p: ReportPage): ReportPage {
  return { ...p, pageSettings: { ...DEFAULT_PAGE_SETTINGS, ...p.pageSettings }, bands: (p.bands || []).map(normalizeBand) };
}

/** Fill every default; the comparison form for the XML round trip. Returns a fresh, JSON-clean object. */
export function normalizeReport(report: Report): Report {
  const elements: Record<string, ReportElement> = {};
  const src = report.elements || {};
  const ids = Object.keys(src);
  for (let i = 0; i < ids.length; i++) elements[ids[i]] = normalizeElement(src[ids[i]]);
  const styles = (report.styles || []).map((s) => {
    const o: Record<string, unknown> = { ...s };
    if (isObj(o.font)) o.font = { ...(defaultElement("text").font as object), ...o.font };
    if (isObj(o.padding)) o.padding = { ...(defaultElement("text").padding as object), ...o.padding };
    return o;
  });
  const out: Record<string, unknown> = {
    ...report,
    pageSettings: { ...DEFAULT_PAGE_SETTINGS, ...report.pageSettings },
    bands: (report.bands || []).map(normalizeBand),
    elements,
    dataSources: (report.dataSources || []).map((d) => ({ ...d, fields: d.fields || [] })),
    parameters: report.parameters || [],
    styles,
    variables: report.variables || {},
  };
  if (report.pages) out.pages = report.pages.map(normalizePage);
  return clone(out) as unknown as Report;
}
