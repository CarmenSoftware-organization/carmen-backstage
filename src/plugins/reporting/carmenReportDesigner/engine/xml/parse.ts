/**
 * CarmenReport XML -> Report. Hand-rolled, DOM-free (the engine also runs in Node under
 * micro-report). ES5 target: index loops only, no for...of over strings/collections.
 */
import type { Band, Report, ReportElement, ReportPage } from "../../types";
import { defaultElement, isElementType, normalizeReport, OPTIONAL_STRING_KEYS, OPTIONAL_TYPED_KEYS } from "./defaults";
import type { ElementType } from "../../types";

export class ReportXmlError extends Error {
  line: number;
  column: number;
  constructor(message: string, line: number, column: number) {
    super(`${message} (line ${line}, column ${column})`);
    this.name = "ReportXmlError";
    this.line = line;
    this.column = column;
    Object.setPrototypeOf(this, ReportXmlError.prototype);
  }
}

export const ROOT_TAG = "CarmenReport";

/* ─── Tokenizer / tree ─── */

interface XNode {
  name: string;
  attrs: Record<string, string>;
  kids: XNode[];
  text: string;
  offset: number;
}

function lineCol(src: string, offset: number): [number, number] {
  let line = 1;
  let col = 1;
  const end = Math.min(offset, src.length);
  for (let i = 0; i < end; i++) {
    if (src.charCodeAt(i) === 10) {
      line++;
      col = 1;
    } else col++;
  }
  return [line, col];
}

function fail(src: string, offset: number, message: string): never {
  const [l, c] = lineCol(src, offset);
  throw new ReportXmlError(message, l, c);
}

function isWs(c: number): boolean {
  return c === 32 || c === 9 || c === 10 || c === 13;
}

function fromCodePoint(cp: number): string {
  if (cp > 0xffff) {
    const v = cp - 0x10000;
    return String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
  }
  return String.fromCharCode(cp);
}

/** Decode entities in raw[from, to) of src. */
function decode(src: string, from: number, to: number): string {
  let out = "";
  let i = from;
  while (i < to) {
    const amp = src.indexOf("&", i);
    if (amp < 0 || amp >= to) {
      out += src.slice(i, to);
      break;
    }
    out += src.slice(i, amp);
    const semi = src.indexOf(";", amp);
    if (semi < 0 || semi >= to || semi - amp > 12) fail(src, amp, "Unterminated entity");
    const ent = src.slice(amp + 1, semi);
    if (ent === "amp") out += "&";
    else if (ent === "lt") out += "<";
    else if (ent === "gt") out += ">";
    else if (ent === "quot") out += '"';
    else if (ent === "apos") out += "'";
    else if (ent.charAt(0) === "#") {
      const hex = ent.charAt(1) === "x" || ent.charAt(1) === "X";
      const digits = hex ? ent.slice(2) : ent.slice(1);
      const cp = /^[0-9a-fA-F]+$/.test(digits) && (hex || /^[0-9]+$/.test(digits)) ? parseInt(digits, hex ? 16 : 10) : NaN;
      if (!(cp > 0) || !isXmlChar(cp)) fail(src, amp, `Invalid character reference &${ent};`);
      out += fromCodePoint(cp);
    } else fail(src, amp, `Unknown entity &${ent};`);
    i = semi + 1;
  }
  return out;
}

/** True when cp may appear in an XML 1.0 document (the Char production). */
function isXmlChar(cp: number): boolean {
  return (
    cp === 9 || cp === 10 || cp === 13 || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || (cp >= 0x10000 && cp <= 0x10ffff)
  );
}

/** Fail on the first character XML 1.0 forbids (Go's encoding/xml rejects them too). */
function checkChars(src: string): void {
  for (let i = 0; i < src.length; i++) {
    const code = src.charCodeAt(i);
    if (code >= 0x20 && code < 0xd800) continue;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < src.length ? src.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
        continue;
      }
    } else if (isXmlChar(code)) continue;
    fail(src, i, `Character U+${("0000" + code.toString(16).toUpperCase()).slice(-4)} is not allowed in XML`);
  }
}

