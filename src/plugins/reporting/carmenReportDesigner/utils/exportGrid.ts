// Pure, DOM-free builders that turn rendered pages into an Excel layout grid,
// a flat data table and CSV text. The exceljs writer lives elsewhere.
import type { RenderedBand, RenderedPage } from "../engine/reportRenderer";
import type {
  Borders,
  ChartElement,
  HorizontalAlign,
  ReportElement,
  TableElement,
  TextElement,
  VerticalAlign,
} from "../types";

export interface GridCellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSize?: number; // pt
  color?: string; // "#rrggbb"
  fill?: string; // background "#rrggbb"
  hAlign?: HorizontalAlign;
  vAlign?: VerticalAlign;
  wrap?: boolean;
  borders?: Borders;
}
export interface GridCell {
  row: number;
  col: number; // 0-based
  rowSpan: number;
  colSpan: number;
  value: string | number;
  numFmt?: string; // set only when value is a number
  style: GridCellStyle;
}
export interface LayoutGrid {
  columnWidths: number[];
  rowHeights: number[];
  cells: GridCell[];
} // px
export type DataRowKind = "data" | "group" | "footer";
export interface DataTableRow {
  kind: DataRowKind;
  values: (string | number | null)[];
  numFmts: (string | undefined)[];
}
export interface DataTable {
  header: string[];
  rows: DataTableRow[];
}

// ─── Numeric text ────────────────────────────────────────────────

const RE_GROUPED = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;
const RE_PLAIN = /^-?\d+(\.\d+)?$/;

export function parseNumericText(text: string): { value: number; numFmt: string } | null {
  let s = text.trim();
  if (!s) return null;
  // Currency text a Format() mask printed: ฿1,234.50, -฿5.00, $5, 1,234.50 บาท
  let currency = "";
  let suffix = "";
  let m = /^(-?)([฿$])\s?(.*)$/.exec(s);
  if (m) {
    currency = m[2];
    s = m[1] + m[3];
  } else if ((m = /^(.*\d)\s?(บาท)$/.exec(s))) {
    suffix = m[2];
    s = m[1];
  }
  let percent = false;
  let paren = false;
  // Accept "(15)%" and "(15%)".
  for (let i = 0; i < 2; i++) {
    if (!percent && s.charAt(s.length - 1) === "%") {
      percent = true;
      s = s.substring(0, s.length - 1).trim();
    }
    if (!paren && s.charAt(0) === "(" && s.charAt(s.length - 1) === ")") {
      paren = true;
      s = s.substring(1, s.length - 1);
    }
  }
  const grouped = RE_GROUPED.test(s);
  if (!grouped && !RE_PLAIN.test(s)) return null;
  if (/^-?0\d/.test(s)) return null;
  // Doubles hold 15 digits exactly; longer strings are identifiers and stay text.
  if (s.replace(/[^0-9]/g, "").length > 15) return null;
  const dot = s.indexOf(".");
  const decimals = dot >= 0 ? s.length - dot - 1 : 0;
  let value = parseFloat(s.replace(/,/g, ""));
  if (isNaN(value)) return null;
  if (paren) value = -Math.abs(value);
  if (percent) value = Number((value / 100).toPrecision(12));
  let fmt = grouped ? "#,##0" : "0";
  if (decimals > 0) fmt += "." + "0".repeat(decimals);
  if (percent) fmt += "%";
  if (currency) fmt = '"' + currency + '"' + fmt;
  if (suffix) fmt = fmt + ' "' + suffix + '"';
  if (paren) fmt = fmt + ";(" + fmt + ")";
  return { value, numFmt: fmt };
}

// ─── Band walk ───────────────────────────────────────────────────

interface Item {
  x0: number;
  x1: number;
  y: number;
  h: number;
  text: string;
  style: GridCellStyle;
  /** "chart"/"code" items exist only in layout mode. */
  kind: "text" | "chart" | "code";
  /** Source element identity, for the data-only header fallback. */
  src?: { dataField?: string; name?: string };
}
interface WalkedBand {
  band: RenderedBand;
  items: Item[];
}

function textStyle(
  font: { bold?: boolean; italic?: boolean; underline?: boolean; size?: number; color?: string } | undefined,
  bg: string | undefined,
  h: HorizontalAlign | undefined,
  v: VerticalAlign | undefined,
  wrap: boolean | undefined,
  borders: Borders | undefined,
): GridCellStyle {
  const st: GridCellStyle = {};
  if (font) {
    if (font.bold) st.bold = true;
    if (font.italic) st.italic = true;
    if (font.underline) st.underline = true;
    if (font.size) st.fontSize = font.size;
    if (font.color) st.color = font.color;
  }
  if (bg && bg !== "transparent") st.fill = bg;
  if (h) st.hAlign = h;
  if (v) st.vAlign = v;
  if (wrap !== undefined) st.wrap = wrap;
  if (borders) st.borders = borders;
  return st;
}

