/**
 * The header micro-report injects at print time for FastReport templates (BU block top-left, filter
 * block top-right), baked into the copy as ordinary editable elements. Geometry mirrors micro-report
 * `service/template_filter_inject.go` (`injectBuHeader`, `injectFilterSubtitle`). DOM-free, ES5-safe.
 */
import type { Band, Report } from "../../types";
import { addPlainText } from "./elements";
import { issue, type ConvCtx } from "./ctx";
import { round2 } from "./style";
import { quote } from "./text";
import { readXml, type XNode } from "./xmlReader";

type Obj = Record<string, any>;

export interface PrintHeaderOptions {
  dialogXml?: string;
  /** The main source has a `CalculationMethod` column. */
  declaresCalculationMethod: boolean;
}

// Values copied from template_filter_inject.go.
const BU_TOP = 2;
const BU_LINE_HEIGHT = 14;
const BU_LINE_GAP = 1;
const BU_MAX_WIDTH = 420;
const BU_MIN_WIDTH = 120;
const BU_TITLE_GAP = 10;
const FILTER_WIDTH = 260;
const FILTER_LINE_HEIGHT = 14;
const FILTER_BLOCK_GAP = 4;
const FILTER_SIZE = 8;
/** Default padding of a text element, left + right. */
export const PAD = 4;

const CALC_METHOD_LINE =
  "=Concat('Calculation Method: ', If({CalculationMethod} == 'fifo', 'FIFO', If({CalculationMethod} == 'average', 'Average', " +
  "If({CalculationMethod} == 'average_per_location', 'Average per Location', {CalculationMethod}))))";

const BU_LINES: Array<{ name: string; text: string; size: number; bold: boolean }> = [
  { name: "TxtHotel", text: "=[BU.HotelName]", size: 9, bold: true },
  { name: "TxtCompany", text: "=[BU.CompanyName]", size: 8, bold: true },
  { name: "TxtBranch", text: "=Concat('Branch No: ', [BU.BranchNo])", size: 8, bold: false },
];

/** Rough text width in px: no font metrics here (DOM-free), so a per-character average. */
export function estimateWidth(text: string, sizePt: number, bold: boolean): number {
  const px = (sizePt * 96) / 72;
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 32) w += px * 0.28;
    else if (c < 128) w += px * (bold ? 0.58 : 0.52);
    else if (c >= 0x0e30 && c <= 0x0e4e && c !== 0x0e32 && c !== 0x0e33) w += 0; // Thai combining marks
    else w += px * 0.55;
  }
  return w;
}

/**
 * Where an element's text begins / ends horizontally (estimated); an expression can't be measured,
 * so its box stands in. Converted formulas live in `content` ("=…"), legacy ones in `expression`.
 */
export function textSpan(el: Obj): { start: number; end: number } {
  const x = el.x as number;
  const w = el.width as number;
  const formula = el.expression || (typeof el.content === "string" && el.content.trim().charAt(0) === "=");
  if (el.type !== "text" || formula || !el.content) return { start: x, end: x + w };
  const size = el.font && el.font.size ? el.font.size : 10;
  const lines = String(el.content).split("\n");
  let tw = 0;
  for (let i = 0; i < lines.length; i++) tw = Math.max(tw, estimateWidth(lines[i], size, !!(el.font && el.font.bold)) + PAD);
  tw = Math.min(tw, w);
  if (el.horizontalAlign === "center") return { start: x + (w - tw) / 2, end: x + (w + tw) / 2 };
  if (el.horizontalAlign === "right") return { start: x + w - tw, end: x + w };
  return { start: x, end: x + tw };
}

function hasText(el: Obj): boolean {
  return el.type === "text" && !!(el.expression || (el.content && String(el.content).replace(/\s+/g, "") !== ""));
}

/** The band to hold the header: the first pageHeader, else a new one ahead of the body bands. */
function pageHeaderBand(report: Report): Band {
  for (let i = 0; i < report.bands.length; i++) if (report.bands[i].type === "pageHeader") return report.bands[i];
  const band: Band = { id: "pageHeader", type: "pageHeader", height: 0, backgroundColor: "transparent", visible: true, elements: [] };
  let at = 0;
  while (at < report.bands.length && report.bands[at].type === "reportHeader") at++;
  report.bands.splice(at, 0, band);
  return band;
}