function parseTree(src: string): XNode {
  checkChars(src);
  const n = src.length;
  let i = 0;
  let root: XNode | null = null;
  const stack: XNode[] = [];

  const skipMisc = (): boolean => {
    // Returns true when it consumed a declaration/comment at i.
    if (src.startsWith("<?", i)) {
      const end = src.indexOf("?>", i + 2);
      if (end < 0) fail(src, i, "Unterminated processing instruction");
      i = end + 2;
      return true;
    }
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i + 4);
      if (end < 0) fail(src, i, "Unterminated comment");
      i = end + 3;
      return true;
    }
    return false;
  };

  while (i < n) {
    const ch = src.charAt(i);
    if (ch !== "<") {
      let j = src.indexOf("<", i);
      if (j < 0) j = n;
      if (stack.length === 0) {
        for (let k = i; k < j; k++) if (!isWs(src.charCodeAt(k))) fail(src, k, "Text outside the root element");
      } else {
        stack[stack.length - 1].text += decode(src, i, j);
      }
      i = j;
      continue;
    }
    if (skipMisc()) continue;
    if (src.startsWith("<!", i)) fail(src, i, "DOCTYPE and CDATA are not supported");
    if (src.charAt(i + 1) === "/") {
      const close = src.indexOf(">", i);
      if (close < 0) fail(src, i, "Unterminated closing tag");
      const name = src.slice(i + 2, close).replace(/\s+$/, "");
      const top = stack.pop();
      if (!top) fail(src, i, `Unexpected closing tag </${name}>`);
      if (top.name !== name) fail(src, i, `Closing tag </${name}> does not match <${top.name}>`);
      i = close + 1;
      continue;
    }
    // Opening tag
    const start = i;
    i++;
    let nameEnd = i;
    while (nameEnd < n && !isWs(src.charCodeAt(nameEnd)) && src.charAt(nameEnd) !== ">" && src.charAt(nameEnd) !== "/") nameEnd++;
    const name = src.slice(i, nameEnd);
    if (!name) fail(src, start, "Missing element name");
    i = nameEnd;
    const node: XNode = { name, attrs: {}, kids: [], text: "", offset: start };
    let selfClose = false;
    for (;;) {
      while (i < n && isWs(src.charCodeAt(i))) i++;
      if (i >= n) fail(src, start, `Unterminated tag <${name}>`);
      const c = src.charAt(i);
      if (c === ">") {
        i++;
        break;
      }
      if (c === "/") {
        if (src.charAt(i + 1) !== ">") fail(src, i, "Expected '>' after '/'");
        selfClose = true;
        i += 2;
        break;
      }
      let ae = i;
      while (ae < n && !isWs(src.charCodeAt(ae)) && src.charAt(ae) !== "=" && src.charAt(ae) !== ">" && src.charAt(ae) !== "/") ae++;
      const an = src.slice(i, ae);
      if (!an) fail(src, i, "Malformed attribute");
      i = ae;
      while (i < n && isWs(src.charCodeAt(i))) i++;
      if (src.charAt(i) !== "=") fail(src, i, `Attribute ${an} has no value`);
      i++;
      while (i < n && isWs(src.charCodeAt(i))) i++;
      const q = src.charAt(i);
      if (q !== '"' && q !== "'") fail(src, i, `Attribute ${an} value must be quoted`);
      const ve = src.indexOf(q, i + 1);
      if (ve < 0) fail(src, i, `Unterminated value of attribute ${an}`);
      const lt = src.indexOf("<", i + 1);
      if (lt >= 0 && lt < ve) fail(src, lt, "'<' is not allowed in an attribute value");
      if (Object.prototype.hasOwnProperty.call(node.attrs, an)) fail(src, i, `Duplicate attribute ${an}`);
      node.attrs[an] = decode(src, i + 1, ve);
      i = ve + 1;
    }
    if (stack.length > 0) stack[stack.length - 1].kids.push(node);
    else if (root) fail(src, start, "More than one root element");
    else root = node;
    if (!selfClose) stack.push(node);
  }
  if (stack.length > 0) fail(src, stack[stack.length - 1].offset, `Element <${stack[stack.length - 1].name}> is not closed`);
  if (!root) fail(src, 0, "No root element");
  return root;
}