function elementItems(el: ReportElement, bx: number, layout: boolean, skipHeaderRows = false): Item[] {
  if (el.visible === false) return [];
  const ox = bx + el.x;
  const out: Item[] = [];
  if (el.type === "text") {
    const t = el as TextElement;
    out.push({
      x0: ox,
      x1: ox + t.width,
      y: t.y,
      h: t.height,
      text: t.content == null ? "" : String(t.content),
      style: textStyle(t.font, t.backgroundColor, t.horizontalAlign, t.verticalAlign, t.wordWrap, t.borders),
      kind: "text",
      src: { dataField: t.dataField, name: t.name },
    });
  } else if (el.type === "table") {
    const tb = el as TableElement;
    const td = tb.tableData;
    if (!td) return out;
    const colX: number[] = [0];
    td.columns.forEach((c, i) => colX.push(colX[i] + c.width));
    const rowY: number[] = [0];
    td.rows.forEach((r, i) => rowY.push(rowY[i] + r.height));
    td.cells.forEach((rowCells, r) => {
      // A continuation part carries a copy of the repeated header rows; the first part already has them.
      if (skipHeaderRows && tb.repeatHeader && td.rows[r] && td.rows[r].isHeader) return;
      rowCells.forEach((cell, c) => {
        if (!cell || cell.rowSpan <= 0 || cell.colSpan <= 0) return;
        const c2 = Math.min(c + cell.colSpan, td.columns.length);
        const r2 = Math.min(r + cell.rowSpan, td.rows.length);
        out.push({
          x0: ox + colX[c],
          x1: ox + colX[c2],
          y: el.y + rowY[r],
          h: rowY[r2] - rowY[r],
          text: cell.content == null ? "" : String(cell.content),
          style: textStyle(cell.font, cell.backgroundColor, cell.horizontalAlign, cell.verticalAlign, cell.wordWrap, cell.borders),
          kind: "text",
        });
      });
    });
  } else if (layout && el.type === "chart") {
    const cd = (el as ChartElement).chartData;
    if (!cd) return out;
    const nCols = cd.series.length + 1;
    const cw = el.width / nCols;
    const rowH = 18;
    const put = (row: number, col: number, text: string, bold: boolean) => {
      out.push({
        x0: ox + col * cw,
        x1: ox + (col + 1) * cw,
        y: el.y + row * rowH,
        h: rowH,
        text,
        style: bold ? { bold: true } : {},
        kind: "chart",
      });
    };
    put(0, 0, "", true);
    cd.series.forEach((s, i) => put(0, i + 1, s.name, true));
    cd.categories.forEach((cat, r) => {
      put(r + 1, 0, cat, false);
      cd.series.forEach((s, i) => put(r + 1, i + 1, s.data[r] == null ? "" : String(s.data[r]), false));
    });
  } else if (layout && (el.type === "barcode" || el.type === "qrcode")) {
    const v = (el as { value?: string }).value;
    if (v) {
      out.push({ x0: ox, x1: ox + el.width, y: el.y, h: el.height, text: String(v), style: {}, kind: "code" });
    }
  }
  return out;
}

/** Page furniture signature: texts in (y, x) order with digits removed, so "Page 2 of 5" equals "Page 1 of 5". */
function signature(items: Item[]): string {
  return items
    .filter((it) => it.text !== "")
    .slice()
    .sort((a, b) => a.y - b.y || a.x0 - b.x0)
    .map((it) => it.text.replace(/[0-9]/g, ""))
    .join("\u0001");
}

