/**
 * Report -> CarmenReport XML. DOM-free; ES5 target (index loops only).
 *
 * Layout: <CarmenReport> children are <Page>, <DataSources>, <Parameters>, <Styles>, <Variables>,
 * <Overlay>, <Band>..., <Pages>, <Unplaced>. An element is written in full at the first band that
 * lists it (live bands, then pages[].bands); later references are <Ref id="..."/>.
 */
import type { Band, Report, ReportElement, ReportPage } from "../../types";
import { ALWAYS_WRITTEN, defaultElement, isElementType, OPTIONAL_STRING_KEYS, OPTIONAL_TYPED_KEYS } from "./defaults";
import {
  BAND_ATTRS, DATASOURCE_ATTRS, EDGES, EDGE_ATTRS, ELEMENT_JSON_CHILDREN, FIELD_ATTRS, FONT_ATTRS, OVERLAY_ATTRS,
  PADDING_ATTRS, PAGE_ATTRS, PARAM_ATTRS, REPORT_ATTRS, ROOT_TAG, STYLE_ATTRS,
} from "./parse";

interface X {
  tag: string;
  attrs: Array<[string, string]>;
  kids: X[];
  /** Defined => text-bearing element: rendered compactly, never indented. */
  text?: string;
}

type Obj = Record<string, unknown>;
type TypeMap = Record<string, "s" | "n" | "b">;

const TYPE_TO_TAG: Record<string, string> = {
  text: "Text", rectangle: "Rectangle", line: "Line", image: "Image", barcode: "Barcode", qrcode: "QRCode",
  chart: "Chart", table: "Table", subreport: "Subreport", crosstab: "CrossTab",
};

/**
 * XML 1.0 cannot carry U+0000-U+0008, U+000B, U+000C, U+000E-U+001F, U+FFFE, U+FFFF or a lone
 * surrogate, not even as a character reference; Go's encoding/xml rejects the whole document.
 * They are dropped on write. Surrogate pairs (astral characters) are kept whole.
 */
function esc(s: string, attr: boolean): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += s.charAt(i) + s.charAt(i + 1);
        i++;
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) continue;
    if ((code < 0x20 && code !== 9 && code !== 10 && code !== 13) || code === 0xfffe || code === 0xffff) continue;
    const c = s.charAt(i);
    if (c === "&") out += "&amp;";
    else if (c === "<") out += "&lt;";
    else if (c === ">") out += "&gt;";
    else if (c === '"') out += "&quot;";
    else if (c === "'") out += "&apos;";
    else if (c === "\r") out += "&#13;";
    else if (attr && c === "\n") out += "&#10;";
    else if (attr && c === "\t") out += "&#9;";
    else out += c;
  }
  return out;
}

function render(x: X, indent: string, compact: boolean): string {
  let open = "<" + x.tag;
  for (let i = 0; i < x.attrs.length; i++) open += " " + x.attrs[i][0] + '="' + esc(x.attrs[i][1], true) + '"';
  if (x.text !== undefined) {
    if (x.kids.length === 0 && x.text === "") return open + "/>";
    let body = "";
    for (let i = 0; i < x.kids.length; i++) body += render(x.kids[i], "", true);
    return open + ">" + body + esc(x.text, false) + "</" + x.tag + ">";
  }
  if (x.kids.length === 0) return open + "/>";
  if (compact) {
    let body = "";
    for (let i = 0; i < x.kids.length; i++) body += render(x.kids[i], "", true);
    return open + ">" + body + "</" + x.tag + ">";
  }
  let body = "";
  for (let i = 0; i < x.kids.length; i++) body += indent + "  " + render(x.kids[i], indent + "  ", false) + "\n";
  return open + ">\n" + body + indent + "</" + x.tag + ">";
}

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function kindOf(v: unknown): "s" | "n" | "b" | null {
  const t = typeof v;
  if (t === "string") return "s";
  if (t === "number" && isFinite(v as number)) return "n";
  if (t === "boolean") return "b";
  return null;
}

