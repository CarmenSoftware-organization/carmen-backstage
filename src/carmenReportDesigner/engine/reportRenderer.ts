/**
 * Report rendering pipeline.
 *
 * Turns a report template plus data into rendered bands / pages:
 *   data resolution -> sort & filter -> grouping -> band expansion
 *   -> printIf -> pagination (header/footer repetition) -> variables
 *   -> per-element layout (expressions, auto-grow) and conditional formatting.
 */

import type {
  Report,
  Band,
  ReportElement,
  RenderContext,
  TextElement,
  TableElement,
  ChartElement,
  TableCell,
  PageSettings,
  SubreportElement,
  SubPart,
  Borders,
  BorderConfig,
} from "../types";
import { evaluateExpression } from "../utils/elementFactory";
import { currentRenderParams } from "./params";
import { bindChartData, isChartBound } from "./chartData";
import { getDataSourceData } from "../utils/dataRegistry";
import { childRowIndex, currentSubreports, inChildReport, subreportDepth } from "./subreports";
import { getT } from "../i18n/locale";
import { listPages, reportForPage } from "../utils/reportPages";
import { decimalSum } from "../utils/formulaEngine";

// ─── Public types ────────────────────────────────────────────────

export interface RenderedBand {
  bandId: string;
  bandType: string;
  height: number;
  backgroundColor: string;
  elements: ReportElement[];
  dataRow?: Record<string, any>;
  renderContext: RenderContext;
  dataIndex?: number;
  groupKey?: string;
  isGroupBoundary?: boolean;
  /** If true, this band starts a new page */
  pageBreakBefore?: boolean;
  /** If true, this band ends with a new page */
  pageBreakAfter?: boolean;
  /** If true, this group header repeats on every page */
  repeatOnEveryPage?: boolean;
  /** If true, this band should stay on the same page as the next band */
  keepTogether?: boolean;
  /** Template flag: collapse the band to its lowest printed element (applied in layout). */
  canShrink?: boolean;
  /** Template flag (report summary): print at the page foot. */
  printOnBottom?: boolean;
  /** Template flag (group header): keep the whole group on one page when it fits. */
  keepGroupTogether?: boolean;
  /** Column index for multi-column layout (0-based) */
  columnIndex?: number;
  /** Offset inside the content area (px). Set only when the page has more than one column. */
  x?: number;
  y?: number;
  /** Set on the second and later parts of a band that was split across pages (element = the one that continues). */
  continuation?: { elementId: string; part: number };
}

export interface RenderedPage {
  bands: RenderedBand[];
  pageNumber: number;
  totalContentHeight: number;
  /** Paper of the design page this output page came from (pages can differ). */
  pageSettings?: PageSettings;
}

/** Continuous numbering when several design pages render into one output. */
interface PageNumbering {
  /** Output pages produced by earlier design pages. */
  offset: number;
  /** Output pages across the whole report. */
  total: number;
}

export interface RenderedReport {
  pages: RenderedPage[];
  totalPages: number;
}

export interface DataGroup {
  key: string;
  startIndex: number;
  endIndex: number;
  rows: Record<string, any>[];
}

export interface CrossTabResult {
  rowHeaders: string[];
  columnHeaders: string[];
  values: (number | string)[][];
  rowTotals: (number | string)[];
  columnTotals: (number | string)[];
  grandTotal: number | string;
}

/** Progress callback for async rendering */
export type RenderProgressCallback = (stage: string, current: number, total: number) => void;

type Row = Record<string, any>;

// ─── Data resolution ─────────────────────────────────────────────

const DATA_BAND_TYPES = new Set(["data", "detail", "groupHeader", "groupFooter"]);

function dataSourceFor(band: Band, report: Report) {
  return band.dataSourceId
    ? report.dataSources.find((d) => d.id === band.dataSourceId)
    : report.dataSources.find((d) => d.type !== "dataset");
}

/** Rows of the band's data source, from inline data only (sync). */
export function resolveBandData(band: Band, report: Report): Row[] {
  if (!DATA_BAND_TYPES.has(band.type)) return [];
  return dataSourceFor(band, report)?.data || [];
}

/** Like resolveBandData, but API / database sources go through the data registry. */
export async function resolveBandDataAsync(band: Band, report: Report): Promise<Row[]> {
  if (!DATA_BAND_TYPES.has(band.type)) return [];
  const ds = dataSourceFor(band, report);
  if (!ds) return [];
  if (ds.type === "json") return ds.data || [];
  return getDataSourceData(ds.id);
}

// ─── Sort & filter ───────────────────────────────────────────────

/**
 * Filter rows with `filterExpression` (errors keep the row), then sort by each
 * sort expression ("field" ascending, "-field" descending; "=formula" / "-=formula"
 * sorts by a value computed per row). Expressions are applied last-to-first with a
 * stable sort so the first one dominates.
 */
export function sortAndFilterData(
  data: Row[],
  sortExpressions?: string[],
  filterExpression?: string,
): Row[] {
  let rows = data;

  if (filterExpression && rows.length > 0) {
    rows = rows.filter((row) => {
      try {
        return !!evaluateExpression(filterExpression, row);
      } catch {
        return true;
      }
    });
  }

  if (sortExpressions && sortExpressions.length > 0) {
    rows = [...rows];
    for (const expr of [...sortExpressions].reverse()) {
      const desc = expr.startsWith("-");
      const field = desc ? expr.slice(1) : expr;
      const keyOf = rowKey(field);
      const keys = new Map<Row, unknown>();
      for (const row of rows) keys.set(row, keyOf(row));
      rows.sort((a, b) => {
        const va = keys.get(a) as any;
        const vb = keys.get(b) as any;
        if (va == null && vb == null) return 0;
        if (va == null) return 1; // nulls always last
        if (vb == null) return -1;
        const cmp = va < vb ? -1 : va > vb ? 1 : 0;
        return desc ? -cmp : cmp;
      });
    }
  }

  return rows;
}

// ─── Grouping ────────────────────────────────────────────────────

const stripBraces = (s: string) => s.replace(/^\{|\}$/g, "");

/**
 * Reader of a sort / group key: "{field}" or "field" reads the row's field, "=formula" is
 * evaluated for the row (an evaluation error reads as undefined).
 */
function rowKey(expression: string): (row: Row) => unknown {
  if (expression.charAt(0) === "=") {
    return (row) => {
      try {
        return evaluateExpression(expression, row);
      } catch {
        return undefined;
      }
    };
  }
  const field = stripBraces(expression);
  return (row) => row[field];
}

/**
 * Split rows into runs of equal group value (after sorting by it). The expression is a
 * field ("{dept}") or a formula ("=If({by} == 'vendor', {vendor}, {location})").
 * Without an expression everything lands in one "__all__" group.
 */
export function computeGroups(data: Row[], groupExpression?: string): DataGroup[] {
  if (!groupExpression || data.length === 0) {
    return [{ key: "__all__", startIndex: 0, endIndex: data.length - 1, rows: data }];
  }

  const keyOf = rowKey(groupExpression);
  const keys = new Map<Row, any>();
  for (const row of data) keys.set(row, keyOf(row));
  const sorted = [...data].sort((a, b) => {
    const va = keys.get(a);
    const vb = keys.get(b);
    return va < vb ? -1 : va > vb ? 1 : 0;
  });

  const groups: DataGroup[] = [];
  let key: string | null = null;
  let start = 0;
  sorted.forEach((row, i) => {
    const v = String(keys.get(row) ?? "");
    if (key === null) {
      key = v;
      start = i;
    } else if (v !== key) {
      groups.push({ key, startIndex: start, endIndex: i - 1, rows: sorted.slice(start, i) });
      key = v;
      start = i;
    }
  });
  if (key !== null) {
    groups.push({ key, startIndex: start, endIndex: sorted.length - 1, rows: sorted.slice(start) });
  }
  return groups;
}

// ─── Aggregates ──────────────────────────────────────────────────

/** sum / count / avg / min / max of `field` over rows (0 when empty or no field). */
export function computeAggregate(
  func: "sum" | "count" | "avg" | "min" | "max",
  data: Row[],
  field?: string,
): number {
  if (data.length === 0) return 0;
  if (func === "count") return data.length;
  if (!field) return 0;

  const name = stripBraces(field);
  const read = (row: any): number => {
    if (row == null) return 0;
    if (row[name] !== undefined) return Number(row[name]) || 0;
    let cur = row;
    for (const part of name.split(".")) {
      if (cur == null) return 0;
      cur = cur[part.replace(/\[(\w+)\]/g, ".$1").replace(/^\./, "")];
    }
    return Number(cur) || 0;
  };

  const nums = data.map(read);
  const total = decimalSum(nums);
  switch (func) {
    case "sum":
      return total;
    case "avg":
      return total / nums.length;
    case "min":
      return Math.min(...nums);
    case "max":
      return Math.max(...nums);
    default:
      return 0;
  }
}

// ─── Band conditions ─────────────────────────────────────────────

