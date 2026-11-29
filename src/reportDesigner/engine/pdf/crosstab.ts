/**
 * Cross-tab element (port of report-core pdf/crosstab.rs: `pdfGenerator.ts` "crosstab" case):
 * header row, one row per row header, totals row, drawn as a fixed 24 px grid. The pivot itself is
 * the designer's own `computeCrossTab`.
 */
import type { RenderedBand } from "../../core/types";
import type { CrossTabElement } from "../../types";
import { getDict } from "../../i18n/locale";
import { computeCrossTab } from "../../utils/crossTab";
import type { Painter } from "./context";
import { type BoxPx, type Paint, BLACK, drawRect, parseColor } from "./shapes";
import { type HAlign, drawText } from "./text";

/** Header background and text colour. */
const HDR = ["#dbeafe", "#1e40af"] as const;
const ROW_H = 24;
const SIZE = 10;

interface CellSpec {
  text: string;
  x: number;
  y: number;
  w: number;
  bg: string;
  fg: string;
  bold: boolean;
  align: HAlign;
}

function drawCell(p: Painter, c: CellSpec): void {
  const b: BoxPx = { x: c.x, y: c.y, w: c.w, h: ROW_H };
  drawRect(p.pdf, b, parseColor(c.bg), null);
  const grid = parseColor("#d0d5dd");
  drawRect(p.pdf, b, null, grid ? [grid, 1] : null);
  if (c.text === "") return;
  const color: Paint = parseColor(c.fg) ?? BLACK;
  // TS: baseline cy + rowH / 2 + 3.5, anchor 4 px inside the cell, maxWidth colW - 8
  drawText(p.pdf, p.fonts, { font: p.fonts.resolve("", c.bold, false), size: SIZE, color }, c.text, {
    rect: b,
    pad: [4, 0, 4, 0],
    h: c.align,
    baseline: c.y + ROW_H / 2 + 3.5,
  });
}

export function drawCrosstab(p: Painter, xt: CrossTabElement, b: BoxPx, rb: RenderedBand): void {
  const { rowField, columnField, valueField } = xt;
  if (!rowField || !columnField || !valueField) return;
  const fn = xt.valueFunction || "sum";

  // groupData, else allData, else the first data source
  const ctx = rb.renderContext;
  const rows: Record<string, unknown>[] = ctx?.groupData?.length
    ? ctx.groupData
    : ctx?.allData?.length
      ? ctx.allData
      : ((p.report.dataSources[0]?.data as Record<string, unknown>[] | undefined) ?? []);
  if (rows.length === 0) return;

  const r = computeCrossTab(rows, rowField, columnField, valueField, fn);
  const ncols = r.columnHeaders.length;
  const colW = b.w / (ncols + 2);
  const labels: Record<string, string> = getDict(p.locale).aggregate;
  const fnLabel = labels[fn] || getDict(p.locale).aggregate.sum;
  const fmt = (v: number | string | undefined) => (typeof v === "number" ? v.toFixed(fn === "avg" ? 2 : 0) : String(v ?? ""));
  const cell = (text: string, x: number, y: number, bg: string, fg: string, bold: boolean, align: HAlign) =>
    drawCell(p, { text, x, y, w: colW, bg, fg, bold, align });

  const x = b.x;
  let y = b.y;
  cell(rowField, x, y, HDR[0], HDR[1], true, "center");
  r.columnHeaders.forEach((h, i) => cell(h, x + colW * (i + 1), y, HDR[0], HDR[1], true, "center"));
  cell(fnLabel, x + colW * (ncols + 1), y, HDR[0], HDR[1], true, "center");
  y += ROW_H;

  r.rowHeaders.forEach((rh, ri) => {
    cell(rh, x, y, "#f8fafc", "#334155", false, "left");
    r.columnHeaders.forEach((_, ci) => cell(fmt(r.values[ri]?.[ci]), x + colW * (ci + 1), y, "#ffffff", "#333333", false, "right"));
    cell(fmt(r.rowTotals[ri]), x + colW * (ncols + 1), y, "#f1f5f9", "#1e40af", true, "right");
    y += ROW_H;
  });

  cell(fnLabel, x, y, "#eff6ff", "#1e40af", true, "left");
  r.columnTotals.forEach((t, ci) => cell(fmt(t), x + colW * (ci + 1), y, "#eff6ff", "#1e40af", true, "right"));
  cell(fmt(r.grandTotal), x + colW * (r.columnTotals.length + 1), y, "#dbeafe", "#1e3a8a", true, "right");
}