function json(tag: string, v: unknown): X {
  return { tag, attrs: [], kids: [], text: JSON.stringify(v) };
}

function extra(key: string, v: unknown): X {
  return { tag: "Extra", attrs: [["name", key]], kids: [], text: JSON.stringify(v) };
}

/** Attributes of `obj` for the keys in `types`; keys with a wrong value type are reported in `bad`. */
function attrsOf(obj: Obj, types: TypeMap, omit?: Obj): { attrs: Array<[string, string]>; bad: string[] } {
  const attrs: Array<[string, string]> = [];
  const bad: string[] = [];
  const keys = Object.keys(types);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = obj[k];
    if (v === undefined) continue;
    if (kindOf(v) !== types[k]) {
      bad.push(k);
      continue;
    }
    if (omit && omit[k] === v) continue;
    attrs.push([k, String(v)]);
  }
  return { attrs, bad };
}

/** A node for `obj`: typed attributes plus <Extra> for every other key not in `handled`. */
function node(tag: string, obj: Obj, types: TypeMap, handled: string[]): X {
  const { attrs, bad } = attrsOf(obj, types);
  const x: X = { tag, attrs, kids: [] };
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (obj[k] === undefined) continue;
    if (bad.indexOf(k) >= 0 || (!Object.prototype.hasOwnProperty.call(types, k) && handled.indexOf(k) < 0)) x.kids.push(extra(k, obj[k]));
  }
  return x;
}

function validStruct(v: unknown, types: TypeMap): v is Obj {
  if (!isObj(v)) return false;
  const keys = Object.keys(v);
  for (let i = 0; i < keys.length; i++) {
    if (!Object.prototype.hasOwnProperty.call(types, keys[i]) || kindOf(v[keys[i]]) !== types[keys[i]]) return false;
  }
  return true;
}

function validBorders(v: unknown): v is Obj {
  if (!isObj(v)) return false;
  const keys = Object.keys(v);
  for (let i = 0; i < keys.length; i++) {
    if (EDGES.indexOf(keys[i]) < 0 || !validStruct(v[keys[i]], EDGE_ATTRS)) return false;
  }
  return true;
}

function bordersNode(b: Obj): X {
  const x: X = { tag: "Borders", attrs: [], kids: [] };
  for (let i = 0; i < EDGES.length; i++) {
    const e = b[EDGES[i]];
    if (e === undefined) continue;
    x.kids.push({ tag: EDGES[i].charAt(0).toUpperCase() + EDGES[i].slice(1), attrs: attrsOf(e as Obj, EDGE_ATTRS).attrs, kids: [] });
  }
  return x;
}

function elementNode(el: ReportElement): X {
  const src = el as unknown as Obj;
  const type = String(src.type);
  const tpl = isElementType(type) ? defaultElement(type) : {};
  const x: X = { tag: TYPE_TO_TAG[type] || "Text", attrs: [], kids: [] };
  const jsonKeys: Obj = {};
  const keys = Object.keys(src);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = src[k];
    if (v === undefined || k === "type") continue;
    if (k === "content" && type === "text" && typeof v === "string") {
      x.text = v;
    } else if (k === "font" || k === "padding") {
      const types = k === "font" ? FONT_ATTRS : PADDING_ATTRS;
      if (!validStruct(v, types) || !isObj(tpl[k])) {
        x.kids.push(extra(k, v));
        continue;
      }
      const a = attrsOf(v, types, tpl[k] as Obj).attrs;
      if (a.length > 0) x.kids.push({ tag: k === "font" ? "Font" : "Padding", attrs: a, kids: [] });
    } else if (k === "borders") {
      if (!validBorders(v)) x.kids.push(extra(k, v));
      else if (JSON.stringify(v) !== JSON.stringify(tpl.borders)) x.kids.push(bordersNode(v));
    } else if (k === "parameters" && JSON.stringify(v) === JSON.stringify(tpl.parameters)) {
      continue;
    } else if (Object.prototype.hasOwnProperty.call(jsonKeysByProp, k)) {
      jsonKeys[k] = v;
    } else if (Object.prototype.hasOwnProperty.call(tpl, k) && kindOf(v) !== null && typeof v === typeof tpl[k]) {
      if (ALWAYS_WRITTEN.indexOf(k) < 0 && v === tpl[k]) continue;
      x.attrs.push([k, String(v)]);
    } else if (OPTIONAL_STRING_KEYS.indexOf(k) >= 0 && typeof v === "string") {
      x.attrs.push([k, v]);
    } else if (
      Object.prototype.hasOwnProperty.call(OPTIONAL_TYPED_KEYS, k) &&
      typeof v === (OPTIONAL_TYPED_KEYS[k] === "b" ? "boolean" : "number")
    ) {
      x.attrs.push([k, String(v)]);
    } else {
      x.kids.push(extra(k, v));
    }
  }
  const jk = Object.keys(ELEMENT_JSON_CHILDREN);
  for (let i = 0; i < jk.length; i++) {
    const prop = ELEMENT_JSON_CHILDREN[jk[i]];
    if (jsonKeys[prop] !== undefined) x.kids.push(json(jk[i], jsonKeys[prop]));
  }
  return x;
}