/** printIf check; a missing condition or an evaluation error prints the band. */
function shouldPrintBand(band: Band, dataRow?: Row): boolean {
  if (!band.printIf) return true;
  try {
    return !!evaluateExpression(band.printIf, dataRow);
  } catch {
    return true;
  }
}

const elementsOf = (report: Report, band: Band): ReportElement[] =>
  (band.elements || []).map((id) => report.elements[id]).filter(Boolean);

// ─── Data sections ───────────────────────────────────────────────

/** One data band with the group and detail bands that belong to it, printed as one block. */
interface DataSection {
  dataBand: Band;
  groupHeaders: Band[];
  groupFooters: Band[];
  detailBands: Band[];
  /** Distinct group-header expressions, outermost first. */
  levels: string[];
}

/**
 * The report's data bands in band order, each with the bands it owns. With one data band every
 * group header / footer and detail band belongs to it, wherever it sits. With several, ownership
 * follows band order: a group header belongs to the next data band below it, a group footer or
 * detail band to the nearest data band above it (falling back to the last / first data band).
 */
function dataSectionsOf(report: Report): DataSection[] {
  const bands = report.bands;
  const dataAt: number[] = [];
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    // a data band bound to a source the report does not declare prints nothing and owns nothing
    if (b.type !== "data" || (b.dataSourceId && !report.dataSources.some((d) => d.id === b.dataSourceId))) continue;
    dataAt.push(i);
  }
  const sections: DataSection[] = dataAt.map((i) => ({
    dataBand: bands[i],
    groupHeaders: [],
    groupFooters: [],
    detailBands: [],
    levels: [],
  }));
  if (sections.length === 0) return sections;

  const below = (i: number): number => {
    for (let k = 0; k < dataAt.length; k++) if (dataAt[k] > i) return k;
    return dataAt.length - 1;
  };
  const above = (i: number): number => {
    for (let k = dataAt.length - 1; k >= 0; k--) if (dataAt[k] < i) return k;
    return 0;
  };
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (b.type === "groupHeader") sections[sections.length === 1 ? 0 : below(i)].groupHeaders.push(b);
    else if (b.type === "groupFooter") sections[sections.length === 1 ? 0 : above(i)].groupFooters.push(b);
    else if (b.type === "detail") sections[sections.length === 1 ? 0 : above(i)].detailBands.push(b);
  }
  for (const s of sections) {
    for (const gh of s.groupHeaders) {
      if (gh.groupExpression && s.levels.indexOf(gh.groupExpression) < 0) s.levels.push(gh.groupExpression);
    }
  }
  return sections;
}

/** Group level of a group band within its section: a band without an expression of its own is outermost. */
function levelIn(section: DataSection, band: Band): number {
  const at = band.groupExpression ? section.levels.indexOf(band.groupExpression) : -1;
  return at < 0 ? 0 : at;
}

// ─── Band expansion ──────────────────────────────────────────────

function expandBands(report: Report, _globalData: Row[], totalPages: number): RenderedBand[] {
  const out: RenderedBand[] = [];

  const titleBand = report.bands.find((b) => b.type === "title");
  const headerBand = report.bands.find((b) => b.type === "reportHeader");
  const footerBand = report.bands.find((b) => b.type === "reportFooter");
  const sections = dataSectionsOf(report);
  // Child rows grouped by childField, built once per detail band.
  const detailIndex = new Map<string, Map<string, Row[]>>();
  for (const section of sections) {
    for (const db of section.detailBands) {
      if (!db.dataSourceId || !db.masterField || !db.childField) continue;
      const idx = new Map<string, Row[]>();
      for (const child of resolveBandData(db, report)) {
        const raw = child?.[db.childField];
        if (raw === null || raw === undefined) continue;
        const key = String(raw);
        const list = idx.get(key);
        if (list) list.push(child);
        else idx.set(key, [child]);
      }
      detailIndex.set(db.id, idx);
    }
  }

  const sectionRows = sections.map((s) =>
    sortAndFilterData(resolveBandData(s.dataBand, report), s.dataBand.sortExpressions, s.dataBand.filterExpression),
  );
  // Title, report header and report footer see the first data band's rows, as with one data band.
  const dataRows = sectionRows.length > 0 ? sectionRows[0] : [];

  const firstRow = withSources(report, sections[0]?.dataBand.dataSourceId || report.dataSources[0]?.id);
  const makeContext = (pageNumber: number, extra?: Partial<RenderContext>): RenderContext => ({
    pageNumber,
    totalPages,
    allData: dataRows,
    reportName: report.name,
    ...withParams(),
    ...firstRow,
    ...extra,
  });

  /** Natural height of a data band: lowest element edge, at least 20. */
  const naturalHeight = (band: Band): number => {
    let bottom = 0;
    for (const el of elementsOf(report, band)) bottom = Math.max(bottom, el.y + el.height);
    return Math.max(20, bottom);
  };

  /** Fields every rendered band copies from its template band. */
  const base = (band: Band, bandType: string, elements: ReportElement[]) => ({
    bandId: band.id,
    bandType,
    height: band.height,
    backgroundColor: band.backgroundColor,
    elements,
    pageBreakBefore: band.newPageBefore,
    pageBreakAfter: band.newPageAfter,
    keepTogether: band.keepTogether,
    canShrink: band.canShrink,
    printOnBottom: band.printOnBottom,
    keepGroupTogether: band.keepGroupTogether,
  });

  /** Title / report header: once, only when visible, printable and non-empty. */
  const pushSingle = (band: Band | undefined, type: string, extra?: Partial<RenderedBand>, ctx?: RenderContext) => {
    if (!band || !band.visible || !shouldPrintBand(band)) return;
    const els = elementsOf(report, band);
    if (els.length === 0) return;
    out.push({ ...base(band, type, els), renderContext: ctx ?? makeContext(1), ...extra });
  };

  /**
   * One data band with its groups and detail bands. Totals without a group (allData), RowNumber and
   * AbsRowNumber count this section's rows only; its source's fields fill `{source.field}`.
   */
  const emitSection = (section: DataSection, rows: Row[]) => {
    const { dataBand, groupHeaders, groupFooters, detailBands, levels } = section;
    if (rows.length === 0) return;
    const ownRow = withSources(report, dataBand.dataSourceId || report.dataSources[0]?.id);
    const sectionContext = (extra?: Partial<RenderContext>): RenderContext =>
      makeContext(1, { allData: rows, ...ownRow, ...extra });

    const headerFor = (gh: Band, ghEls: ReportElement[], g: DataGroup): RenderedBand => ({
      ...base(gh, "groupHeader", ghEls),
      dataRow: g.rows[0],
      groupKey: g.key,
      isGroupBoundary: true,
      renderContext: sectionContext({ groupData: g.rows, rowIndices: [g.startIndex, g.endIndex] }),
      repeatOnEveryPage: gh.repeatOnEveryPage,
    });

    const emitRows = (group: DataGroup) => {
      if (!dataBand.visible) return;
      group.rows.forEach((row, i) => {
        if (!shouldPrintBand(dataBand, row)) return;
        const index = group.startIndex + i;
        const dataRow: Row = { ...row, __rowIndex: index };
        // RowNumber (restarts per innermost group) / AbsRowNumber: non-enumerable so the row's
        // serialized shape (goldens, pageData) is unchanged
        Object.defineProperty(dataRow, "__rowNumber", { value: i + 1, enumerable: false });
        Object.defineProperty(dataRow, "__absRowNumber", { value: index + 1, enumerable: false });
        out.push({
          ...base(dataBand, "data", elementsOf(report, dataBand)),
          height: Math.max(dataBand.height, naturalHeight(dataBand)),
          dataRow,
          dataIndex: index,
          renderContext: sectionContext(),
        });
        for (const db of detailBands) {
          if (!db.visible) continue;
          const mv = row?.[db.masterField!];
          if (mv === null || mv === undefined) continue;
          const kids = detailIndex.get(db.id)?.get(String(mv));
          if (!kids) continue;
          const dbEls = elementsOf(report, db);
          for (let ci = 0; ci < kids.length; ci++) {
            const child = kids[ci];
            if (!shouldPrintBand(db, child)) continue;
            out.push({
              ...base(db, "detail", dbEls),
              height: Math.max(db.height, naturalHeight(db)),
              dataRow: { ...child, __rowIndex: ci },
              renderContext: sectionContext(),
            });
          }
        }
      });
    };

    /** One group of `level`: its headers, then the next level (or the rows), then its footers. */
    const emitGroup = (group: DataGroup, level: number) => {
      for (const gh of groupHeaders) {
        if (levelIn(section, gh) !== level) continue;
        if (!gh.visible || !shouldPrintBand(gh, group.rows[0])) continue;
        const ghEls = elementsOf(report, gh);
        if (ghEls.length === 0) continue;
        out.push(headerFor(gh, ghEls, group));
      }

      if (level + 1 < levels.length) {
        for (const sub of computeGroups(group.rows, levels[level + 1])) {
          // sub-group positions are relative to this group's rows
          emitGroup({ ...sub, startIndex: group.startIndex + sub.startIndex, endIndex: group.startIndex + sub.endIndex }, level + 1);
        }
      } else {
        emitRows(group);
      }

      const lastRow = group.rows[group.rows.length - 1];
      for (const gf of groupFooters) {
        if (levelIn(section, gf) !== level) continue;
        if (!gf.visible || !shouldPrintBand(gf, lastRow)) continue;
        const gfEls = elementsOf(report, gf);
        if (gfEls.length === 0) continue;
        out.push({
          ...base(gf, "groupFooter", gfEls),
          dataRow: lastRow,
          groupKey: group.key,
          isGroupBoundary: true,
          renderContext: sectionContext({ groupData: group.rows, rowIndices: [group.startIndex, group.endIndex] }),
        });
      }
    };

    const top: DataGroup[] = levels.length > 0
      ? computeGroups(rows, levels[0])
      : [{ key: "__all__", startIndex: 0, endIndex: rows.length - 1, rows }];
    for (const group of top) emitGroup(group, 0);
  };

  pushSingle(titleBand, "title");
  pushSingle(headerBand, "reportHeader");

  sections.forEach((section, i) => emitSection(section, sectionRows[i]));

  pushSingle(
    footerBand,
    "reportFooter",
    { dataRow: dataRows.length > 0 ? dataRows[dataRows.length - 1] : undefined },
    makeContext(1, { allData: dataRows }),
  );

  // Band level expressions (height / backgroundColor / visible), per row.
  const templateById = new Map(report.bands.map((b) => [b.id, b]));
  const bound = out.flatMap((rb) => {
    const exprs = templateById.get(rb.bandId)?.expressions;
    if (!exprs) return [rb];
    const props = { expressions: exprs, height: rb.height, backgroundColor: rb.backgroundColor, visible: true };
    applyPropertyExpressions(props, rb.dataRow, rb.renderContext);
    if (!props.visible) return [];
    return [{ ...rb, height: Math.max(0, props.height), backgroundColor: props.backgroundColor }];
  });

  return bound.map((rb) => {
    const layout = layoutBandElements(rb.elements, rb.dataRow, rb.renderContext);
    const height = bandHeight(rb, layout);
    return { ...rb, elements: stretchToBottom(layout.elements, height), height };
  });
}

