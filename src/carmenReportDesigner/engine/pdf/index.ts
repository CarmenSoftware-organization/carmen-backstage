/**
 * Pure-TypeScript PDF writer: paints a paginated report (`RenderedReport`) exactly like the Rust
 * `render_pdf` of report-core, with jsPDF. Runs in the browser and in Node (no DOM, no canvas).
 *
 * Units: design px map to points at 1 px = 0.75 pt. The jsPDF document is created in "px" units
 * with the `px_scaling` hotfix, so every coordinate below is a design px, as in the Rust code
 * (which pushes a 0.75 page transform) and in the old `pdfGenerator.ts`.
 *
 * Determinism: no creation date from a clock (a fixed epoch date stands in, jsPDF always writes
 * one), a fixed document id, nothing random; every iteration that reaches the output runs over
 * ordered data.
 *
 * Fonts: `PdfAssets.fonts` is Sarabun; `PdfAssets.families` adds catalogue families, and any family without bytes falls back to
 * Sarabun. A missing style falls back along bolditalic -> bold -> italic -> regular, bold -> regular, italic -> regular.
 */
import { jsPDF } from "jspdf";
import type { PageSettings, Report, ReportElement } from "../../types";
import type { RenderedBand, RenderedPage, RenderedReport } from "../../core/types";
import { getLocale } from "../../i18n/locale";
import { evaluateExpression } from "../../utils/elementFactory";
import { drawBarcode, drawQr } from "./barcode";
import { drawChart } from "./chart";
import type { Painter, PdfLocale } from "./context";
import { drawCrosstab } from "./crosstab";
import { FontBook } from "./fonts";
import { activeOverlaySrc, overlayOpacity } from "../overlay";
export { activeOverlaySrc, overlayOpacity };
import { drawImage, drawImageSrc, resolveImageSrc } from "./image";
import { type BoxPx, type Paint, BLACK, dashFor, drawBorders, drawLine, drawRect, parseColor, pushRotation, withAlpha } from "./shapes";
import { drawTable, numOr, pad } from "./table";
import { type HAlign, drawText, fitFontSize } from "./text";

export interface FontSet {
  regular: Uint8Array;
  bold?: Uint8Array;
  italic?: Uint8Array;
  boldItalic?: Uint8Array;
}

export interface PdfAssets {
  /** Sarabun; every family in the report falls back to it (as in Rust FALLBACK_FAMILY). */
  fonts: FontSet;
  /**
   * Further catalogue families by canonical name ("Noto Sans Thai", "Liberation Serif" ...). Optional,
   * additive: a family not listed here (or without regular bytes) is drawn in Sarabun.
   */
  families?: Record<string, FontSet>;
  /** Image bytes by the exact src string returned from imageSources(); missing = skip the image. */
  images: Map<string, Uint8Array>;
  /**
   * Language of the cross-tab labels (`--locale`). Optional, additive: when absent the designer's
   * current locale (`getLocale()`) is used.
   */
  locale?: PdfLocale;
}

/** A fixed stand-in for jsPDF's mandatory /CreationDate (and a fixed /ID): the output is reproducible. */
const FIXED_CREATION_DATE = "D:19700101000000+00'00'";
const FIXED_FILE_ID = "00000000000000000000000000000000";

const num0 = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** `printOn` filter: empty / absent prints everywhere. */
const printsOn = (el: ReportElement, bandType: string): boolean =>
  !el.printOn || el.printOn.length === 0 || (el.printOn as string[]).includes(bandType);

const isVisible = (el: ReportElement): boolean => el.visible !== false;

function paperPx(p: PageSettings | undefined): [number, number] {
  const dim = (v: unknown, fb: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fb);
  return [dim(p?.width, 794), dim(p?.height, 1123)];
}

/**
 * Every image src the PDF will draw, in draw order (visible, printing image elements on the
 * rendered pages, resolved like the painter does), first occurrence only.
 */
export function imageSources(report: Report, rendered: RenderedReport): string[] {
  const out = new Set<string>();
  // the overlay prints on every page, so it goes first
  const overlay = activeOverlaySrc(report);
  if (overlay !== null) out.add(overlay);
  for (const page of rendered.pages) {
    for (const rb of page.bands) {
      for (const el of orderedElements(rb)) {
        if (el.type !== "image") continue;
        const src = resolveImageSrc(el, bandFor(el, rb));
        if (src !== null) out.add(src);
      }
    }
  }
  return Array.from(out);
}