const jsonKeysByProp: Obj = (() => {
  const o: Obj = {};
  const k = Object.keys(ELEMENT_JSON_CHILDREN);
  for (let i = 0; i < k.length; i++) o[ELEMENT_JSON_CHILDREN[k[i]]] = true;
  return o;
})();

function bandNode(band: Band, report: Report, written: Record<string, boolean>): X {
  const b = band as unknown as Obj;
  const x = node("Band", b, BAND_ATTRS, ["elements", "sortExpressions", "expressions"]);
  // omit default-equal attributes the parser re-fills
  x.attrs = x.attrs.filter((a) => !((a[0] === "backgroundColor" && a[1] === "transparent") || (a[0] === "visible" && a[1] === "true")));
  const ids = Array.isArray(b.elements) ? (b.elements as string[]) : [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const el = report.elements ? report.elements[id] : undefined;
    if (!el || written[id]) {
      x.kids.push({ tag: "Ref", attrs: [["id", id]], kids: [] });
    } else {
      written[id] = true;
      x.kids.push(elementNode(el));
    }
  }
  if (b.sortExpressions !== undefined) x.kids.push(json("SortExpressions", b.sortExpressions));
  if (b.expressions !== undefined) x.kids.push(json("Expressions", b.expressions));
  return x;
}

function fontLike(tag: string, obj: Obj, kids: X[], handled: string[]): X {
  const x = node(tag, obj, STYLE_ATTRS, handled);
  x.kids = kids.concat(x.kids);
  return x;
}