/* ─── Typed attribute reading ─── */

type Kind = "s" | "n" | "b";
type TypeMap = Record<string, Kind>;

export const REPORT_ATTRS: TypeMap = { id: "s", name: "s", version: "s", activePageId: "s" };
export const PAGE_ATTRS: TypeMap = {
  width: "n", height: "n", orientation: "s", marginTop: "n", marginBottom: "n", marginLeft: "n", marginRight: "n", columns: "n", columnGap: "n",
};
export const DESIGN_PAGE_ATTRS: TypeMap = { id: "s", name: "s", ...PAGE_ATTRS };
export const BAND_ATTRS: TypeMap = {
  id: "s", type: "s", height: "n", backgroundColor: "s", visible: "b", groupExpression: "s", newPageBefore: "b", newPageAfter: "b",
  repeatOnEveryPage: "b", printIf: "s", dataSourceId: "s", filterExpression: "s", keepTogether: "b", masterField: "s", childField: "s",
};
export const DATASOURCE_ATTRS: TypeMap = { id: "s", name: "s", type: "s", role: "s", datasetTemplateId: "s", url: "s", method: "s", body: "s", connectionString: "s", query: "s" };
export const FIELD_ATTRS: TypeMap = { name: "s", type: "s", path: "s" };
export const PARAM_ATTRS: TypeMap = { id: "s", name: "s", type: "s", prompt: "s", required: "b" };
export const STYLE_ATTRS: TypeMap = { id: "s", name: "s", backgroundColor: "s", horizontalAlign: "s", verticalAlign: "s" };
export const OVERLAY_ATTRS: TypeMap = { enabled: "b", src: "s", opacity: "n", printOnly: "b" };
export const FONT_ATTRS: TypeMap = { family: "s", size: "n", bold: "b", italic: "b", underline: "b", color: "s" };
export const PADDING_ATTRS: TypeMap = { top: "n", right: "n", bottom: "n", left: "n" };
export const EDGE_ATTRS: TypeMap = { style: "s", width: "n", color: "s" };
export const EDGES = ["top", "right", "bottom", "left"];

function readValue(src: string, node: XNode, key: string, kind: Kind): string | number | boolean {
  const raw = node.attrs[key];
  if (kind === "s") return raw;
  if (kind === "n") {
    const v = raw.trim() === "" ? NaN : Number(raw);
    if (isNaN(v)) fail(src, node.offset, `Attribute ${key} of <${node.name}> is not a number: "${raw}"`);
    return v;
  }
  if (raw !== "true" && raw !== "false") fail(src, node.offset, `Attribute ${key} of <${node.name}> must be true or false`);
  return raw === "true";
}

function readAttrs(src: string, node: XNode, types: TypeMap, into: Record<string, unknown>, skip?: string[]): void {
  const keys = Object.keys(node.attrs);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (skip && skip.indexOf(k) >= 0) continue;
    if (!Object.prototype.hasOwnProperty.call(types, k)) fail(src, node.offset, `Unknown attribute ${k} on <${node.name}>`);
    into[k] = readValue(src, node, k, types[k]);
  }
}

function readJson(src: string, node: XNode): unknown {
  try {
    return JSON.parse(node.text);
  } catch {
    return fail(src, node.offset, `<${node.name}> does not contain valid JSON`);
  }
}

function readExtra(src: string, node: XNode, into: Record<string, unknown>): void {
  const key = node.attrs.name;
  if (!key) fail(src, node.offset, "<Extra> needs a name attribute");
  into[key] = readJson(src, node);
}

function readStruct(src: string, node: XNode, types: TypeMap): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  readAttrs(src, node, types, o);
  return o;
}

function readBorders(src: string, node: XNode): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (let i = 0; i < node.kids.length; i++) {
    const k = node.kids[i];
    const edge = k.name.charAt(0).toLowerCase() + k.name.slice(1);
    if (EDGES.indexOf(edge) < 0) fail(src, k.offset, `Unexpected <${k.name}> inside <Borders>`);
    o[edge] = readStruct(src, k, EDGE_ATTRS);
  }
  return o;
}

/* ─── Elements ─── */