function growTo(report: Report, band: Band, minHeight: number): void {
  const old = band.height;
  if (minHeight <= old) return;
  band.height = round2(minHeight);
  // A band-wide border drawn as elements follows the band's new height.
  for (let i = 0; i < band.elements.length; i++) {
    const el = report.elements[band.elements[i]] as unknown as Obj | undefined;
    if (el && el.y <= 0 && el.y + el.height >= old - 1 && (el.type === "rectangle" || (el.type === "line" && el.direction === "vertical"))) {
      el.height = round2(el.height + (minHeight - old));
    }
  }
}

function bakeBuBlock(ctx: ConvCtx, report: Report, band: Band): void {
  const top = BU_TOP;
  const bottom = top + BU_LINES.length * (BU_LINE_HEIGHT + BU_LINE_GAP);
  const els: Obj[] = [];
  for (let i = 0; i < band.elements.length; i++) {
    const el = report.elements[band.elements[i]] as unknown as Obj | undefined;
    if (el) els.push(el);
  }

  // Decide what moves first: content that cannot sit beside even the narrowest block (text starting
  // before MIN_WIDTH + gap, or any non-text object there) moves down by the block's height, and the rest
  // of the header moves with it so rows stay aligned.
  const by = bottom - top;
  const movable: Obj[] = [];
  const stays: Obj[] = [];
  let collides = false;
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    // A band-wide background or border drawn as a rectangle/line stays put (growTo stretches it).
    const containsBlock = (el.type === "rectangle" || el.type === "line") && el.y < top && el.y + el.height >= bottom;
    if (containsBlock || el.y + el.height <= top) continue;
    movable.push(el);
    if (el.y >= bottom) continue;
    const start = hasText(el) ? textSpan(el).start : el.x;
    if (start < BU_MIN_WIDTH + BU_TITLE_GAP && (!hasText(el) || el.x < BU_MIN_WIDTH)) collides = true;
    else stays.push(el);
  }
  // Width: stop short of the leftmost text that stays on the block's rows (none stay when content moved).
  let width = Math.min(BU_MAX_WIDTH, Math.max(report.pageSettings.width - report.pageSettings.marginLeft - report.pageSettings.marginRight, BU_MIN_WIDTH));
  if (!collides) {
    for (let i = 0; i < stays.length; i++) {
      if (!hasText(stays[i])) continue;
      const left = textSpan(stays[i]).start;
      if (left - BU_TITLE_GAP < width) width = Math.max(left - BU_TITLE_GAP, BU_MIN_WIDTH);
    }
  }
  let maxBottom = 0;
  for (let i = 0; i < els.length; i++) maxBottom = Math.max(maxBottom, els[i].y + els[i].height);
  if (collides) {
    for (let i = 0; i < movable.length; i++) movable[i].y = round2(movable[i].y + by);
    maxBottom += by;
  }

  let y = top;
  for (let i = 0; i < BU_LINES.length; i++) {
    const l = BU_LINES[i];
    band.elements.push(addPlainText(ctx, { name: l.name, x: 0, y, width, height: BU_LINE_HEIGHT, text: l.text, size: l.size, bold: l.bold, align: "left", wrap: true }));
    y += BU_LINE_HEIGHT + BU_LINE_GAP;
  }
  growTo(report, band, Math.max(y, maxBottom + BU_LINE_GAP));
}

interface Control {
  label: string;
  name: string;
}

function readControls(dialogXml: string | undefined): Control[] | string {
  if (!dialogXml || dialogXml.replace(/\s+/g, "") === "" || dialogXml.replace(/\s+/g, "") === "{}") return "the template has no Dialog";
  let root: XNode;
  try {
    root = readXml(dialogXml);
  } catch (e) {
    return "the Dialog could not be read (" + (e instanceof Error ? e.message : String(e)) + ")";
  }
  const out: Control[] = [];
  let pending = "";
  for (let i = 0; i < root.children.length; i++) {
    const c = root.children[i];
    if (c.tag === "Label") {
      pending = c.attrs.Text || "";
      continue;
    }
    const name = c.attrs.Name;
    if (!name) continue;
    // A Label on the control wins over the preceding <Label>; a blank label falls back to the name.
    let label = c.attrs.Label !== undefined ? c.attrs.Label.replace(/^\s+|\s+$/g, "") : pending;
    if (label === "") label = name;
    out.push({ label, name });
    pending = "";
  }
  return out.length > 0 ? out : "the Dialog has no controls";
}