/** Serialize a report to CarmenReport XML. */
export function serializeReportXml(report: Report): string {
  const r = report as unknown as Obj;
  const root = node(ROOT_TAG, r, REPORT_ATTRS, [
    "pageSettings", "bands", "elements", "dataSources", "parameters", "styles", "variables", "overlay", "pages",
  ]);
  const written: Record<string, boolean> = {};
  const extras = root.kids;
  root.kids = [];
  if (isObj(r.pageSettings)) root.kids.push({ tag: "Page", attrs: attrsOf(r.pageSettings, PAGE_ATTRS).attrs, kids: [] });

  const sources: X[] = [];
  const dsl = Array.isArray(r.dataSources) ? (r.dataSources as Obj[]) : [];
  for (let i = 0; i < dsl.length; i++) {
    const d = dsl[i];
    const x = node("DataSource", d, DATASOURCE_ATTRS, ["fields", "data", "headers"]);
    if (Array.isArray(d.fields)) {
      for (let j = 0; j < d.fields.length; j++) x.kids.push({ tag: "Field", attrs: attrsOf(d.fields[j] as Obj, FIELD_ATTRS).attrs, kids: [] });
    }
    if (d.data !== undefined && d.type !== "dataset") x.kids.push(json("Data", d.data));
    if (d.headers !== undefined) x.kids.push(json("Headers", d.headers));
    sources.push(x);
  }
  root.kids.push({ tag: "DataSources", attrs: [], kids: sources });

  const pl = Array.isArray(r.parameters) ? (r.parameters as Obj[]) : [];
  if (pl.length > 0) {
    root.kids.push({
      tag: "Parameters", attrs: [], kids: pl.map((p) => {
        const x = node("Parameter", p, PARAM_ATTRS, ["defaultValue", "options"]);
        if (p.defaultValue !== undefined) x.kids.push(json("DefaultValue", p.defaultValue));
        if (p.options !== undefined) x.kids.push(json("Options", p.options));
        return x;
      }),
    });
  }

  const sl = Array.isArray(r.styles) ? (r.styles as Obj[]) : [];
  if (sl.length > 0) {
    root.kids.push({
      tag: "Styles", attrs: [], kids: sl.map((s) => {
        const kids: X[] = [];
        const extraKeys: string[] = ["font", "padding", "borders"];
        if (validStruct(s.font, FONT_ATTRS)) kids.push({ tag: "Font", attrs: attrsOf(s.font, FONT_ATTRS).attrs, kids: [] });
        if (validStruct(s.padding, PADDING_ATTRS)) kids.push({ tag: "Padding", attrs: attrsOf(s.padding, PADDING_ATTRS).attrs, kids: [] });
        if (validBorders(s.borders)) kids.push(bordersNode(s.borders));
        const x = fontLike("Style", s, kids, extraKeys);
        for (let i = 0; i < extraKeys.length; i++) {
          const v = s[extraKeys[i]];
          const ok = extraKeys[i] === "font" ? validStruct(v, FONT_ATTRS) : extraKeys[i] === "padding" ? validStruct(v, PADDING_ATTRS) : validBorders(v);
          if (v !== undefined && !ok) x.kids.push(extra(extraKeys[i], v));
        }
        return x;
      }),
    });
  }

  if (isObj(r.variables) && Object.keys(r.variables).length > 0) root.kids.push(json("Variables", r.variables));
  if (isObj(r.overlay)) root.kids.push({ tag: "Overlay", attrs: attrsOf(r.overlay, OVERLAY_ATTRS).attrs, kids: [] });

  const bands = Array.isArray(r.bands) ? (r.bands as Band[]) : [];
  for (let i = 0; i < bands.length; i++) root.kids.push(bandNode(bands[i], report, written));

  if (Array.isArray(r.pages)) {
    const pages: X[] = [];
    const pgs = r.pages as ReportPage[];
    for (let i = 0; i < pgs.length; i++) {
      const p = pgs[i] as unknown as Obj;
      const ps = isObj(p.pageSettings) ? p.pageSettings : {};
      const attrs: Array<[string, string]> = [];
      if (typeof p.id === "string") attrs.push(["id", p.id]);
      if (typeof p.name === "string") attrs.push(["name", p.name]);
      const x: X = { tag: "DesignPage", attrs: attrs.concat(attrsOf(ps, PAGE_ATTRS).attrs), kids: [] };
      const pb = Array.isArray(p.bands) ? (p.bands as Band[]) : [];
      for (let j = 0; j < pb.length; j++) x.kids.push(bandNode(pb[j], report, written));
      pages.push(x);
    }
    root.kids.push({ tag: "Pages", attrs: [], kids: pages });
  }

  const unplaced: X[] = [];
  const ids = Object.keys(report.elements || {});
  for (let i = 0; i < ids.length; i++) if (!written[ids[i]]) unplaced.push(elementNode(report.elements[ids[i]]));
  if (unplaced.length > 0) root.kids.push({ tag: "Unplaced", attrs: [], kids: unplaced });

  root.kids = root.kids.concat(extras);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + render(root, "", false) + "\n";
}