/**
 * Laid-out height of a band: its designed height or the grown height, whichever is larger. A
 * `canShrink` band then collapses to the lowest bottom edge of its printed elements (texts
 * shrunk to nothing are not in the layout), 0 when none remain; never above the grown height.
 */
function bandHeight(rb: RenderedBand, layout: { elements: ReportElement[]; height: number }): number {
  const grown = Math.max(rb.height, layout.height);
  if (!rb.canShrink) return grown;
  let bottom = 0;
  // shrunk texts are already absent from layout.elements; a 0-height line still counts
  for (const el of layout.elements) bottom = Math.max(bottom, el.y + el.height);
  return Math.min(grown, bottom);
}

/**
 * `growToBottom` elements stretched to the band's laid-out height (FastReport GrowToBottom), so the
 * cells of a row whose neighbour grew keep one height. Elements already reaching it are unchanged.
 */
function stretchToBottom(elements: ReportElement[], height: number): ReportElement[] {
  const short = (e: ReportElement) => e.growToBottom === true && e.y + e.height < height;
  return elements.some(short) ? elements.map((e) => (short(e) ? { ...e, height: height - e.y } : e)) : elements;
}

// ─── Splitting a band across pages ───────────────────────────────

/**
 * How one element type is cut at a row boundary. `room` is the height available from the
 * element's own top edge. Returns null when nothing can be cut off to fit in `room`.
 * `head` stays on this page, `tail` continues on the next; both carry their own `height`.
 * Subreport joins this registry beside "table" in a later phase.
 */
type ElementSplitter = (
  el: ReportElement,
  room: number,
  continued: boolean,
) => { head: ReportElement; tail: ReportElement } | null;

const rowHeight = (h: number | undefined): number => (typeof h === "number" && Number.isFinite(h) ? h : 0);

/** True when a row span reaches over the boundary before row `k` (cutting there would tear a merged cell). */
function spanCrosses(cells: TableCell[][], k: number): boolean {
  for (let r = 0; r < k; r++) {
    for (const c of cells[r] ?? []) {
      if (c && typeof c.rowSpan === "number" && c.rowSpan > 1 && r + c.rowSpan > k) return true;
    }
  }
  return false;
}

const splitTable: ElementSplitter = (el, room) => {
  const t = el as TableElement;
  const { rows, cells, columns } = t.tableData;
  const headerCount = t.repeatHeader ? rows.findIndex((r) => !r.isHeader) : 0;
  const header = headerCount < 0 ? rows.length : headerCount;
  // keep at least one body row on this part, so every part makes progress
  let sum = 0;
  let cut = -1;
  for (let k = 1; k < rows.length; k++) {
    sum += rowHeight(rows[k - 1].height);
    if (sum > room) break;
    if (k > header && !spanCrosses(cells, k)) cut = k;
  }
  if (cut < 0) return null;
  const headHeight = rows.slice(0, cut).reduce((a, r) => a + rowHeight(r.height), 0);
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const tailRows = [...clone(rows.slice(0, header)), ...clone(rows.slice(cut))];
  const tailCells = [...clone(cells.slice(0, header)), ...clone(cells.slice(cut))];
  const tailHeight = tailRows.reduce((a, r) => a + rowHeight(r.height), 0);
  const head = clone(el) as TableElement;
  head.tableData = { columns: clone(columns), rows: clone(rows.slice(0, cut)), cells: clone(cells.slice(0, cut)) };
  head.height = headHeight;
  const tail = clone(el) as TableElement;
  tail.tableData = { columns: clone(columns), rows: tailRows, cells: tailCells };
  tail.height = tailHeight;
  return { head, tail };
};

/** Cuts a per-row subreport after the last whole child band that fits; each half keeps its own band slices. */
const splitSubreport: ElementSplitter = (el, room) => {
  const parts = (el as SubreportElement).subParts;
  if (!parts || parts.length < 2) return null;
  let sum = 0;
  let cut = -1;
  for (let k = 1; k < parts.length; k++) {
    sum += parts[k - 1].height;
    if (sum > room) break;
    cut = k;
  }
  if (cut < 0) return null;
  const total = (ps: SubPart[]) => ps.reduce((a, p) => a + p.height, 0);
  // parts are shared by reference: they carry the child's row and context (its whole row set), which must
  // not be deep-copied per split, and nothing downstream mutates them (flatten copies each element shallowly)
  const headParts = parts.slice(0, cut);
  const tailParts = parts.slice(cut);
  const head: SubreportElement = { ...(el as SubreportElement), subParts: headParts, height: total(headParts) };
  const tail: SubreportElement = { ...(el as SubreportElement), subParts: tailParts, height: total(tailParts) };
  return { head, tail };
};

/** Elements starting within this many px above an element's old bottom count as beside it, not below (same tolerance as growth push-down). */
const BELOW_TOLERANCE = 2;

const SPLITTERS: Partial<Record<ReportElement["type"], ElementSplitter>> = { table: splitTable, subreport: splitSubreport };

/** True when the band holds an element a page break may cut (a table or per-row subreport). */
export function hasSplittable(band: RenderedBand): boolean {
  return band.elements.some((el) => isSplittable(el));
}

/** A table, or a per-row subreport that printed parts (the legacy placeholder has none and never splits). */
function isSplittable(el: ReportElement): boolean {
  if (el.visible === false || SPLITTERS[el.type] === undefined) return false;
  return el.type !== "subreport" || ((el as SubreportElement).subParts?.length ?? 0) > 0;
}

/**
 * Cut `band` so its first part fits in `room`. The first splittable element that overruns `room`
 * is cut at a row boundary; elements above or beside it stay in part 1, elements that start below
 * it move to part 2, after the continued element (shifted up to follow it). Returns null when
 * nothing fits, so the caller can try a fresh page or let the band overflow as before.
 * Part 2 can itself be split again, so a table may span any number of pages.
 */