function walkBands(pages: RenderedPage[], layout: boolean): WalkedBand[] {
  const out: WalkedBand[] = [];
  const seenRepeat: Record<string, boolean> = {};
  const seenHeader: Record<string, boolean> = {};
  const seenFooter: Record<string, boolean> = {};
  const lastFooterSigs: Record<string, boolean> = {};
  const last = pages.length - 1;
  const itemsOf = (band: RenderedBand): Item[] => {
    const items: Item[] = [];
    band.elements.forEach((el) => {
      const skipHdr = !!band.continuation && band.continuation.elementId === el.id;
      // Data-only output ignores the multi-column offset so every column's rows line up.
      elementItems(el, layout ? (band.x ?? 0) : 0, layout, skipHdr).forEach((it) => items.push(it));
    });
    return items;
  };
  if (last >= 0) {
    pages[last].bands.forEach((band) => {
      if (band.bandType === "pageFooter") lastFooterSigs[signature(itemsOf(band))] = true;
    });
  }
  pages.forEach((page, p) => {
    page.bands.forEach((band) => {
      const items = itemsOf(band);
      if (band.bandType === "pageHeader") {
        const sig = signature(items);
        if (seenHeader[sig]) return;
        seenHeader[sig] = true;
      }
      if (band.bandType === "pageFooter") {
        const sig = signature(items);
        // The last page's footers always print (once per signature); an earlier page's footer prints
        // only when its text differs from the closing footers and from any footer already kept.
        if (p < last && (lastFooterSigs[sig] || seenFooter[sig])) return;
        if (p === last && seenFooter[sig]) return;
        seenFooter[sig] = true;
      }
      if (band.bandType === "groupHeader" && band.repeatOnEveryPage) {
        const key = band.bandId + "|" + (band.groupKey ?? "");
        if (seenRepeat[key]) return;
        seenRepeat[key] = true;
      }
      out.push({ band, items });
    });
  });
  return out;
}

// ─── Layout grid ─────────────────────────────────────────────────

const EDGE_MERGE_PX = 2;

function overlaps(a: Item, b: Item): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0;
}

export function pagesToLayoutGrid(pages: RenderedPage[]): LayoutGrid {
  const walked = walkBands(pages, true);
  const usable: WalkedBand[] = walked.map((w) => ({
    band: w.band,
    items: w.items.filter((it) => it.text !== ""),
  }));
  // Keep a minimum width so a zero-width item still spans one column.
  usable.forEach((w) =>
    w.items.forEach((it) => {
      if (it.x1 < it.x0 + EDGE_MERGE_PX) it.x1 = it.x0 + EDGE_MERGE_PX;
    }),
  );

  const raw: number[] = [];
  usable.forEach((w) =>
    w.items.forEach((it) => {
      raw.push(it.x0);
      raw.push(it.x1);
    }),
  );
  raw.sort((a, b) => a - b);
  const edges: number[] = [];
  raw.forEach((e) => {
    if (edges.length === 0 || e - edges[edges.length - 1] >= EDGE_MERGE_PX) edges.push(e);
  });
  const edgeIndex = (x: number): number => {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < edges.length; i++) {
      const d = Math.abs(edges[i] - x);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };
  const columnWidths: number[] = [];
  for (let i = 1; i < edges.length; i++) columnWidths.push(edges[i] - edges[i - 1]);

  const rowHeights: number[] = [];
  const cells: GridCell[] = [];
  usable.forEach((w) => {
    const sorted = w.items.slice().sort((a, b) => a.y - b.y || a.x0 - b.x0);
    const rows: Item[][] = [];
    let cur: Item[] = [];
    sorted.forEach((it) => {
      if (cur.some((o) => overlaps(o, it))) {
        rows.push(cur);
        cur = [];
      }
      cur.push(it);
    });
    if (cur.length > 0) rows.push(cur);
    if (rows.length === 0) {
      // A band with nothing to print still takes its height as a spacer row.
      rowHeights.push(Math.max(1, w.band.height));
      return;
    }
    const h = Math.max(1, w.band.height / rows.length);
    rows.forEach((rowItems) => {
      const rowIdx = rowHeights.length;
      rowHeights.push(h);
      const rowCells: GridCell[] = [];
      rowItems.forEach((it) => {
        const li = edgeIndex(it.x0);
        let ri = edgeIndex(it.x1);
        if (ri <= li) ri = li + 1;
        const num = parseNumericText(it.text);
        const cell: GridCell = {
          row: rowIdx,
          col: li,
          rowSpan: 1,
          colSpan: ri - li,
          value: num ? num.value : it.text,
          style: it.style,
        };
        if (num) cell.numFmt = num.numFmt;
        rowCells.push(cell);
      });
      // Spans in one row must not overlap (a merge over another merge throws in exceljs).
      rowCells.sort((a, b) => a.col - b.col);
      const kept: GridCell[] = [];
      rowCells.forEach((cell) => {
        const prev = kept.length > 0 ? kept[kept.length - 1] : null;
        if (prev && cell.col < prev.col + prev.colSpan) {
          if (cell.col === prev.col) {
            prev.value = String(prev.value) + " " + String(cell.value);
            delete prev.numFmt;
            return;
          }
          prev.colSpan = cell.col - prev.col;
        }
        kept.push(cell);
      });
      kept.forEach((c) => cells.push(c));
    });
  });
  return { columnWidths, rowHeights, cells };
}