/** Visible, printing elements of a band in paint order (low z first, stable). */
function orderedElements(rb: RenderedBand): ReportElement[] {
  return rb.elements
    .filter((el) => isVisible(el) && printsOn(el, rb.bandType))
    .map((el, i) => ({ el, i, z: numOr(el.zOrder, 0) }))
    .sort((a, b) => (a.z < b.z ? -1 : a.z > b.z ? 1 : a.i - b.i))
    .map((x) => x.el);
}

/** `evalText`: expression result as a string, nullish -> "". */
function evalText(source: string, rb: RenderedBand, hideZeros?: boolean): string {
  const v = evaluateExpression(source, rb.dataRow, rb.renderContext, hideZeros ? { hideZeros: true } : undefined);
  return v === undefined || v === null ? "" : String(v);
}

/** `String(evaluateExpression(source, row, ctx) || fallback)`. */
function evalTruthy(source: string, rb: RenderedBand, fallback: string): string {
  const v = evaluateExpression(source, rb.dataRow, rb.renderContext);
  return String(v || fallback);
}

/** A flattened subreport element is painted against its own child row, not the parent band's. */
function bandFor(el: ReportElement, rb: RenderedBand): RenderedBand {
  return el.boundContext ? { ...rb, dataRow: el.boundRow, renderContext: el.boundContext } : rb;
}

function drawElement(p: Painter, el: ReportElement, bandX: number, bandY: number, parentBand: RenderedBand): void {
  const rb = bandFor(el, parentBand);
  const b: BoxPx = { x: bandX + num0(el.x), y: bandY + num0(el.y), w: num0(el.width), h: num0(el.height) };
  const rotation = num0(el.rotation);
  if (rotation === 0) {
    drawElementBody(p, el, b, rb);
    return;
  }
  const pop = pushRotation(p.pdf, p.pageHeightPt, b.x + b.w / 2, b.y + b.h / 2, rotation);
  try {
    drawElementBody(p, el, b, rb);
  } finally {
    pop();
  }
}

function drawElementBody(p: Painter, el: ReportElement, b: BoxPx, rb: RenderedBand): void {
  switch (el.type) {
    case "rectangle": {
      const bw = num0(el.borderWidth);
      const stroke = parseColor(el.borderColor);
      drawRect(p.pdf, b, parseColor(el.fillColor), stroke && bw > 0 ? [stroke, bw] : null, num0(el.borderRadius));
      drawBorders(p.pdf, b, el.borders);
      break;
    }
    case "line": {
      const color = parseColor(el.color || undefined) ?? BLACK;
      const width = numOr(el.lineWidth, 1);
      const dash = dashFor(el.style, width);
      const round = el.style === "dotted";
      if (el.direction === "horizontal") drawLine(p.pdf, [b.x, b.y + b.h / 2], [b.x + b.w, b.y + b.h / 2], color, width, dash, round);
      else if (el.direction === "vertical") drawLine(p.pdf, [b.x + b.w / 2, b.y], [b.x + b.w / 2, b.y + b.h], color, width, dash, round);
      else drawLine(p.pdf, [b.x, b.y], [b.x + b.w, b.y + b.h], color, width, dash, round);
      break;
    }
    case "text": {
      drawRect(p.pdf, b, parseColor(el.backgroundColor), null);
      const text = evalText(el.expression || el.content || el.dataField || "", rb, el.hideZeros === true);
      const f = el.font;
      let size = f ? numOr(f.size, 12) : 12;
      const color: Paint = (f ? parseColor(f.color) : null) ?? parseColor("#333333") ?? BLACK;
      const font = p.fonts.resolve(f?.family || "", f?.bold === true, f?.italic === true);
      const align: HAlign = el.horizontalAlign === "center" ? "center" : el.horizontalAlign === "right" ? "right" : "left";
      const tp = pad(el.padding);
      // autoShrink honours wordWrap; ordinary text keeps wrapping at the box width as before
      const wrap = el.autoShrink ? el.wordWrap !== false : undefined;
      if (el.autoShrink) {
        const min = numOr(el.autoShrinkMinSize, 6);
        size = fitFontSize((s, z) => p.fonts.width(font, s, z), text, b.w - tp[0] - tp[2], b.h - tp[1] - tp[3], size, min, wrap !== false);
      }
      drawText(p.pdf, p.fonts, { font, size, color, underline: f?.underline === true }, text, {
        rect: b,
        pad: tp,
        h: align,
        baseline: b.y + b.h / 2 + size / 3,
        v: el.verticalAlign === "top" || el.verticalAlign === "bottom" ? el.verticalAlign : "middle",
        wrap,
      });
      drawBorders(p.pdf, b, el.borders);
      break;
    }
    case "table":
      drawTable(p, el, b.x, b.y, rb);
      break;
    case "image":
      drawImage(p, el, b, rb);
      break;
    case "barcode": {
      const value = evalTruthy(el.value || el.dataField || "", rb, "12345678");
      drawBarcode(p, el.format || "CODE128", value, el.showText !== false, b);
      break;
    }
    case "qrcode": {
      const source = el.value || el.dataField || "";
      // A source that evaluates to empty (e.g. an absent [Report.QrLink]) prints nothing; the sample link is only for a blank element.
      const value = source ? evalText(source, rb) : "https://example.com";
      if (value) drawQr(p, value, b, el.errorLevel);
      break;
    }
    case "chart":
      drawChart(p, el.chartData, b);
      break;
    case "crosstab":
      drawCrosstab(p, el, b, rb);
      break;
    // sub-reports are expanded by the paginator
    case "subreport":
      break;
  }
}