export function splitBand(band: RenderedBand, room: number): [RenderedBand, RenderedBand] | null {
  const candidates = band.elements
    .filter((el) => isSplittable(el) && el.y + el.height > room)
    .sort((a, b) => a.y - b.y);
  const target = candidates[0];
  if (!target) return null;
  const cut = SPLITTERS[target.type]!(target, room - target.y, band.continuation?.elementId === target.id);
  if (!cut) return null;

  const oldBottom = target.y + target.height;
  const newBottom = cut.tail.height;
  const first: ReportElement[] = [];
  const second: ReportElement[] = [];
  for (const el of band.elements) {
    if (el === target) {
      first.push(cut.head);
      second.push({ ...cut.tail, y: 0 });
    } else if (el.y >= oldBottom - BELOW_TOLERANCE) {
      second.push({ ...el, y: el.y - oldBottom + newBottom });
    } else {
      first.push(el);
    }
  }
  // growToBottom cells were stretched to the whole band: a part is as tall as its other elements, then
  // its stretched cells are fitted to that height (a cell starting below it keeps its own height)
  const bottomOf = (els: ReportElement[]) => els.reduce((m, el) => (el.growToBottom === true ? m : Math.max(m, el.y + el.height)), 0);
  const fit = (els: ReportElement[], height: number) =>
    els.map((el) => (el.growToBottom === true && el.y < height ? { ...el, height: height - el.y } : el));
  const part = band.continuation?.elementId === target.id ? band.continuation.part + 1 : 1;
  const p1: RenderedBand = {
    ...band,
    elements: fit(first, Math.max(20, bottomOf(first))),
    height: Math.max(20, bottomOf(first)),
    pageBreakAfter: false,
    keepTogether: false,
  };
  const p2: RenderedBand = {
    ...band,
    elements: fit(second, Math.max(20, bottomOf(second))),
    height: Math.max(20, bottomOf(second)),
    pageBreakBefore: false,
    continuation: { elementId: target.id, part },
  };
  return [p1, p2];
}

// ─── Pagination ──────────────────────────────────────────────────

/** Band types that flow in columns; every other type is full width. */
const COLUMN_BAND_TYPES = new Set(["data", "detail", "groupHeader", "groupFooter"]);

/**
 * Group level and data section of each band id. Levels count within the band's own data section
 * (same rule as expandBands): a group band without an expression of its own is outermost. The
 * section index is -1 for bands outside every section (title, report header/footer, page furniture).
 */
function groupLevelOf(report: Report): { levelOf: (bandId: string) => number; sectionOf: (bandId: string) => number } {
  const level = new Map<string, number>();
  const section = new Map<string, number>();
  dataSectionsOf(report).forEach((s, si) => {
    section.set(s.dataBand.id, si);
    for (const b of s.detailBands) section.set(b.id, si);
    for (const b of s.groupHeaders.concat(s.groupFooters)) {
      section.set(b.id, si);
      level.set(b.id, levelIn(s, b));
    }
  });
  return {
    levelOf: (bandId) => level.get(bandId) ?? 0,
    sectionOf: (bandId) => section.get(bandId) ?? -1,
  };
}