/** `Category From` -> `Category` for a From/To line. */
function pairLabel(label: string): string {
  const t = label.replace(/\s*From$/i, "");
  return t === "" ? label : t;
}

/** One formula per line: `From`/`To` pairs share a line; `SortBy` is not a filter. */
function filterFormulas(controls: Control[]): string[] {
  const lines: string[] = [];
  const used: boolean[] = [];
  for (let i = 0; i < controls.length; i++) {
    if (used[i]) continue;
    const c = controls[i];
    if (c.name.toLowerCase() === "sortby") continue;
    let paired = false;
    if (/From$/.test(c.name)) {
      const toName = c.name.substring(0, c.name.length - 4) + "To";
      for (let j = i + 1; j < controls.length && !paired; j++) {
        if (used[j] || controls[j].name !== toName) continue;
        used[j] = true;
        paired = true;
        lines.push("=Concat(" + quote(pairLabel(c.label) + ": ") + ", [Param." + c.name + "], ' \u2013 ', [Param." + toName + "])");
      }
    }
    if (paired) continue;
    lines.push("=Concat(" + quote(c.label + ": ") + ", [Param." + c.name + "])");
  }
  return lines;
}

function bakeFilterBlock(ctx: ConvCtx, report: Report, band: Band, lines: string[], contentWidth: number): void {
  const els: Obj[] = [];
  for (let i = 0; i < band.elements.length; i++) {
    const el = report.elements[band.elements[i]] as unknown as Obj | undefined;
    // The old "[p_*]" filter placeholders are unconverted leftovers (red text); they don't count.
    if (el && hasText(el) && !/\[p_\w+\]/.test(String(el.content || ""))) els.push(el);
  }
  const x = round2(contentWidth - FILTER_WIDTH);
  // Level with the first row; below anything its (right-aligned) lines would run into.
  let top = BU_TOP;
  for (let pass = 0; pass <= els.length; pass++) {
    let next = top;
    for (let i = 0; i < lines.length; i++) {
      const y = top + i * FILTER_LINE_HEIGHT;
      for (let k = 0; k < els.length; k++) {
        const el = els[k];
        if (el.y < y + FILTER_LINE_HEIGHT && el.y + el.height > y && textSpan(el).end + BU_TITLE_GAP > x + FILTER_WIDTH / 2) next = Math.max(next, el.y + el.height + FILTER_BLOCK_GAP);
      }
    }
    if (next === top) break;
    top = next;
  }
  for (let i = 0; i < lines.length; i++) {
    band.elements.push(addPlainText(ctx, { name: "TxtFilter" + (i + 1), x, y: top + i * FILTER_LINE_HEIGHT, width: FILTER_WIDTH, height: FILTER_LINE_HEIGHT, text: lines[i], size: FILTER_SIZE, bold: false, align: "right" }));
  }
  growTo(report, band, top + lines.length * FILTER_LINE_HEIGHT + FILTER_BLOCK_GAP);
}

/**
 * Add the BU block and the filter block to the report's page header (created when the template has none).
 * Mutates `report` and `ctx` (element ids, z-order, issues).
 */
export function bakePrintHeader(ctx: ConvCtx, report: Report, opts: PrintHeaderOptions): void {
  const band = pageHeaderBand(report);
  const contentWidth = report.pageSettings.width - report.pageSettings.marginLeft - report.pageSettings.marginRight;
  bakeBuBlock(ctx, report, band);

  const lines: string[] = [];
  const controls = readControls(opts.dialogXml);
  if (typeof controls === "string") issue(ctx, "info", "No filter block was added: " + controls);
  else {
    const f = filterFormulas(controls);
    for (let i = 0; i < f.length; i++) lines.push(f[i]);
  }
  // First line, as micro-report prints it; the stored value is mapped to its label.
  if (opts.declaresCalculationMethod) lines.unshift(CALC_METHOD_LINE);
  if (lines.length > 0) bakeFilterBlock(ctx, report, band, lines, contentWidth);
}