export const ELEMENT_JSON_CHILDREN: Record<string, string> = {
  ConditionalFormats: "conditionalFormats",
  Expressions: "expressions",
  PrintOn: "printOn",
  ChartData: "chartData",
  TableData: "tableData",
  ParameterMap: "parameters",
};

const TAG_TO_TYPE: Record<string, ElementType> = {
  Text: "text", Rectangle: "rectangle", Line: "line", Image: "image", Barcode: "barcode", QRCode: "qrcode",
  Chart: "chart", Table: "table", Subreport: "subreport", CrossTab: "crosstab",
};

function readElement(src: string, node: XNode): ReportElement {
  const type = TAG_TO_TYPE[node.name];
  if (!type || !isElementType(type)) fail(src, node.offset, `Unknown element <${node.name}>`);
  const tpl = defaultElement(type);
  const el: Record<string, unknown> = { type };
  const keys = Object.keys(node.attrs);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    let kind: Kind;
    if (k !== "type" && k !== "content" && Object.prototype.hasOwnProperty.call(tpl, k)) {
      const t = typeof tpl[k];
      if (t !== "string" && t !== "number" && t !== "boolean") fail(src, node.offset, `Attribute ${k} is not allowed on <${node.name}>`);
      kind = t === "string" ? "s" : t === "number" ? "n" : "b";
    } else if (OPTIONAL_STRING_KEYS.indexOf(k) >= 0) kind = "s";
    else if (Object.prototype.hasOwnProperty.call(OPTIONAL_TYPED_KEYS, k)) kind = OPTIONAL_TYPED_KEYS[k];
    else return fail(src, node.offset, `Unknown attribute ${k} on <${node.name}>`);
    el[k] = readValue(src, node, k, kind);
  }
  for (let i = 0; i < node.kids.length; i++) {
    const k = node.kids[i];
    if (k.name === "Font") el.font = readStruct(src, k, FONT_ATTRS);
    else if (k.name === "Padding") el.padding = readStruct(src, k, PADDING_ATTRS);
    else if (k.name === "Borders") el.borders = readBorders(src, k);
    else if (k.name === "Extra") readExtra(src, k, el);
    else if (Object.prototype.hasOwnProperty.call(ELEMENT_JSON_CHILDREN, k.name)) el[ELEMENT_JSON_CHILDREN[k.name]] = readJson(src, k);
    else fail(src, k.offset, `Unexpected <${k.name}> inside <${node.name}>`);
  }
  if (type === "text" && !Object.prototype.hasOwnProperty.call(el, "content")) el.content = node.text;
  return el as unknown as ReportElement;
}

/* ─── Bands, pages ─── */

interface Ctx {
  src: string;
  elements: Record<string, ReportElement>;
}

function readBand(ctx: Ctx, node: XNode): Band {
  const band: Record<string, unknown> = {};
  readAttrs(ctx.src, node, BAND_ATTRS, band);
  const ids: string[] = [];
  for (let i = 0; i < node.kids.length; i++) {
    const k = node.kids[i];
    if (k.name === "Ref") {
      const id = k.attrs.id;
      if (id === undefined) fail(ctx.src, k.offset, "<Ref> needs an id attribute");
      ids.push(id);
    } else if (k.name === "SortExpressions") band.sortExpressions = readJson(ctx.src, k);
    else if (k.name === "Expressions") band.expressions = readJson(ctx.src, k);
    else if (k.name === "Extra") readExtra(ctx.src, k, band);
    else {
      const el = readElement(ctx.src, k);
      if (el.id === undefined) fail(ctx.src, k.offset, `<${k.name}> needs an id attribute`);
      if (Object.prototype.hasOwnProperty.call(ctx.elements, el.id)) fail(ctx.src, k.offset, `Element ${el.id} is defined twice`);
      ctx.elements[el.id] = el;
      ids.push(el.id);
    }
  }
  band.elements = ids;
  return band as unknown as Band;
}