function paginateBands(expanded: RenderedBand[], report: Report, numbering?: PageNumbering): RenderedPage[] {
  const { height, marginTop, marginBottom } = report.pageSettings;
  const contentHeight = height - marginTop - marginBottom;

  const oneRow = withSources(
    report,
    report.bands.find((b) => b.type === "data")?.dataSourceId || report.dataSources[0]?.id,
  );
  const headerTpl = report.bands.find((b) => b.type === "pageHeader");
  const footerTpl = report.bands.find((b) => b.type === "pageFooter");

  const headerActive = !!headerTpl?.visible && shouldPrintBand(headerTpl);
  const footerActive = !!footerTpl?.visible && shouldPrintBand(footerTpl);
  const pageHeaderHeight = headerActive ? headerTpl!.height : 0;
  const pageFooterHeight = footerActive ? footerTpl!.height : 0;

  /** Build the page header/footer band for page `pn` (null when not printed). */
  const makeFurniture = (
    tpl: Band | undefined,
    active: boolean,
    type: "pageHeader" | "pageFooter",
    pn: number,
    totalPages: number,
  ): RenderedBand | null => {
    if (!tpl || !active) return null;
    const ctx: RenderContext = { pageNumber: pn, totalPages, allData: [], reportName: report.name, ...withParams(), ...oneRow };
    const layout = layoutBandElements(elementsOf(report, tpl), undefined, ctx);
    const height = Math.max(tpl.height, layout.height);
    return {
      bandId: tpl.id,
      bandType: type,
      height,
      backgroundColor: tpl.backgroundColor,
      elements: stretchToBottom(layout.elements, height),
      renderContext: ctx,
    };
  };
  const makePageHeaderBand = (pn: number, total: number) =>
    makeFurniture(headerTpl, headerActive, "pageHeader", pn, total);
  const makePageFooterBand = (pn: number, total: number) =>
    makeFurniture(footerTpl, footerActive, "pageFooter", pn, total);

  const pages: RenderedPage[] = [];
  let bands: RenderedBand[] = [];
  let used = 0;
  let pageNum = 1;
  let openGroupHeaders: RenderedBand[] = [];
  /** Page-header / repeated-group-header copies startNewPage adds: furniture, not body content. */
  const leadCopies = new Set<RenderedBand>();
  /** True once a print-on-bottom band pinned the current page (its page footer is then pinned too). */
  let pinnedPage = false;

  // Multi-column state (only used when the page has more than one column; see layoutColumns).
  const columns = Math.floor(report.pageSettings.columns ?? 1);
  const columnsMode = columns > 1;
  const columnGap = Math.max(0, report.pageSettings.columnGap ?? 0);
  const contentWidth = report.pageSettings.width - report.pageSettings.marginLeft - report.pageSettings.marginRight;
  const columnWidth = (contentWidth - columnGap * (columns - 1)) / columns;
  let inColumns = false;
  let columnTop = 0; // page y where the column area starts
  let columnIdx = 0;
  let columnY = 0; // filled height of the current column
  let columnExtent = 0; // height of the tallest column so far

  /** Leave the column area: whatever follows is full width, below the tallest column. */
  const flushColumns = () => {
    if (!inColumns) return;
    used = columnTop + columnExtent;
    inColumns = false;
    columnIdx = 0;
    columnY = 0;
    columnExtent = 0;
  };

  const place = (b: RenderedBand) => {
    if (COLUMN_BAND_TYPES.has(b.bandType)) {
      if (!inColumns) {
        inColumns = true;
        columnTop = used;
        columnIdx = 0;
        columnY = 0;
        columnExtent = 0;
      }
      b.x = columnIdx * (columnWidth + columnGap);
      b.y = columnTop + columnY;
      b.columnIndex = columnIdx;
      columnY += b.height;
      columnExtent = Math.max(columnExtent, columnY);
    } else {
      flushColumns();
      b.x = 0;
      b.y = used;
      used += b.height;
    }
    bands.push(b);
  };

  const add = (b: RenderedBand | null) => {
    if (!b) return;
    if (columnsMode) {
      place(b);
      return;
    }
    bands.push(b);
    used += b.height;
  };

  /** Footer + page-wide data on the current page, then push it onto `pages`. */
  const closePage = () => {
    flushColumns();
    const footer = makePageFooterBand(pageNum, 0);
    // a pinned page is placed by x/y: its footer follows the pinned band
    if (footer && pinnedPage) {
      footer.x = 0;
      footer.y = used;
    }
    add(footer);
    // a split row's parts share one dataRow: count it once per page (a page holding only the
    // continuation still counts the row)
    const pageData = Array.from(new Set(bands.filter((b) => b.bandType === "data" && b.dataRow).map((b) => b.dataRow!)));
    for (const b of bands) (b.renderContext as any).pageData = pageData;
    pages.push({ bands, pageNumber: pageNum, totalContentHeight: used });
  };

  const startNewPage = (initiator?: RenderedBand) => {
    if (bands.length > 0) closePage();
    pageNum++;
    bands = [];
    used = 0;
    pinnedPage = false;

    const ph = makePageHeaderBand(pageNum, 0);
    if (ph) leadCopies.add(ph);
    add(ph);

    for (const gh of openGroupHeaders) {
      if (gh.repeatOnEveryPage && gh.bandId !== initiator?.bandId) {
        const copy = { ...gh, renderContext: { ...gh.renderContext, pageNumber: pageNum } };
        leadCopies.add(copy);
        add(copy);
      }
    }
  };

  /** True when the current page already holds body content (not just its header / repeated headers). */
  const pageHasBody = () => bands.some((b) => b.bandType !== "pageHeader" && !leadCopies.has(b));

  /**
   * Height of the group that starts at expanded[i] (a group header): its bands up to and including
   * its group footer(s), or up to the next header at the same or an outer level, or the end of the
   * body. Header bands that follow one another at the same level belong to the same group.
   */
  const { levelOf, sectionOf } = groupLevelOf(report);
  const groupExtent = (i: number): number => {
    const lvl = levelOf(expanded[i].bandId);
    const sec = sectionOf(expanded[i].bandId);
    let sum = expanded[i].height;
    let seenBody = false;
    let inFooters = false;
    for (let j = i + 1; j < expanded.length; j++) {
      const b = expanded[j];
      const t = b.bandType;
      if (sectionOf(b.bandId) !== sec) break; // the next data band's block
      if (t === "groupHeader") {
        const l = levelOf(b.bandId);
        if (inFooters || l < lvl || (l === lvl && seenBody)) break;
        if (l > lvl) seenBody = true;
      } else if (t === "groupFooter") {
        const l = levelOf(b.bandId);
        if (l < lvl || (inFooters && l !== lvl)) break;
        if (l === lvl) inFooters = true;
        else seenBody = true;
      } else if (t === "data" || t === "detail") {
        if (inFooters) break;
        seenBody = true;
      } else {
        break; // report footer, page furniture ...: end of the body
      }
      sum += b.height;
    }
    return sum;
  };

  /**
   * keepGroupTogether: true when the group starting at expanded[i] would split here but fits an
   * empty page, so the page should break before its header.
   */
  const groupWantsNewPage = (i: number, room: number): boolean => {
    const band = expanded[i];
    if (band.bandType !== "groupHeader" || !band.keepGroupTogether || !pageHasBody()) return false;
    const sum = groupExtent(i);
    if (sum <= room) return false;
    let repeated = 0;
    for (const gh of openGroupHeaders) {
      if (gh.repeatOnEveryPage && gh.bandId !== band.bandId) repeated += gh.height;
    }
    return sum <= usableHeight - repeated;
  };

  /**
   * printOnBottom: `b` was just added (flow position `used - b.height`). Pin it so its bottom
   * touches the top of the page footer. Every band of the page gets explicit x/y: the preview and
   * the PDF both place a band by x/y when it has them, and stack the others, so a page mixing the
   * two would disagree.
   */
  const pinToFoot = (b: RenderedBand) => {
    if (!(b.height > 0)) return;
    const flowY = typeof b.y === "number" ? b.y : used - b.height;
    let y = 0;
    for (const x of bands) {
      if (x === b) continue;
      if (x.x === undefined || x.y === undefined) {
        x.x = 0;
        x.y = y;
      }
      y = Math.max(y, (x.y as number) + x.height);
    }
    b.x = 0;
    b.y = Math.max(flowY, contentHeight - pageFooterHeight - b.height);
    used = b.y + b.height;
    pinnedPage = true;
  };

  let headerPlaced = false;
  const usableHeight = contentHeight - pageHeaderHeight - pageFooterHeight;

  /**
   * Column layout (spec rule 3). Data-row bands flow down the current column, then into the next
   * one, then onto a new page; every other band is full width, below the tallest column. A band
   * that cannot fit even an empty column is cut like on a plain page (splitBand), the rest going
   * to the next column first.
   */
  const layoutColumns = () => {
    for (let i = 0; i < expanded.length; i++) {
      let band = expanded[i];
      const hasNext = i + 1 < expanded.length;
      const isRow = COLUMN_BAND_TYPES.has(band.bandType);

      if (band.bandType === "groupHeader") {
        openGroupHeaders = openGroupHeaders.filter((gh) => gh.bandId !== band.bandId);
        openGroupHeaders.push(band);
      } else if (band.bandType === "groupFooter") {
        openGroupHeaders = openGroupHeaders.filter((gh) => gh.groupKey !== band.groupKey);
      }

      if (band.pageBreakBefore && bands.length > 0) startNewPage(band);
      if (!isRow) flushColumns();

      /** Room below the cursor: in the current column, or below the full-width content. */
      const roomNow = () =>
        contentHeight - (inColumns ? columnTop + columnY : used) - (headerPlaced ? 0 : pageHeaderHeight) - pageFooterHeight;
      /** Next column, or the next page after the last column / for full-width bands. */
      const advance = (initiator: RenderedBand) => {
        if (isRow && inColumns && columnY > 0 && columnIdx + 1 < columns) {
          columnIdx++;
          columnY = 0;
        } else {
          startNewPage(initiator);
        }
      };
      const ensureHeader = () => {
        if (!headerPlaced) {
          add(makePageHeaderBand(pageNum, 0));
          headerPlaced = true;
        }
      };

      if (isRow && groupWantsNewPage(i, roomNow())) advance(band);

      let forcePlace = false;
      if (band.bandType !== "title" && band.height > usableHeight && hasSplittable(band)) {
        // fresh: the cursor sits at the top of an empty column / page for this band. Repeated group
        // headers make a new page's room smaller than usableHeight, so room alone cannot tell.
        let fresh = false;
        const atColumnTop = () => !inColumns || columnY === 0;
        for (;;) {
          const room = roomNow();
          if (band.height <= room) break;
          const parts = splitBand(band, room);
          if (parts) {
            ensureHeader();
            parts[0].renderContext = { ...parts[0].renderContext, pageNumber: pageNum };
            add(parts[0]);
            advance(band);
            fresh = atColumnTop();
            band = parts[1];
            continue;
          }
          if (!fresh && room < usableHeight) {
            advance(band);
            fresh = atColumnTop();
            continue;
          }
          // not even the first row (plus header) fits an empty column: place it and let it clip
          forcePlace = true;
          break;
        }
      }
      const h = band.height;

      if (!forcePlace && h > roomNow() && roomNow() < usableHeight && bands.length > 0) advance(band);

      if (!headerPlaced && band.bandType === "title") {
        band.renderContext = { ...band.renderContext, pageNumber: pageNum };
        add(band);
        add(makePageHeaderBand(pageNum, 0));
        headerPlaced = true;
        if (band.pageBreakAfter && hasNext) startNewPage(band);
        continue;
      }
      ensureHeader();

      // keepTogether: the next data-row band must fit in this column too, else move this one
      if (
        band.keepTogether &&
        hasNext &&
        isRow &&
        COLUMN_BAND_TYPES.has(expanded[i + 1].bandType) &&
        h + expanded[i + 1].height > roomNow() &&
        roomNow() < usableHeight
      ) {
        advance(band);
      }

      band.renderContext = { ...band.renderContext, pageNumber: pageNum };
      add(band);
      if (band.bandType === "reportFooter" && band.printOnBottom) pinToFoot(band);

      if (band.pageBreakAfter && hasNext) startNewPage(band);
    }
  };
  if (columnsMode) layoutColumns();

  for (let i = 0; i < (columnsMode ? 0 : expanded.length); i++) {
    let band = expanded[i];
    const hasNext = i + 1 < expanded.length;

    // track which group headers are currently open
    if (band.bandType === "groupHeader") {
      openGroupHeaders = openGroupHeaders.filter((gh) => gh.bandId !== band.bandId);
      openGroupHeaders.push(band);
    } else if (band.bandType === "groupFooter") {
      openGroupHeaders = openGroupHeaders.filter((gh) => gh.groupKey !== band.groupKey);
    }

    if (band.pageBreakBefore && bands.length > 0) startNewPage(band);

    // keepGroupTogether: a group that would split here but fits a page starts on a new page
    if (groupWantsNewPage(i, contentHeight - used - (headerPlaced ? 0 : pageHeaderHeight) - pageFooterHeight)) {
      startNewPage(band);
    }

    // A band holding a table is cut at a row boundary only when it cannot fit even on an empty
    // page: part 1 fills this page, the rest goes on the next page(s). A band that fits an empty
    // page moves whole as before, so this block is skipped for it and for every non-table band.
    let forcePlace = false;
    if (band.bandType !== "title" && band.height > usableHeight && hasSplittable(band)) {
      let fresh = false;
      for (;;) {
        const room = contentHeight - used - (headerPlaced ? 0 : pageHeaderHeight) - pageFooterHeight;
        if (band.height <= room) break;
        const parts = splitBand(band, room);
        if (parts) {
          if (!headerPlaced) {
            add(makePageHeaderBand(pageNum, 0));
            headerPlaced = true;
          }
          parts[0].renderContext = { ...parts[0].renderContext, pageNumber: pageNum };
          add(parts[0]);
          startNewPage(band);
          fresh = true;
          band = parts[1];
          continue;
        }
        if (!fresh && bands.length > 0) {
          startNewPage(band);
          fresh = true;
          continue;
        }
        // not even the first row (plus header) fits an empty page: place it and let it clip
        forcePlace = true;
        break;
      }
    }
    const h = band.height;

    // room left once the first page's (not yet placed) header is accounted for
    const pendingHeader = headerPlaced ? 0 : pageHeaderHeight;
    if (!forcePlace && h > contentHeight - used - pendingHeader - pageFooterHeight && bands.length > 0) {
      startNewPage(band);
    }

    // the page header goes right after a title band on the first page
    if (!headerPlaced && band.bandType === "title") {
      band.renderContext = { ...band.renderContext, pageNumber: pageNum };
      add(band);
      add(makePageHeaderBand(pageNum, 0));
      headerPlaced = true;
      if (band.pageBreakAfter && hasNext) startNewPage(band);
      continue;
    }

    if (!headerPlaced) {
      add(makePageHeaderBand(pageNum, 0));
      headerPlaced = true;
    }

    band.renderContext = { ...band.renderContext, pageNumber: pageNum };
    add(band);
    if (band.bandType === "reportFooter" && band.printOnBottom) pinToFoot(band);

    // keepTogether: the following band must fit on this page too, else move this one
    if (band.keepTogether && hasNext) {
      const next = expanded[i + 1];
      if (!(used - pageHeaderHeight + next.height <= usableHeight)) {
        bands.pop();
        used -= h;
        startNewPage(band);
        band.renderContext.pageNumber = pageNum;
        add(band);
      }
    }

    if (band.pageBreakAfter && hasNext) startNewPage(band);
  }

  if (bands.length > 0) closePage();

  // Final numbering (continuous across design pages) and TotalPages.
  const offset = numbering?.offset ?? 0;
  const totalPages = numbering?.total ?? pages.length;
  for (const page of pages) {
    page.pageNumber += offset;
    page.pageSettings = report.pageSettings;
    for (const b of page.bands) {
      // fresh object: contexts can be shared between bands
      b.renderContext = { ...b.renderContext, pageNumber: page.pageNumber, totalPages };
    }
  }

  // Page header/footer were laid out before the page count was known:
  // lay them out again so TotalPages resolves (heights stay the same).
  for (const page of pages) {
    page.bands = page.bands.map((b) => {
      const rebuild =
        b.bandType === "pageHeader" ? makePageHeaderBand : b.bandType === "pageFooter" ? makePageFooterBand : null;
      const fresh = rebuild?.(b.renderContext.pageNumber ?? page.pageNumber, totalPages);
      return fresh ? { ...b, elements: fresh.elements, renderContext: fresh.renderContext } : b;
    });
  }

  return pages;
}

