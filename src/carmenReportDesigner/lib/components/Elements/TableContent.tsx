import { Fragment, useMemo, type CSSProperties } from "react";
import type { TableElement, RenderContext } from "../../../types";
import { fontToCSS, bordersToCSS, evaluateExpression, applyFormat, applyMask } from "../../../utils/elementFactory";

type TableCell = TableElement["tableData"]["cells"][number][number];

export interface TableContentProps {
  element: TableElement;
  previewMode: boolean;
  dataRow?: Record<string, any>;
  renderContext?: RenderContext;
}

const DEFAULT_CELL_FONT = {
  family: "Microsoft YaHei",
  size: 12,
  bold: false,
  italic: false,
  underline: false,
  color: "#333",
};

/** Cells that are covered by a merge keep a slot but draw nothing. */
const isCovered = (c: TableCell) => c.rowSpan <= 0 || c.colSpan <= 0;

/** JS `Number(v) || fallback`, as the core reads table sizes. */
const size = (v: unknown, fallback: number) => Number(v) || fallback;

/**
 * A cell's span as the PDF writer reads it (engine/pdf/table.ts): `null` or
 * <= 0 hides the cell, an absent span shows it but spans nothing, otherwise ceil(span).
 */
function spanOf(v: unknown): number | null {
  if (v === null) return null;
  if (v === undefined) return 0;
  const n = Number(v);
  if (Number.isNaN(n)) return 0;
  return n <= 0 ? null : Math.ceil(n);
}

/** Sum of `sizes[start + k] || fallback` for `k < count` (past the end every step adds `fallback`). */
function extent(count: number, start: number, sizes: unknown[], fallback: number): number {
  const inside = Math.max(0, Math.min(sizes.length - start, count));
  let sum = 0;
  for (let k = 0; k < inside; k++) sum += size(sizes[start + k], fallback);
  return sum + (count - inside) * fallback;
}

