// exceljs writers for the layout grid / data table builders in utils/exportGrid.
// The caller passes a workbook from the lazily imported exceljs.
import type { Workbook, Worksheet, Borders as XBorders, Border } from "exceljs";
import type { BorderConfig, Report } from "../../types";
import type { DataTable, GridCellStyle, LayoutGrid } from "../../utils/exportGrid";

/** A data-source value as an Excel cell: primitives pass through, objects become JSON text. */
function cellValue(v: unknown): string | number | boolean | Date | null {
  if (v == null) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean" || v instanceof Date) return v;
  return JSON.stringify(v);
}

/** "#rrggbb" (or "#rgb") to exceljs ARGB, or undefined when not a hex colour. */
function argb(hex: string | undefined): string | undefined {
  if (!hex) return undefined;
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return /^[0-9a-fA-F]{6}$/.test(h) ? `FF${h.toUpperCase()}` : undefined;
}

function toBorder(b: BorderConfig | undefined): Partial<Border> | undefined {
  if (!b || b.style === "none" || !(b.width > 0)) return undefined;
  const thin = b.width <= 1;
  const style: Border["style"] =
    b.style === "dashed" ? (thin ? "dashed" : "mediumDashed") : b.style === "dotted" ? "dotted" : thin ? "thin" : "medium";
  return { style, color: { argb: argb(b.color) ?? "FF000000" } };
}

function applyStyle(cell: { font: unknown; fill: unknown; alignment: unknown; border: unknown }, s: GridCellStyle) {
  cell.font = {
    size: s.fontSize,
    bold: s.bold,
    italic: s.italic,
    underline: s.underline,
    color: argb(s.color) ? { argb: argb(s.color) } : undefined,
  };
  if (argb(s.fill)) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(s.fill) } };
  cell.alignment = { horizontal: s.hAlign, vertical: s.vAlign, wrapText: s.wrap };
  if (s.borders) {
    const border: Partial<XBorders> = {};
    const top = toBorder(s.borders.top);
    const right = toBorder(s.borders.right);
    const bottom = toBorder(s.borders.bottom);
    const left = toBorder(s.borders.left);
    if (top) border.top = top;
    if (right) border.right = right;
    if (bottom) border.bottom = bottom;
    if (left) border.left = left;
    cell.border = border;
  }
}

/** Sheet name safe for Excel: stripped, 31 chars, unique case-insensitively. */
export function uniqueSheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) {
    const suffix = ` (${i})`;
    candidate = base.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function sheetFor(wb: Workbook, name: string): Worksheet {
  const used = new Set(wb.worksheets.map((w) => w.name.toLowerCase()));
  return wb.addWorksheet(uniqueSheetName(name, used));
}

/** One sheet that mirrors the rendered page layout. */
export function addLayoutSheet(wb: Workbook, name: string, grid: LayoutGrid): void {
  const ws = sheetFor(wb, name);
  grid.columnWidths.forEach((px, i) => {
    ws.getColumn(i + 1).width = px / 7;
  });
  grid.rowHeights.forEach((px, i) => {
    ws.getRow(i + 1).height = px * 0.75;
  });
  for (const c of grid.cells) {
    const r = c.row + 1;
    const col = c.col + 1;
    if (c.rowSpan > 1 || c.colSpan > 1) {
      ws.mergeCells(r, col, r + Math.max(c.rowSpan, 1) - 1, col + Math.max(c.colSpan, 1) - 1);
    }
    const cell = ws.getCell(r, col);
    cell.value = c.value;
    if (c.numFmt && typeof c.value === "number") cell.numFmt = c.numFmt;
    applyStyle(cell, c.style);
  }
}

/** One flat sheet: bold frozen header, merged bold group rows, bold footer rows. */
export function addDataSheet(wb: Workbook, name: string, table: DataTable): void {
  const ws = sheetFor(wb, name);
  const cols = table.header.length;
  const widths = table.header.map((h) => h.length);
  const header = ws.addRow(table.header);
  header.font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of table.rows) {
    const xr = ws.addRow(row.values.map((v) => (v === null ? null : v)));
    row.values.forEach((v, i) => {
      if (v !== null && row.kind !== "group") widths[i] = Math.max(widths[i] ?? 0, String(v).length);
      const fmt = row.numFmts[i];
      if (fmt && typeof v === "number") xr.getCell(i + 1).numFmt = fmt;
    });
    if (row.kind === "group") {
      if (cols > 1) ws.mergeCells(xr.number, 1, xr.number, cols);
      xr.font = { bold: true };
    } else if (row.kind === "footer") {
      xr.font = { bold: true };
    }
  }
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = Math.min(50, Math.max(8, w + 2));
  });
}

/** One sheet per data source that has rows (header = keys in order of first appearance). */
export function addRawDataSheets(wb: Workbook, report: Report, usedNames: Set<string>): void {
  for (const w of wb.worksheets) usedNames.add(w.name.toLowerCase());
  for (const ds of report.dataSources) {
    if (!ds.data?.length) continue;
    const header: string[] = [];
    for (const row of ds.data) for (const k of Object.keys(row)) if (!header.includes(k)) header.push(k);
    const ws = wb.addWorksheet(uniqueSheetName(ds.name, usedNames));
    ws.addRows([header, ...ds.data.map((row) => header.map((k) => cellValue(row[k])))]);
  }
}