// ─── Variables ───────────────────────────────────────────────────

/** Evaluate "="-prefixed report variables into every banded data row. */
function computeVariables(report: Report, pages: RenderedPage[]): void {
  const entries = Object.entries(report.variables || {}).filter(
    ([, expr]) => typeof expr === "string" && expr.startsWith("="),
  );
  if (entries.length === 0) return;

  for (const page of pages) {
    // the parts of a split row share one dataRow: evaluate it once per page
    const seen = new Set<Row>();
    for (const band of page.bands) {
      if (!band.dataRow || seen.has(band.dataRow)) continue;
      seen.add(band.dataRow);
      for (const [key, expr] of entries) {
        try {
          band.dataRow[key] = evaluateExpression(expr as string, band.dataRow, band.renderContext);
        } catch {
          /* keep the previous value */
        }
      }
    }
  }
}

// ─── Conditional formatting ──────────────────────────────────────

/**
 * Copy of `element` with every matching conditional format written onto its own
 * fields (backgroundColor, font.color/bold/italic/underline, borders per edge: an edge the format
 * leaves unset keeps the element's own). Later formats win.
 * A condition that throws is skipped. Height is never re-measured.
 */
export function applyConditionalFormatting(
  element: ReportElement,
  dataRow: Row | undefined,
  ctx: RenderContext = { pageNumber: 1, totalPages: 1, allData: [] },
): ReportElement {
  const formats = element.conditionalFormats;
  if (!formats || formats.length === 0) return element;
  // Render-only fields (a subreport's parts each carry the whole child row set) are kept out of
  // the deep clone and re-attached by reference, so formatting cost doesn't scale with child rows.
  const { subParts, boundRow, boundContext, ...light } = element as ReportElement & {
    subParts?: unknown;
    boundRow?: unknown;
    boundContext?: unknown;
  };
  const out = JSON.parse(JSON.stringify(light)) as ReportElement;
  if (subParts !== undefined) (out as any).subParts = subParts;
  if (boundRow !== undefined) (out as any).boundRow = boundRow;
  if (boundContext !== undefined) (out as any).boundContext = boundContext;

  for (const cf of formats) {
    if (!cf.condition) continue;
    try {
      const held = evaluateExpression(cf.condition, dataRow, ctx);
      // evaluateFormula swallows parse errors and returns this (truthy) marker string.
      if (!held || held === "[Expression Error]") continue;
    } catch {
      continue; // broken condition
    }
    if (cf.backgroundColor) (out as { backgroundColor?: string }).backgroundColor = cf.backgroundColor;
    if (cf.font?.color || cf.font?.bold || cf.font?.italic || cf.font?.underline) {
      const font = ((out as any).font ??= {});
      if (cf.font.color) font.color = cf.font.color;
      if (cf.font.bold) font.bold = true;
      if (cf.font.italic) font.italic = true;
      if (cf.font.underline) font.underline = true;
    }
    if (cf.borders) {
      const edges = (["top", "right", "bottom", "left"] as const).filter((side) => cf.borders?.[side]);
      if (edges.length > 0) {
        const borders = { ...((out as { borders?: Borders }).borders ?? {}) };
        for (const side of edges) borders[side] = { ...(cf.borders[side] as BorderConfig) };
        (out as { borders?: Borders }).borders = borders;
      }
    }
  }
  return out;
}

// ─── Cross tab ───────────────────────────────────────────────────

/** Pivot rows by rowField x columnField, aggregating valueField per cell. */
export function computeCrossTab(
  data: Row[],
  rowField: string,
  columnField: string,
  valueField: string,
  valueFunction: "sum" | "count" | "avg" | "min" | "max",
): CrossTabResult {
  const key = (row: Row, field: string) => String(row[field] ?? "");

  const rowHeaders = Array.from(new Set(data.map((r) => key(r, rowField)))).sort();
  const columnHeaders = Array.from(new Set(data.map((r) => key(r, columnField)))).sort();

  const cells = new Map<string, number[]>();
  for (const row of data) {
    const k = `${key(row, rowField)}|${key(row, columnField)}`;
    const list = cells.get(k) ?? [];
    list.push(Number(row[valueField]) || 0);
    cells.set(k, list);
  }

  const values: (number | string)[][] = [];
  const rowTotals: (number | string)[] = [];
  let grandTotal = 0;

  for (const rh of rowHeaders) {
    let rowTotal = 0;
    const line = columnHeaders.map((ch) => {
      const nums = cells.get(`${rh}|${ch}`) || [];
      const v = computeAggregate(valueFunction, nums.map((n) => ({ [valueField]: n })), valueField);
      rowTotal += typeof v === "number" ? v : 0;
      return v;
    });
    values.push(line);
    rowTotals.push(rowTotal);
    grandTotal += rowTotal;
  }

  const columnTotals: (number | string)[] = columnHeaders.map((_, ci) =>
    values.reduce((sum, line) => sum + (typeof line[ci] === "number" ? (line[ci] as number) : 0), 0),
  );

  return { rowHeaders, columnHeaders, values, rowTotals, columnTotals, grandTotal };
}

// ─── Entry points ────────────────────────────────────────────────

/** Rows the report's data band shows (after filter/sort), or the first source's rows. */
function globalDataOf(report: Report): Row[] {
  const dataBand = report.bands.find((b) => b.type === "data");
  return dataBand
    ? sortAndFilterData(resolveBandData(dataBand, report), dataBand.sortExpressions, dataBand.filterExpression)
    : report.dataSources[0]?.data || [];
}

/** Expanded bands without pagination (inline preview). JSON sources only. */
export function renderReport(report: Report): RenderedBand[] {
  return expandBands(report, globalDataOf(report), 1).map((b) => ({ ...b, elements: flattenSubreports(b.elements) }));
}

/** Full pipeline with pagination. Design pages render one after another. */
export function renderReportPaginated(report: Report): RenderedReport {
  const designPages = listPages(report);
  if (designPages.length === 1) return renderDesignPage(report);

  // pass 1 counts the output pages of each design page, pass 2 numbers them
  const sections = designPages.map((p) => reportForPage(report, p));
  const counts = sections.map((r) => renderDesignPage(r).pages.length);
  const total = counts.reduce((a, b) => a + b, 0);
  let offset = 0;
  const pages: RenderedPage[] = [];
  sections.forEach((r, i) => {
    pages.push(...renderDesignPage(r, { offset, total }).pages);
    offset += counts[i];
  });
  return { pages, totalPages: pages.length };
}

function renderDesignPage(report: Report, numbering?: PageNumbering): RenderedReport {
  const expanded = expandBands(report, globalDataOf(report), 1);
  const pages = paginateBands(expanded, report, numbering);
  for (const page of pages) for (const band of page.bands) band.elements = flattenSubreports(band.elements);
  computeVariables(report, pages);
  return { pages, totalPages: pages.length };
}

/** Resolves API / database sources through the registry, then renders. */
export async function renderReportAsync(
  report: Report,
  onProgress?: RenderProgressCallback,
): Promise<RenderedReport> {
  const notify = (stage: string, current: number, total: number) => onProgress?.(stage, current, total);
  const sources = report.dataSources;

  notify("resolving", 0, sources.length);
  for (let i = 0; i < sources.length; i++) {
    // patch the resolved rows in so the sync pipeline can read them
    sources[i].data = await getDataSourceData(sources[i].id);
    notify("resolving", i + 1, sources.length);
  }

  notify("rendering", 0, 1);
  const result = renderReportPaginated(report);
  notify("rendering", 1, 1);
  return result;
}