interface PlacedCell {
  cell: TableCell;
  isHeader: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Preview cell boxes placed exactly like the PDF (the PDF writer `draw_table`, a port of the old TS
 * pdfGenerator): an x cursor per row that advances by a drawn cell's spanned width AND by every
 * hidden / missing cell's own column, so columns after a merge shift right as they do in the PDF.
 * Row y advances by `row.height` with no fallback (absent -> 0 as in the core).
 */
function placeCells(element: TableElement): PlacedCell[] {
  const td = element.tableData;
  const columns = td?.columns ?? [];
  const rows = td?.rows ?? [];
  const colWidths = columns.map((c) => c.width);
  const rowHeights = rows.map((r) => r.height);
  const out: PlacedCell[] = [];
  let y = 0;
  rows.forEach((row, ri) => {
    let x = 0;
    columns.forEach((col, ci) => {
      const colW = size(col.width, 120);
      const cell = td.cells?.[ri]?.[ci];
      const cs = cell ? spanOf(cell.colSpan) : null;
      const rs = cell ? spanOf(cell.rowSpan) : null;
      if (!cell || cs === null || rs === null) {
        x += colW;
        return;
      }
      const w = extent(cs, ci, colWidths, 120);
      const h = extent(rs, ri, rowHeights, 28);
      out.push({ cell, isHeader: !!row.isHeader, x, y, w, h });
      x += w;
    });
    const rh = Number(row.height);
    y += Number.isFinite(rh) ? rh : 0;
  });
  return out;
}

/**
 * Text placement inside a preview cell, as the PDF writer `drawText` places it: lines wrap within
 * the width minus left/right padding unless `wordWrap` is false (unset wraps), at 1.15 x font size;
 * the line block sits on the top padding, the bottom padding, or centred (verticalAlign, default
 * middle); horizontalAlign "left" / "right" respect the padding, anything else centres.
 */
function previewTextStyle(p: PlacedCell): CSSProperties {
  const pad = p.cell.padding;
  const left = size(pad?.left, 4);
  const right = size(pad?.right, 4);
  const align: CSSProperties["textAlign"] =
    p.cell.horizontalAlign === "left" || p.cell.horizontalAlign === "right" ? p.cell.horizontalAlign : "center";
  const v = p.cell.verticalAlign;
  const place: CSSProperties =
    v === "top"
      ? { top: size(pad?.top, 2) + "px" }
      : v === "bottom"
        ? { bottom: size(pad?.bottom, 2) + "px" }
        : { top: "50%", transform: "translateY(-50%)" };
  const wrap = p.cell.wordWrap !== false;
  return {
    left: left + "px",
    right: right + "px",
    ...place,
    lineHeight: 1.15,
    textAlign: align,
    whiteSpace: wrap ? "pre-wrap" : "pre",
    wordBreak: wrap ? "break-word" : "normal",
  };
}

export function TableContent({ element, previewMode, dataRow, renderContext }: TableContentProps) {
  // Auto-grow needs no DOM measuring here: the PDF writer grows auto-grow rows while laying out a
  // band, so the preview pages already carry the grown `row.height` that the markup below uses.
  const placed = useMemo(() => (previewMode ? placeCells(element) : []), [previewMode, element]);

  /** Display text of one cell (expression, format, name heuristics, mask). */
  const cellText = (cell: TableCell): string => {
    const source = cell.expression || cell.content || cell.dataField || "";
    if (!previewMode) return source;

    const evaluated = evaluateExpression(source, dataRow, renderContext);
    let text = String(evaluated !== undefined && evaluated !== null ? evaluated : "");

    if (cell.format) {
      text = applyFormat(text, cell.format);
    } else {
      const num = Number(text);
      if (!isNaN(num) && text.trim() !== "" && !text.startsWith("[")) {
        const ref = cell.content || "";
        if (ref.trim().startsWith("=")) {
          // a formula: leave the value as evaluated (the name heuristic is for plain field refs)
        } else if (/price|amount|Price|Amount|金额|单价/.test(ref)) {
          text = num.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        } else if (/qty|Qty|no|数量/.test(ref)) {
          text = num.toLocaleString("zh-CN");
        }
      }
    }

    return cell.mask ? applyMask(text, cell.mask) : text;
  };

  const cellStyle = (cell: TableCell, isHeader: boolean): CSSProperties => {
    const pad = cell.padding;
    return {
      backgroundColor: cell.backgroundColor || (isHeader ? "#f0f4f8" : "#fff"),
      ...bordersToCSS(cell.borders || {}),
      ...fontToCSS(cell.font || DEFAULT_CELL_FONT),
      textAlign: cell.horizontalAlign || "left",
      verticalAlign: cell.verticalAlign || "middle",
      padding: `${pad?.top || 2}px ${pad?.right || 4}px ${pad?.bottom || 2}px ${pad?.left || 4}px`,
      // Unset wraps, as the PDF does. The PDF never clips, so preview lets text overflow the cell.
      whiteSpace: cell.wordWrap !== false ? "pre-wrap" : "nowrap",
      wordBreak: cell.wordWrap !== false ? "break-word" : "normal",
      overflow: previewMode ? "visible" : "hidden",
      textOverflow: previewMode ? "clip" : undefined,
    };
  };

  if (previewMode) {
    return (
      <div className="table-element-content is-preview">
        {placed.map((p) => (
          <div
            key={p.cell.id}
            className="table-preview-cell"
            style={{
              ...cellStyle(p.cell, p.isHeader),
              left: p.x + "px",
              top: p.y + "px",
              width: p.w + "px",
              height: p.h + "px",
              padding: 0,
            }}
          >
            <span className="table-preview-text" style={previewTextStyle(p)}>
              {cellText(p.cell)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="table-element-content">
      <table>
        <colgroup>
          {element.tableData.columns.map((col) => (
            <col key={col.id} style={{ width: col.width + "px" }} />
          ))}
        </colgroup>
        <tbody>
          {element.tableData.rows.map((row, ri) => (
            <tr key={row.id} style={{ height: row.height + "px" }}>
              {element.tableData.cells[ri].map((cell) => (
                <Fragment key={cell.id}>
                  {!isCovered(cell) && (
                    <td rowSpan={cell.rowSpan} colSpan={cell.colSpan} style={cellStyle(cell, row.isHeader)}>
                      {cellText(cell)}
                    </td>
                  )}
                </Fragment>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