// ─── Data table ──────────────────────────────────────────────────

function overlapWidth(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function toValue(text: string): { v: string | number | null; fmt?: string } {
  if (text === "") return { v: null };
  const n = parseNumericText(text);
  return n ? { v: n.value, fmt: n.numFmt } : { v: text };
}

export function pagesToDataTable(pages: RenderedPage[]): DataTable {
  const walked = walkBands(pages, false);

  // First data band in output order, with its page, for column discovery.
  let firstBand: RenderedBand | null = null;
  let firstItems: Item[] = [];
  for (let i = 0; i < walked.length; i++) {
    if (walked[i].band.bandType === "data") {
      firstBand = walked[i].band;
      firstItems = walked[i].items.filter((it) => it.kind === "text").sort((a, b) => a.x0 - b.x0);
      break;
    }
  }
  if (!firstBand || firstItems.length === 0) return { header: [], rows: [] };
  // Distinct columns: items that sit on top of each other (a code line over a description line) share one.
  interface Col {
    x0: number;
    x1: number;
    src: Item[];
  }
  const cols: Col[] = [];
  firstItems.forEach((it) => {
    const w = Math.max(1, it.x1 - it.x0);
    let hit: Col | null = null;
    cols.forEach((c) => {
      if (hit) return;
      c.src.forEach((o) => {
        const ow = Math.max(1, o.x1 - o.x0);
        if (overlapWidth(it.x0, it.x1, o.x0, o.x1) >= Math.min(w, ow) * 0.5) hit = c;
      });
    });
    if (hit) {
      const h = hit as Col;
      h.src.push(it);
      h.x0 = Math.min(h.x0, it.x0);
      h.x1 = Math.max(h.x1, it.x1);
    } else {
      cols.push({ x0: it.x0, x1: it.x1, src: [it] });
    }
  });
  cols.sort((a, b) => a.x0 - b.x0);

  // Header: nearest band above the first data band on its own page.
  const header: string[] = cols.map(() => "");
  let page: RenderedPage | undefined;
  for (let p = 0; p < pages.length; p++) {
    if (pages[p].bands.indexOf(firstBand) >= 0) {
      page = pages[p];
      break;
    }
  }
  const resolved: boolean[] = cols.map(() => false);
  // The band the header came from: a group header holding the column headings must not come back as a group row.
  let headerBandId: string | null = null;
  if (page) {
    const above: RenderedBand[] = [];
    for (let j = page.bands.indexOf(firstBand) - 1; j >= 0; j--) {
      if (page.bands[j].bandType !== "data") above.push(page.bands[j]);
    }
    const textsOf = (b: RenderedBand): Item[] => {
      const bi: Item[] = [];
      b.elements.forEach((el) => {
        if (el.type === "text") elementItems(el, 0, false).forEach((it) => bi.push(it));
      });
      return bi.filter((it) => it.text !== "");
    };
    const covers = (it: Item, c: Col): boolean =>
      overlapWidth(it.x0, it.x1, c.x0, c.x1) >= Math.max(1, c.x1 - c.x0) * 0.5;
    const coverCount = (it: Item): number => cols.filter((c) => covers(it, c)).length;
    // Per column: the lowest single-column text heading it, else the lowest multi-column one.
    const pickFor = (list: Item[], c: Col): { text: string; single: boolean } | null => {
      let single: Item | null = null;
      let multi: Item | null = null;
      list.forEach((it) => {
        if (!covers(it, c)) return;
        if (coverCount(it) === 1) {
          if (!single || it.y + it.h > single.y + single.h) single = it;
        } else if (!multi || it.y + it.h > multi.y + multi.h) multi = it;
      });
      if (single) return { text: (single as Item).text, single: true };
      if (multi) return { text: (multi as Item).text, single: false };
      return null;
    };
    // above[] is nearest-first, so a strict > keeps the nearest band on ties.
    let bestPicks: ({ text: string; single: boolean } | null)[] = [];
    let bestScore = 0;
    above.forEach((b) => {
      const list = textsOf(b);
      const picks = cols.map((c) => pickFor(list, c));
      let score = 0;
      picks.forEach((pk) => {
        if (pk) score += pk.single ? 2 : 1;
      });
      if (score > bestScore) {
        bestScore = score;
        bestPicks = picks;
        headerBandId = b.bandId;
      }
    });
    bestPicks.forEach((pk, ci) => {
      if (pk) {
        header[ci] = pk.text;
        resolved[ci] = true;
      }
    });
  }
  // Fallback: the column's own first source element (y order), by field then name.
  cols.forEach((c, ci) => {
    if (resolved[ci]) return;
    const first = c.src.slice().sort((p, q) => p.y - q.y || p.x0 - q.x0)[0];
    header[ci] = (first && first.src && (first.src.dataField || first.src.name)) || "";
  });

  const bestCol = (it: Item): number => {
    let best = -1;
    let bestW = 0;
    cols.forEach((c, ci) => {
      const w = overlapWidth(it.x0, it.x1, c.x0, c.x1);
      if (w > bestW) {
        bestW = w;
        best = ci;
      }
    });
    return best;
  };
  const blank = (): DataTableRow => ({
    kind: "data",
    values: cols.map(() => null),
    numFmts: cols.map(() => undefined),
  });
  const rows: DataTableRow[] = [];
  walked.forEach((w) => {
    const t = w.band.bandType;
    const texts = w.items.filter((it) => it.kind === "text" && it.text !== "");
    if (t === "data") {
      const row = blank();
      const perCol: Item[][] = cols.map(() => []);
      w.items.forEach((it) => {
        if (it.kind !== "text" || it.text === "") return;
        const ci = bestCol(it);
        if (ci >= 0) perCol[ci].push(it);
      });
      perCol.forEach((list, ci) => {
        if (list.length === 0) return;
        list.sort((p, q) => p.y - q.y || p.x0 - q.x0);
        if (list.length === 1) {
          const { v, fmt } = toValue(list[0].text);
          row.values[ci] = v;
          row.numFmts[ci] = fmt;
        } else {
          row.values[ci] = list.map((it) => it.text).join("\n");
        }
      });
      rows.push(row);
    } else if (t === "groupHeader") {
      // Column headings in a group header are already the table header; keep only the group's own text.
      const own =
        w.band.bandId === headerBandId
          ? texts.filter((it) => {
              const ci = bestCol(it);
              return ci < 0 || it.text !== header[ci];
            })
          : texts;
      if (own.length === 0) return;
      const row = blank();
      row.kind = "group";
      row.values[0] = own
        .slice()
        .sort((a, b) => a.x0 - b.x0)
        .map((it) => it.text)
        .join(" ");
      rows.push(row);
    } else if (t === "groupFooter" || t === "reportFooter") {
      if (texts.length === 0) return;
      const row = blank();
      row.kind = "footer";
      const loose: string[] = [];
      texts
        .slice()
        .sort((a, b) => a.x0 - b.x0)
        .forEach((it) => {
          const ci = bestCol(it);
          if (ci < 0 || row.values[ci] !== null) {
            loose.push(it.text);
            return;
          }
          const { v, fmt } = toValue(it.text);
          row.values[ci] = v;
          row.numFmts[ci] = fmt;
        });
      if (loose.length > 0) {
        row.values[0] = row.values[0] === null ? loose.join(" ") : row.values[0];
      }
      rows.push(row);
    }
  });
  return { header, rows };
}

// ─── CSV ─────────────────────────────────────────────────────────

function plainNumber(n: number): string {
  const t = String(n);
  if (t.indexOf("e") < 0) return t;
  const f = n.toFixed(20);
  return f.indexOf(".") >= 0 ? f.replace(/0+$/, "").replace(/\.$/, "") : f;
}

// Same OWASP guard as src/utils/csvExport.ts: a real negative number stays as is.
function neutraliseFormula(v: string): string {
  // A bare "-" (a common empty placeholder) cannot start a formula either.
  if (v === "-" || /^-\d+(\.\d+)?$/.test(v)) return v;
  return /^[=+@\t\r-]/.test(v) ? "'" + v : v;
}

function csvField(v: string | number | null): string {
  if (v === null) return "";
  const s = typeof v === "number" ? plainNumber(v) : neutraliseFormula(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** Data rows only; UTF-8 BOM + CRLF + RFC 4180 quoting; numbers printed without thousand separators. */
export function dataTableToCsv(table: DataTable): string {
  const lines: string[] = [table.header.map(csvField).join(",")];
  table.rows.forEach((r) => {
    if (r.kind === "data") lines.push(r.values.map(csvField).join(","));
  });
  return "﻿" + lines.join("\r\n");
}