/** Renders large data sets chunk by chunk, yielding pages as they are produced. */
// Detail bands are not rendered progressively.
export async function* renderReportProgressive(
  report: Report,
  chunkSize: number = 100,
): AsyncGenerator<RenderedPage, void, unknown> {
  const dataBands = report.bands.filter((b) => b.type === "data");
  if (dataBands.length === 0) return;
  const dataBand = dataBands[0];
  if (dataBands.length > 1) {
    // chunking the first band's rows would repeat every other data band in each chunk: render once
    for (const page of (await renderReportAsync(report)).pages) yield page;
    return;
  }

  const allData = sortAndFilterData(
    await resolveBandDataAsync(dataBand, report),
    dataBand.sortExpressions,
    dataBand.filterExpression,
  );
  if (allData.length === 0) return;

  const sourceId = dataBand.dataSourceId || report.dataSources[0]?.id;
  const chunks = Math.ceil(allData.length / chunkSize);

  for (let c = 0; c < chunks; c++) {
    const chunk = allData.slice(c * chunkSize, Math.min((c + 1) * chunkSize, allData.length));
    const partial: Report = {
      ...report,
      dataSources: report.dataSources.map((ds) => (ds.id === sourceId ? { ...ds, data: chunk } : ds)),
    };

    const offset = c * 1000; // coarse, keeps numbers unique across chunks
    for (const page of renderReportPaginated(partial).pages) {
      page.pageNumber += offset;
      for (const band of page.bands) band.renderContext.pageNumber += offset;
      yield page;
    }
  }
}

// ─── Text measurement & layout ───────────────────────────────────

/**
 * Estimate the height of wrapped text: characters above code 255 count as a
 * full em, others as 0.55 em; lines break when the width (minus 6px padding)
 * is exceeded or at "\n".
 */
export function measureTextHeight(
  text: string,
  width: number,
  fontSize: number,
  _fontFamily: string = "helvetica",
  _bold: boolean = false,
  wordWrap: boolean = true,
): number {
  if (!text || !wordWrap) return fontSize * 1.3;

  const maxW = Math.max(10, width - 6);
  let lines = 1;
  let lineW = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") {
      lines++;
      lineW = 0;
      continue;
    }
    const w = ch.charCodeAt(0) > 255 ? fontSize : fontSize * 0.55;
    if (lineW + w > maxW) {
      lines++;
      lineW = w;
    } else {
      lineW += w;
    }
  }
  return Math.ceil(lines * fontSize * 1.35) + 4;
}

/**
 * Coerce an expression result to the type of the property it replaces:
 * booleans ("false"/"0"/""/"no" are false), numbers (NaN rejected), else string.
 * undefined means "ignore the result".
 */
function coerceLike(current: unknown, value: unknown): unknown {
  if (value === undefined || value === null) return undefined;
  if (typeof current === "boolean") {
    if (typeof value === "string") {
      const v = value.trim().toLowerCase();
      return !(v === "" || v === "false" || v === "0" || v === "no");
    }
    return Boolean(value);
  }
  if (typeof current === "number") {
    const n = Number(value);
    return Number.isFinite(n) ? n : undefined;
  }
  return String(value);
}

const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);

/**
 * Evaluate `el.expressions` (dotted property path -> expression) for one row and
 * write the coerced results onto `el` (a clone). Missing intermediate objects
 * are created; prototype-reaching paths are refused; failures keep the old value.
 */
export function applyPropertyExpressions(
  el: { expressions?: Record<string, string> },
  dataRow: Record<string, unknown> | undefined,
  renderContext: RenderContext,
): void {
  const exprs = el.expressions;
  if (!exprs) return;

  for (const [path, expr] of Object.entries(exprs)) {
    if (!expr || !expr.trim()) continue;
    const keys = path.split(".");
    if (keys.some((k) => !k || UNSAFE_KEYS.has(k))) continue;

    let target = el as unknown as Record<string, unknown>;
    for (let i = 0; i < keys.length - 1; i++) {
      const existing = Object.prototype.hasOwnProperty.call(target, keys[i]) ? target[keys[i]] : undefined;
      if (existing == null || typeof existing !== "object") target[keys[i]] = {};
      target = target[keys[i]] as Record<string, unknown>;
    }
    const last = keys[keys.length - 1];
    try {
      const value = coerceLike(target[last], evaluateExpression(expr, dataRow, renderContext));
      if (value !== undefined) target[last] = value;
    } catch {
      /* keep the static value */
    }
  }
}

/** Display text for a text element / table cell source. */
function displayText(source: string, dataRow: Row | undefined, ctx: RenderContext, hideZeros?: boolean): string {
  const v = evaluateExpression(source, dataRow, ctx, hideZeros ? { hideZeros: true } : undefined);
  return v !== undefined && v !== null ? String(v) : "";
}

/**
 * Lay out a band's elements for one row: clone, apply property expressions,
 * resolve text, grow auto-size text / auto-grow table rows / subreports, and push
 * everything below a grown element down. Hidden elements are dropped.
 */
export function layoutBandElements(
  elements: ReportElement[],
  dataRow: Row | undefined,
  renderContext: RenderContext,
): { elements: ReportElement[]; height: number } {
  const cloned = elements.map((el) => JSON.parse(JSON.stringify(el)) as ReportElement);
  cloned.forEach((el) => applyPropertyExpressions(el, dataRow, renderContext));

  /** Texts shrunk to nothing: dropped from the output like hidden ones, so no border/background paints. */
  const shrunk = new Set<ReportElement>();
  type Item = { el: ReportElement; originalY: number; originalHeight: number; embedded?: ReportElement[] };
  const items: Item[] = cloned.map((el) => ({ el, originalY: el.y, originalHeight: el.height }));
  items.sort((a, b) => a.originalY - b.originalY);

  items.forEach((item, i) => {
    const el = item.el;

    if (el.type === "text") {
      const t = el as TextElement;
      const text = displayText(t.expression || t.content || t.dataField || "", dataRow, renderContext, t.hideZeros === true);
      t.content = text;
      if (t.autoSize) {
        const h = measureTextHeight(text, t.width, t.font?.size || 11, t.font?.family, t.font?.bold, t.wordWrap);
        if (h > item.originalHeight) el.height = h;
      }
      if (t.canShrink && text.trim() === "") {
        el.height = 0;
        shrunk.add(el);
      }
    } else if (el.type === "chart") {
      const chart = el as ChartElement;
      if (isChartBound(chart.chartData)) {
        chart.chartData = bindChartData(chart.chartData, (renderContext.groupData ?? renderContext.allData ?? []) as Row[]);
      }
    } else if (el.type === "table") {
      const { tableData } = el as TableElement;
      let growth = 0;
      tableData.rows.forEach((row, ri) => {
        let rowH = row.height;
        tableData.columns.forEach((col, ci) => {
          const cell = tableData.cells[ri]?.[ci];
          if (!cell || !cell.autoGrow) return;
          const text = displayText(cell.expression || cell.content || cell.dataField || "", dataRow, renderContext);
          const h = measureTextHeight(
            text,
            col?.width || 120,
            cell.font?.size || 11,
            cell.font?.family,
            cell.font?.bold,
            cell.wordWrap !== false,
          );
          if (h > rowH) rowH = h;
        });
        if (rowH > row.height) {
          growth += rowH - row.height;
          row.height = rowH;
        }
      });
      if (growth > 0) el.height = item.originalHeight + growth;
    } else if (el.type === "subreport" && subreportDepth() >= 1) {
      // depth 1: a subreport inside a child prints empty (dropped when the child's parts are built)
    } else if (el.type === "subreport" && isPerRowSubreport(el as SubreportElement)) {
      layoutSubreportRows(el as SubreportElement, dataRow, renderContext);
    } else if (el.type === "subreport") {
      const sub = el as any;
      const template = getSubreportTemplate();

      const params: Record<string, any> = {};
      if (sub.parameters) {
        for (const [key, expr] of Object.entries(sub.parameters)) {
          try {
            params[key] = evaluateExpression(expr as string, dataRow, renderContext);
          } catch {
            params[key] = expr;
          }
        }
      }

      const subData = template.dataSources[0]?.data || [];
      let offsetY = 0;
      const embedded: ReportElement[] = [];

      for (const band of expandBands(template, subData, 1)) {
        band.renderContext.parameters = { ...currentRenderParams(), ...params };
        const layout = layoutBandElements(band.elements, band.dataRow, band.renderContext);
        const height = bandHeight(band, layout);
        for (const child of stretchToBottom(layout.elements, height)) {
          const copy = JSON.parse(JSON.stringify(child)) as ReportElement;
          copy.x = el.x + copy.x;
          copy.y = el.y + offsetY + copy.y;
          copy.id = `${el.id}_sub_${copy.id}`;
          embedded.push(copy);
        }
        offsetY += height;
      }

      if (offsetY > 0) el.height = offsetY;
      item.embedded = embedded;
    }

    // growth pushes everything that started below this element's old bottom, unless its shiftMode
    // says it stays (`never`) or it is beside the grown element (`whenOverlapped`)
    const delta = el.height - item.originalHeight;
    if (delta > 0) {
      const oldBottom = item.originalY + item.originalHeight;
      items.forEach((other, j) => {
        if (j !== i && other.originalY >= oldBottom - 2 && shiftsWith(other.el, el)) {
          other.el.y += delta;
          other.originalY += delta;
        }
      });
    }
  });

  let maxBottom = 0;
  for (const item of items) maxBottom = Math.max(maxBottom, item.el.y + item.el.height);

  const result: ReportElement[] = [];
  for (const item of items) {
    if (item.el.visible === false || shrunk.has(item.el)) continue;
    result.push(applyConditionalFormatting(item.el, dataRow, renderContext));
    if (item.embedded) result.push(...item.embedded);
  }
  return { elements: result, height: Math.max(20, maxBottom) };
}

