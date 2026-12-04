/**
 * Table elements (port of report-core pdf/table.rs: `pdfGenerator.ts` "table" case): grid of cells
 * with spans, header shading, diagonal line and formula-evaluated text.
 */
import type { RenderedBand } from "../../core/types";
import type { TableCell, TableElement } from "../../types";
import { evaluateExpression } from "../../utils/elementFactory";
import type { Painter } from "./context";
import { type BoxPx, type Paint, BLACK, drawBorders, drawLine, drawRect, parseColor } from "./shapes";
import { type HAlign, drawText } from "./text";

/** TS `x || fallback` for a number (0, NaN and missing fall back). */
export const numOr = (v: unknown, fallback: number): number =>
  typeof v === "number" && v !== 0 && !Number.isNaN(v) ? v : fallback;

/** Padding like the canvas: left / right `|| 4`, top / bottom `|| 2`. Returned as l, t, r, b. */
export function pad(p: { left?: number; top?: number; right?: number; bottom?: number } | null | undefined): [number, number, number, number] {
  return [numOr(p?.left, 4), numOr(p?.top, 2), numOr(p?.right, 4), numOr(p?.bottom, 2)];
}

/**
 * A cell's `rowSpan` / `colSpan` as the TS reads it: `null` and values <= 0 hide the cell, an
 * absent span does not hide it but adds nothing (`for (c = 0; c < undefined)` never runs).
 * Returns the number of loop iterations (a float: a huge span must not turn into a huge loop).
 */
function span(v: unknown): number | null {
  if (v === null) return null;
  if (typeof v !== "number") return 0;
  if (v <= 0) return null;
  return Number.isNaN(v) ? 0 : Math.ceil(v);
}

/**
 * Sum of `size(start + k)` for `k < count`, the TS loop `for (k = 0; k < span; k++) sum +=
 * items[start + k]?.size || fallback`. Past the last item every step adds `fallback`, so that
 * part is computed arithmetically instead of looping `count` times.
 */
function extent(count: number, start: number, len: number, size: (i: number) => number, fallback: number): number {
  const inside = Math.min(Math.max(len - start, 0), count);
  let sum = 0;
  for (let k = 0; k < inside; k++) sum += size(start + k);
  return sum + (count - inside) * fallback;
}

const cellSource = (c: TableCell): string => c.expression || c.content || c.dataField || "";

export function drawTable(p: Painter, t: TableElement, ox: number, oy: number, rb: RenderedBand): void {
  const td = t.tableData;
  if (!td) return;
  const columns = td.columns ?? [];
  const rows = td.rows ?? [];
  const cells = td.cells ?? [];

  let rowY = oy;
  rows.forEach((row, ri) => {
    const isHeader = row.isHeader === true;
    let colX = ox;
    // TS `rowY += row.height` has no `|| 28` fallback (an absent height would be NaN)
    const rowH = typeof row.height === "number" && Number.isFinite(row.height) ? row.height : 0;
    columns.forEach((col, ci) => {
      const colW = numOr(col?.width, 120);
      const cell = cells[ri]?.[ci];
      // a missing cell or one with a span <= 0 only advances x by its own column. Cells covered
      // by another cell's span are NOT skipped, and after a merge x has advanced by the spanned
      // width AND the hidden cells advance it again: the columns after a merge shift right
      // (a TS quirk, kept).
      const cs = cell ? span(cell.colSpan) : null;
      const rs = cell ? span(cell.rowSpan) : null;
      if (!cell || cs === null || rs === null) {
        colX += colW;
        return;
      }
      const cw = extent(cs, ci, columns.length, (k) => numOr(columns[k]?.width, 120), 120);
      const ch = extent(rs, ri, rows.length, (k) => numOr(rows[k]?.height, 28), 28);
      const b: BoxPx = { x: colX, y: rowY, w: cw, h: ch };

      // background, grid line, diagonal
      const bg = cell.backgroundColor || (isHeader ? "#f0f4f8" : "#ffffff");
      drawRect(p.pdf, b, parseColor(bg), null);
      const grid = parseColor("#d0d5dd");
      drawRect(p.pdf, b, null, grid ? [grid, 1] : null);
      if (cell.diagonalLine) {
        const c = parseColor("#94a3b8");
        if (c) drawLine(p.pdf, [b.x, b.y], [b.x + b.w, b.y + b.h], c, 1);
      }
      // the cell's own borders go over the default grid line
      drawBorders(p.pdf, b, cell.borders);

      const v = evaluateExpression(cellSource(cell), rb.dataRow, rb.renderContext);
      const text = v === undefined || v === null ? "" : String(v);
      if (text !== "") {
        const f = cell.font;
        const bold = f ? f.bold === true : isHeader;
        const italic = f ? f.italic === true : false;
        const color: Paint = (f ? parseColor(f.color) : null) ?? parseColor("#333333") ?? BLACK;
        const size = f ? numOr(f.size, 11) : 11;
        const align: HAlign = cell.horizontalAlign === "left" ? "left" : cell.horizontalAlign === "right" ? "right" : "center";
        drawText(p.pdf, p.fonts, { font: p.fonts.resolve(f?.family || "", bold, italic), size, color }, text, {
          rect: b,
          pad: pad(cell.padding),
          h: align,
          baseline: b.y + b.h / 2 + size / 3,
          v: cell.verticalAlign === "top" || cell.verticalAlign === "bottom" ? cell.verticalAlign : "middle",
          // unset wraps (as before); only an explicit false keeps the text on its own lines
          wrap: cell.wordWrap !== false,
        });
      }
      colX += cw;
    });
    rowY += rowH;
  });
}