function readUnplaced(ctx: Ctx, node: XNode): void {
  for (let i = 0; i < node.kids.length; i++) {
    const el = readElement(ctx.src, node.kids[i]);
    if (el.id === undefined) fail(ctx.src, node.kids[i].offset, "Element needs an id attribute");
    if (Object.prototype.hasOwnProperty.call(ctx.elements, el.id)) fail(ctx.src, node.kids[i].offset, `Element ${el.id} is defined twice`);
    ctx.elements[el.id] = el;
  }
}

function readDataSource(src: string, node: XNode): unknown {
  const o: Record<string, unknown> = {};
  readAttrs(src, node, DATASOURCE_ATTRS, o);
  const fields: unknown[] = [];
  for (let i = 0; i < node.kids.length; i++) {
    const k = node.kids[i];
    if (k.name === "Field") fields.push(readStruct(src, k, FIELD_ATTRS));
    else if (k.name === "Data") o.data = readJson(src, k);
    else if (k.name === "Headers") o.headers = readJson(src, k);
    else if (k.name === "Extra") readExtra(src, k, o);
    else fail(src, k.offset, `Unexpected <${k.name}> inside <DataSource>`);
  }
  o.fields = fields;
  return o;
}

function readParameter(src: string, node: XNode): unknown {
  const o: Record<string, unknown> = {};
  readAttrs(src, node, PARAM_ATTRS, o);
  for (let i = 0; i < node.kids.length; i++) {
    const k = node.kids[i];
    if (k.name === "DefaultValue") o.defaultValue = readJson(src, k);
    else if (k.name === "Options") o.options = readJson(src, k);
    else if (k.name === "Extra") readExtra(src, k, o);
    else fail(src, k.offset, `Unexpected <${k.name}> inside <Parameter>`);
  }
  return o;
}

function readStyle(src: string, node: XNode): unknown {
  const o: Record<string, unknown> = {};
  readAttrs(src, node, STYLE_ATTRS, o);
  for (let i = 0; i < node.kids.length; i++) {
    const k = node.kids[i];
    if (k.name === "Font") o.font = readStruct(src, k, FONT_ATTRS);
    else if (k.name === "Padding") o.padding = readStruct(src, k, PADDING_ATTRS);
    else if (k.name === "Borders") o.borders = readBorders(src, k);
    else if (k.name === "Extra") readExtra(src, k, o);
    else fail(src, k.offset, `Unexpected <${k.name}> inside <Style>`);
  }
  return o;
}

/** Parse CarmenReport XML text. Throws ReportXmlError with line/column. */
export function parseReportXml(xml: string): Report {
  const src = xml.charCodeAt(0) === 0xfeff ? xml.slice(1) : xml;
  const root = parseTree(src);
  if (root.name !== ROOT_TAG) fail(src, root.offset, `Root element must be <${ROOT_TAG}>, found <${root.name}>`);
  const ctx: Ctx = { src, elements: {} };
  const rep: Record<string, unknown> = {};
  readAttrs(src, root, REPORT_ATTRS, rep);
  const bands: Band[] = [];
  const pages: ReportPage[] = [];
  let hasPages = false;
  let sawPage = false;
  let sawSources = false;
  rep.dataSources = [];
  rep.parameters = [];
  rep.styles = [];
  rep.variables = {};
  for (let i = 0; i < root.kids.length; i++) {
    const k = root.kids[i];
    switch (k.name) {
      case "Page":
        rep.pageSettings = readStruct(src, k, PAGE_ATTRS);
        sawPage = true;
        break;
      case "DataSources":
        sawSources = true;
        rep.dataSources = k.kids.map((c) => {
          if (c.name !== "DataSource") fail(src, c.offset, `Unexpected <${c.name}> inside <DataSources>`);
          return readDataSource(src, c);
        });
        break;
      case "Parameters":
        rep.parameters = k.kids.map((c) => {
          if (c.name !== "Parameter") fail(src, c.offset, `Unexpected <${c.name}> inside <Parameters>`);
          return readParameter(src, c);
        });
        break;
      case "Styles":
        rep.styles = k.kids.map((c) => {
          if (c.name !== "Style") fail(src, c.offset, `Unexpected <${c.name}> inside <Styles>`);
          return readStyle(src, c);
        });
        break;
      case "Variables":
        rep.variables = readJson(src, k);
        break;
      case "Overlay":
        rep.overlay = readStruct(src, k, OVERLAY_ATTRS);
        break;
      case "Band":
        bands.push(readBand(ctx, k));
        break;
      case "Pages":
        hasPages = true;
        for (let j = 0; j < k.kids.length; j++) {
          const pn = k.kids[j];
          if (pn.name !== "DesignPage") fail(src, pn.offset, `Unexpected <${pn.name}> inside <Pages>`);
          const page: Record<string, unknown> = {};
          const ps: Record<string, unknown> = {};
          readAttrs(src, pn, DESIGN_PAGE_ATTRS, ps);
          page.id = ps.id;
          page.name = ps.name;
          delete ps.id;
          delete ps.name;
          page.pageSettings = ps;
          page.bands = pn.kids.map((c) => {
            if (c.name !== "Band") fail(src, c.offset, `Unexpected <${c.name}> inside <DesignPage>`);
            return readBand(ctx, c);
          });
          pages.push(page as unknown as ReportPage);
        }
        break;
      case "Unplaced":
        readUnplaced(ctx, k);
        break;
      case "Extra":
        readExtra(src, k, rep);
        break;
      default:
        fail(src, k.offset, `Unexpected <${k.name}> inside <${ROOT_TAG}>`);
    }
  }
  if (!sawPage) fail(src, root.offset, `<${ROOT_TAG}> needs a <Page> element`);
  if (!sawSources) rep.dataSources = [];
  rep.bands = bands;
  rep.elements = ctx.elements;
  if (hasPages) rep.pages = pages;
  return normalizeReport(rep as unknown as Report);
}