/** Whether `other`, below a grown element `grown`, moves down with the growth (see `ShiftMode`). */
function shiftsWith(other: ReportElement, grown: ReportElement): boolean {
  if (other.shiftMode === "never") return false;
  if (other.shiftMode === "whenOverlapped") return other.x < grown.x + grown.width && grown.x < other.x + other.width;
  return true;
}

// ─── Per-row subreport ───────────────────────────────────────────

/** Most child rows printed per subreport element instance. */
const MAX_SUBREPORT_ROWS = 5000;

/**
 * A subreport takes the per-row path when the host supplied its child or the template maps fields.
 * Older templates carry a `reportId` with neither (the `subreport` golden): they keep the built-in placeholder.
 */
function isPerRowSubreport(el: SubreportElement): boolean {
  return !!el.reportId && (el.reportId in currentSubreports() || !!el.masterField || !!el.childField);
}

/** Fills `el.subParts` with the child report's bands for this parent row (empty when nothing prints). */
function layoutSubreportRows(el: SubreportElement, dataRow: Row | undefined, renderContext: RenderContext): void {
  el.subParts = [];
  const reportId = el.reportId as string;
  const source = currentSubreports()[reportId];
  if (!source || subreportDepth() >= 1 || !el.masterField || !el.childField) return;
  const parentKey = dataRow?.[el.masterField];
  if (parentKey === null || parentKey === undefined) return;

  const child = source.report;
  const dataBand = child.bands.find((b) => b.type === "data");
  const mainSource =
    child.dataSources.find((d) => d.role === "main") ??
    (dataBand?.dataSourceId ? child.dataSources.find((d) => d.id === dataBand.dataSourceId) : undefined) ??
    child.dataSources[0];
  if (!mainSource) return;

  const childField = el.childField;
  const index = childRowIndex(reportId, childField, () => (source.data?.[mainSource.id] ?? mainSource.data ?? []) as Row[]);
  const matched = index.get(String(parentKey));
  if (!matched || matched.length === 0) return;

  const rows = sortAndFilterData(matched, dataBand?.sortExpressions, dataBand?.filterExpression);
  if (rows.length === 0) return;
  const shown = rows.slice(0, MAX_SUBREPORT_ROWS);
  const hidden = rows.length - shown.length;

  const params: Record<string, any> = {};
  for (const [key, expr] of Object.entries(el.parameters ?? {})) {
    try {
      params[key] = evaluateExpression(expr as string, dataRow, renderContext);
    } catch {
      params[key] = expr;
    }
  }

  // a private copy: element layout mutates what it is given, and the child is reused for every parent row
  // (cloned without source data: the cost per parent row must not grow with the child's total rows)
  const dataOf = new Map(child.dataSources.map((d) => [d.id, d.data]));
  const copy: Report = JSON.parse(
    JSON.stringify({
      ...child,
      bands: child.bands.filter((b) => b.type !== "pageHeader" && b.type !== "pageFooter"),
      dataSources: child.dataSources.map(({ data: _data, ...d }) => d),
    }),
  );
  copy.dataSources = copy.dataSources.map((d) =>
    d.id === mainSource.id ? { ...d, data: shown } : dataOf.get(d.id) ? { ...d, data: dataOf.get(d.id) } : d,
  );

  const parts: SubPart[] = [];
  inChildReport(() => {
    for (const band of expandBands(copy, shown, 1)) {
      band.renderContext.parameters = { ...currentRenderParams(), ...params };
      const layout = layoutBandElements(band.elements, band.dataRow, band.renderContext);
      const height = bandHeight(band, layout);
      parts.push({
        height,
        elements: stretchToBottom(layout.elements, height)
          .filter((e) => e.type !== "subreport")
          .map((e) => JSON.parse(JSON.stringify(e)) as ReportElement),
        dataRow: band.dataRow,
        renderContext: band.renderContext,
      });
    }
  });

  if (hidden > 0) {
    parts.push({
      height: 18,
      elements: [
        {
          id: "more",
          type: "text",
          x: 0,
          y: 0,
          width: Math.max(el.width, 120),
          height: 18,
          name: "more",
          content: getT().canvas.subreportMoreRows(hidden),
          font: { family: "helvetica", size: 9, italic: true, underline: false },
          backgroundColor: "transparent",
          borders: {},
        } as unknown as ReportElement,
      ],
    });
  }

  el.subParts = parts;
  const total = parts.reduce((sum, p) => sum + p.height, 0);
  if (total > 0) el.height = total;
}

/** Replaces each per-row subreport element by its printed parts, offset into the parent band. */
export function flattenSubreports(elements: ReportElement[]): ReportElement[] {
  const out: ReportElement[] = [];
  for (const el of elements) {
    const parts = el.type === "subreport" ? (el as SubreportElement).subParts : undefined;
    if (!parts) {
      out.push(el);
      continue;
    }
    let offset = 0;
    parts.forEach((part, pi) => {
      for (const child of part.elements) {
        out.push({
          ...child,
          x: el.x + child.x,
          y: el.y + offset + child.y,
          id: `${el.id}_sub_${pi}_${child.id}`,
          boundRow: part.dataRow,
          boundContext: part.renderContext,
        });
      }
      offset += part.height;
    });
  }
  return out;
}

// ─── Subreport template ──────────────────────────────────────────

const subText = (id: string, name: string, x: number, content: string, font: Record<string, any>) =>
  ({
    id,
    type: "text",
    x,
    y: 0,
    width: 200,
    height: 18,
    name,
    content,
    font: { family: "helvetica", size: 9, underline: false, ...font },
    backgroundColor: "transparent",
    borders: {},
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    horizontalAlign: "left",
    verticalAlign: "middle",
  }) as any;

/**
 * First row of every source that is neither the main (data band) source nor a dataset,
 * keyed by source name, so header/footer bands can print e.g. `{DocHeader.DocNo}`.
 */
export function oneRowSources(report: Report, mainSourceId: string | undefined): Record<string, Record<string, any>> {
  const out: Record<string, Record<string, any>> = {};
  for (const ds of report.dataSources || []) {
    if (ds.type === "dataset" || ds.id === mainSourceId) continue;
    out[ds.name] = (ds.data && ds.data[0]) || {};
  }
  return out;
}

/** `{ sources }` when any one-row source exists, else `{}` so contexts stay unchanged without them. */
function withSources(report: Report, mainSourceId: string | undefined): { sources?: Record<string, Record<string, any>> } {
  const sources = oneRowSources(report, mainSourceId);
  return Object.keys(sources).length > 0 ? { sources } : {};
}

/** `{ parameters }` when render params are set, else `{}` so contexts stay unchanged without them. */
function withParams(): { parameters?: Record<string, string> } {
  const p = currentRenderParams();
  return Object.keys(p).length > 0 ? { parameters: { ...p } } : {};
}

/** Built-in placeholder subreport: a title line plus one "Param: [SubParam]" row. */
export function getSubreportTemplate(): Report {
  return {
    id: "sub_test",
    name: "Subreport",
    version: "1.0.0",
    pageSettings: {
      width: 500,
      height: 300,
      orientation: "portrait",
      marginTop: 20,
      marginBottom: 20,
      marginLeft: 20,
      marginRight: 20,
      columns: 1,
      columnGap: 0,
    },
    bands: [
      {
        id: "sub_header",
        type: "reportHeader",
        height: 25,
        backgroundColor: "transparent",
        visible: true,
        elements: ["sub_txt_title"],
      },
      {
        id: "sub_data",
        type: "data",
        height: 20,
        backgroundColor: "transparent",
        visible: true,
        elements: ["sub_txt_val"],
      },
    ],
    elements: {
      sub_txt_title: subText("sub_txt_title", "SubTitle", 0, "--- Subreport Header ---", {
        bold: true,
        italic: true,
        color: "#1e3a8a",
      }),
      sub_txt_val: subText("sub_txt_val", "SubValue", 10, "Param: [SubParam]", {
        bold: false,
        italic: false,
        color: "#334155",
      }),
    },
    dataSources: [{ id: "sub_ds", name: "sub_ds", type: "json", data: [{}], fields: [] }],
    parameters: [{ id: "p1", name: "SubParam", type: "string" }],
    styles: [],
    variables: {},
  };
}