function paintPage(p: Painter, pdf: jsPDF, paper: PageSettings, page: RenderedPage | null): void {
  const marginLeft = num0(paper.marginLeft);
  const [w] = paperPx(paper);
  const contentW = w - marginLeft - num0(paper.marginRight);
  const bandY = num0(paper.marginTop);
  if (page) paintBands(p, pdf, paper, page, marginLeft, contentW, bandY);
  paintOverlay(p, paper, marginLeft, contentW);
}

/** The overlay/watermark: centred, `contain`, inside the margins, faint, above all bands. */
function paintOverlay(p: Painter, paper: PageSettings, marginLeft: number, contentW: number): void {
  const src = activeOverlaySrc(p.report);
  if (src === null) return;
  const [, h] = paperPx(paper);
  const top = num0(paper.marginTop);
  const box: BoxPx = { x: marginLeft, y: top, w: contentW, h: h - top - num0(paper.marginBottom) };
  withAlpha(p.pdf, overlayOpacity(p.report.overlay), 1, () => drawImageSrc(p, src, box, "contain"));
}

function paintBands(p: Painter, pdf: jsPDF, paper: PageSettings, page: RenderedPage, marginLeft: number, contentW: number, startY: number): void {
  let bandY = startY;
  const columns = Math.floor(num0(paper.columns)) || 1;
  const columnW = columns > 1 ? (contentW - num0(paper.columnGap) * (columns - 1)) / columns : contentW;
  for (const rb of page.bands) {
    // multi-column pages carry explicit offsets; otherwise bands stack
    const positioned = rb.x !== undefined && rb.y !== undefined;
    const bx = positioned ? marginLeft + num0(rb.x) : marginLeft;
    const by = positioned ? num0(paper.marginTop) + num0(rb.y) : bandY;
    const bw = positioned && rb.columnIndex !== undefined ? columnW : contentW;
    drawRect(pdf, { x: bx, y: by, w: bw, h: num0(rb.height) }, parseColor(rb.backgroundColor), null);
    for (const el of orderedElements(rb)) drawElement(p, el, bx, by, rb);
    bandY += num0(rb.height);
  }
}

/** Render the paginated report to PDF bytes. */
export function renderPdf(report: Report, rendered: RenderedReport, assets: PdfAssets): Uint8Array {
  const reportPaper = report.pageSettings;
  const first = rendered.pages[0]?.pageSettings ?? reportPaper;
  const [fw, fh] = paperPx(first);
  const orientation = (w: number, h: number) => (w > h ? "landscape" : "portrait");
  const pdf = new jsPDF({
    // derive orientation from the real shape: jsPDF swaps `format` to fit the flag
    orientation: orientation(fw, fh),
    unit: "px",
    format: [fw, fh],
    // without this "px" is scaled 96/72 instead of 72/96 (A4 would come out 1.33x)
    hotfixes: ["px_scaling"],
    compress: true,
    floatPrecision: 4,
  });
  pdf.setCreationDate(FIXED_CREATION_DATE);
  pdf.setFileId(FIXED_FILE_ID);
  if (report.name) pdf.setProperties({ title: report.name });

  // fail early and clearly when even the fallback family is unusable
  const fonts = new FontBook(pdf, assets.fonts, assets.families);
  const painter: Painter = {
    pdf,
    fonts,
    assets,
    report,
    locale: assets.locale ?? (getLocale() === "th" ? "th" : "en"),
    pageHeightPt: fh * 0.75,
    images: new Map(),
  };

  const pages: (RenderedPage | null)[] = rendered.pages.length === 0 ? [null] : rendered.pages;
  pages.forEach((page, i) => {
    const paper = page?.pageSettings ?? reportPaper;
    const [w, h] = paperPx(paper);
    if (i > 0) pdf.addPage([w, h], orientation(w, h));
    painter.pageHeightPt = h * 0.75;
    paintPage(painter, pdf, paper, page);
  });
  return new Uint8Array(pdf.output("arraybuffer"));
}