function stripBom(s: string): string {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** True when the first element (after an optional <?xml?> declaration and comments) is CarmenReport. */
export function isCarmenReportXml(content: string): boolean {
  const s = stripBom(content);
  let i = 0;
  const n = s.length;
  for (;;) {
    while (i < n && isWs(s.charCodeAt(i))) i++;
    if (s.startsWith("<?", i)) {
      const e = s.indexOf("?>", i + 2);
      if (e < 0) return false;
      i = e + 2;
    } else if (s.startsWith("<!--", i)) {
      const e = s.indexOf("-->", i + 4);
      if (e < 0) return false;
      i = e + 3;
    } else if (s.startsWith("<!DOCTYPE", i)) {
      // Skipped like the backend and Go sniffers do (the parser itself still rejects a DOCTYPE).
      let e = s.indexOf(">", i);
      const sub = s.indexOf("[", i);
      if (sub >= 0 && (e < 0 || sub < e)) {
        const close = s.indexOf("]", sub);
        e = close < 0 ? -1 : s.indexOf(">", close);
      }
      if (e < 0) return false;
      i = e + 1;
    } else break;
  }
  if (!s.startsWith("<" + ROOT_TAG, i)) return false;
  const c = s.charCodeAt(i + 1 + ROOT_TAG.length);
  return isNaN(c) || isWs(c) || c === 62 || c === 47;
}

/** Parse stored template content: legacy JSON (starts with `{`) or CarmenReport XML. */
export function parseReportContent(content: string): Report {
  const s = stripBom(content);
  let i = 0;
  while (i < s.length && isWs(s.charCodeAt(i))) i++;
  if (s.charAt(i) === "{") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(s);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      // Engines word this differently: "line L column C" (Firefox, newer V8), "position N"
      // (older V8), nothing (Safari) -> 1:1.
      let l = 1;
      let c = 1;
      const lc = /line (\d+) column (\d+)/i.exec(detail);
      const pos = /position (\d+)/i.exec(detail);
      if (lc) {
        l = parseInt(lc[1], 10);
        c = parseInt(lc[2], 10);
      } else if (pos) {
        const p = lineCol(s, parseInt(pos[1], 10));
        l = p[0];
        c = p[1];
      }
      throw new ReportXmlError("Content is not valid JSON: " + detail, l, c);
    }
    if (!parsed || !Array.isArray((parsed as { bands?: unknown }).bands)) {
      throw new ReportXmlError("JSON content is not a report (no bands array)", 1, 1);
    }
    return normalizeReport(parsed as Report);
  }
  return parseReportXml(s);
}
