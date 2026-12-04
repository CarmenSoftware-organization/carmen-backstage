/**
 * Core type definitions for the band-based Carmen Report Designer.
 */

// ---- Element & band kinds ----------------------------------------------------

/** Kinds of element that can sit on a band. */
export type ElementType =
  | "text"
  | "rectangle"
  | "line"
  | "image"
  | "barcode"
  | "qrcode"
  | "chart"
  | "table"
  | "subreport"
  | "crosstab";

/** Kinds of band, in classic print order: report header, page header, group header/data/group footer, page footer, report footer. */
export type BandType =
  | "reportHeader"
  | "reportFooter"
  | "pageHeader"
  | "pageFooter"
  | "groupHeader"
  | "groupFooter"
  | "data"
  | "detail"
  | "title";

// ---- Style primitives ---------------------------------------------------------

export type HorizontalAlign = "left" | "center" | "right";
export type VerticalAlign = "top" | "middle" | "bottom";
export type BorderStyle = "solid" | "dashed" | "dotted" | "none";
export type ChartType = "bar" | "line" | "pie" | "area";
export type BarcodeFormat = "CODE128" | "EAN13" | "CODE39" | "QR";

/** One border edge. */
export interface BorderConfig {
  style: BorderStyle;
  width: number; // px
  color: string;
}

/** Per-edge borders; a missing edge has no border. */
export interface Borders {
  top?: BorderConfig;
  right?: BorderConfig;
  bottom?: BorderConfig;
  left?: BorderConfig;
}

export interface FontConfig {
  family: string;
  size: number; // pt
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

// ---- Conditional formatting ---------------------------------------------------

/** Style overrides applied when `condition` evaluates truthy at render time. */
export interface ConditionalFormat {
  id: string;
  condition: string;
  font?: Partial<FontConfig>;
  backgroundColor?: string;
  borders?: Borders;
}

// ---- Tables -------------------------------------------------------------------

export interface TableCell {
  id: string;
  rowSpan: number;
  colSpan: number;
  content: string;
  /** @deprecated Folded into `content` on load (normalizeTextFields); optional so old JSON and the engine fallback still type-check. */
  dataField?: string;
  /** @deprecated Folded into `content` on load (normalizeTextFields); optional so old JSON and the engine fallback still type-check. */
  expression?: string;
  font?: FontConfig;
  backgroundColor?: string;
  borders?: Borders;
  padding?: Padding;
  horizontalAlign?: HorizontalAlign;
  verticalAlign?: VerticalAlign;
  diagonalLine?: boolean;
  diagonalText?: string;
  mergeId?: string; // cells sharing a merge region
  wordWrap?: boolean;
  autoGrow?: boolean;
  mask?: string;
  format?: string;
}

export interface TableColumn {
  id: string;
  width: number; // px
}

export interface TableRow {
  id: string;
  height: number; // px
  isHeader: boolean;
}

export interface TableData {
  columns: TableColumn[];
  rows: TableRow[];
  cells: TableCell[][]; // cells[row][col]
}

// ---- Charts -------------------------------------------------------------------

export type ChartAggregate = "sum" | "count" | "avg" | "min" | "max";

export interface ChartData {
  chartType: ChartType;
  title?: string;
  categories: string[];
  /** Bound mode: the field whose distinct values become the categories (first appearance). */
  categoryField?: string;
  series: { name: string; data: number[]; valueField?: string; aggregate?: ChartAggregate }[];
}

// ---- Elements -----------------------------------------------------------------

/**
 * What an element does when an element above it in the same band grows (FastReport `ShiftMode`):
 * `always` moves down with the growth (the default), `never` stays where it was designed, and
 * `whenOverlapped` moves only when it overlaps the grown element horizontally.
 */
export type ShiftMode = "always" | "never" | "whenOverlapped";

/** Fields every element has. */
export interface BaseElement {
  id: string;
  type: ElementType;
  x: number; // relative to the band's left edge
  y: number; // relative to the band's top edge
  width: number;
  height: number;
  rotation: number; // degrees
  locked: boolean;
  visible: boolean;
  name: string;
  printOn?: BandType[]; // render only on these band types
  /** Moving down when an element above grows; undefined = `always`. Stored as `<Extra>`. */
  shiftMode?: ShiftMode;
  /** Stretch down to the band's bottom when the band grows (FastReport GrowToBottom). Stored as `<Extra>`. */
  growToBottom?: boolean;
  conditionalFormats?: ConditionalFormat[];
  /**
   * Per-property expression bindings evaluated for each data row at render
   * time. Key = dotted property path ("visible", "font.color",
   * "backgroundColor", ...); value = formula ("{field}",
   * "=If({qty} > 10, '#c00', '#000')"). The result is coerced to the
   * property's current type.
   */
  expressions?: Record<string, string>;
  zOrder: number; // higher draws on top
  /** Render-only: the child row and context a flattened per-row subreport element was laid out with. Never serialized. */
  boundRow?: Record<string, any>;
  boundContext?: RenderContext;
}

export interface TextElement extends BaseElement {
  type: "text";
  content: string;
  /** @deprecated Folded into `content` on load (normalizeTextFields); optional so old JSON and the engine fallback still type-check. */
  dataField?: string;
  /** @deprecated Folded into `content` on load (normalizeTextFields); optional so old JSON and the engine fallback still type-check. */
  expression?: string;
  font: FontConfig;
  backgroundColor: string;
  borders: Borders;
  padding: Padding;
  horizontalAlign: HorizontalAlign;
  verticalAlign: VerticalAlign;
  wordWrap: boolean;
  autoSize: boolean;
  /** Height becomes 0 when the printed text is empty (after trim). Off when absent. */
  canShrink?: boolean;
  /** A numerically-zero value prints blank (FastReport HideZeros). Off when absent. Stored as <Extra>, not an XML attribute. */
  hideZeros?: boolean;
  /** Shrink the font (down to autoShrinkMinSize) when the text does not fit the box. */
  autoShrink?: boolean;
  /** Smallest font size autoShrink may use, same unit as font.size. Default 6. */
  autoShrinkMinSize?: number;
}

export interface RectangleElement extends BaseElement {
  type: "rectangle";
  fillColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  borders: Borders; // takes precedence over borderColor/borderWidth
}

export interface LineElement extends BaseElement {
  type: "line";
  direction: "horizontal" | "vertical" | "diagonal";
  color: string;
  lineWidth: number;
  style: BorderStyle;
}

export interface ImageElement extends BaseElement {
  type: "image";
  src: string; // URL or data URI
  dataField?: string;
  objectFit: "contain" | "cover" | "fill";
}

export interface BarcodeElement extends BaseElement {
  type: "barcode";
  format: BarcodeFormat;
  value: string;
  dataField?: string;
  showText: boolean;
}

export interface QRCodeElement extends BaseElement {
  type: "qrcode";
  value: string;
  dataField?: string;
  errorLevel: "L" | "M" | "Q" | "H";
  size: number;
}

export interface ChartElement extends BaseElement {
  type: "chart";
  chartData: ChartData;
  backgroundColor: string;
}

export interface TableElement extends BaseElement {
  type: "table";
  tableData: TableData;
  dataField?: string;
  repeatHeader: boolean;
}

/** One printed band of a per-row subreport, with the row and context its elements were laid out with. */
export interface SubPart {
  height: number;
  elements: ReportElement[];
  dataRow?: Record<string, any>;
  renderContext?: RenderContext;
}

export interface SubreportElement extends BaseElement {
  type: "subreport";
  reportId?: string;
  reportPath?: string;
  parameters?: Record<string, string>;
  /** Parent row field matched against `childField` of the child's rows (per-row printing needs both). */
  masterField?: string;
  childField?: string;
  /** Render-only: the child's bands as printed for this row. Set by the engine, never serialized. */
  subParts?: SubPart[];
}

export interface CrossTabElement extends BaseElement {
  type: "crosstab";
  rowField: string;
  columnField: string;
  valueField: string;
  valueFunction: "sum" | "count" | "avg" | "min" | "max";
}

/** Any element, discriminated on `type`. */
export type ReportElement =
  | TextElement
  | RectangleElement
  | LineElement
  | ImageElement
  | BarcodeElement
  | QRCodeElement
  | ChartElement
  | TableElement
  | SubreportElement
  | CrossTabElement;

// ---- Bands --------------------------------------------------------------------

/** A horizontal report section holding an ordered list of element ids plus print rules. */
export interface Band {
  id: string;
  type: BandType;
  height: number;
  backgroundColor: string;
  visible: boolean;
  elements: string[];
  groupExpression?: string; // group header/footer only
  newPageBefore?: boolean;
  newPageAfter?: boolean;
  repeatOnEveryPage?: boolean;
  printIf?: string;
  dataSourceId?: string;
  sortExpressions?: string[];
  filterExpression?: string;
  keepTogether?: boolean;
  /** Band height collapses to its lowest printed element (0 when none). Off when absent. */
  canShrink?: boolean;
  /** Report summary band only: sits at the foot of the page it prints on. Off when absent. */
  printOnBottom?: boolean;
  /** Group header only: the whole group moves to a new page when it would split but fits one. Off when absent. */
  keepGroupTogether?: boolean;
  /** detail band only: master row field matched against the child row field. */
  masterField?: string;
  childField?: string;
  expressions?: Record<string, string>; // per-row bindings for "height", "backgroundColor", "visible"
}

// ---- Render context -----------------------------------------------------------

export interface RenderContext {
  pageNumber: number; // 1-based
  totalPages: number;
  allData: Record<string, any>[];
  groupData?: Record<string, any>[];
  rowIndices?: number[];
  reportName?: string;
  parameters?: Record<string, any>;
  /** First row of every non-main, non-dataset source, keyed by source name. Omitted when there are none. */
  sources?: Record<string, Record<string, any>>;
}

// ---- Data sources -------------------------------------------------------------

export interface DataSource {
  id: string;
  name: string;
  // A "host" source is `{ id: <host key>, name, type: "host", fields }` with no `data`.
  type: "json" | "api" | "database" | "host" | "dataset";
  /** `type: "dataset"` only: id of the report template whose rows the host supplies. */
  datasetTemplateId?: string;
  /** `"main"` marks the template's one main (data band) source; at most one per report. */
  role?: "main";
  data?: any[]; // json
  url?: string; // api
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  connectionString?: string; // database
  query?: string; // database
  fields: DataField[];
}

export interface DataField {
  name: string;
  type: "string" | "number" | "boolean" | "date" | "object";
  path?: string; // dotted path into nested JSON
}

// ---- Parameters ---------------------------------------------------------------

export interface Parameter {
  id: string;
  name: string;
  type: "string" | "number" | "boolean" | "date";
  defaultValue?: any;
  options?: any[];
  prompt?: string;
  required?: boolean;
}

// ---- Page settings ------------------------------------------------------------

export interface PageSettings {
  width: number;
  height: number;
  orientation: "portrait" | "landscape";
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  columns: number;
  columnGap: number;
}

// ---- Report -------------------------------------------------------------------

export interface Report {
  id: string;
  name: string;
  version: string;
  pageSettings: PageSettings;
  bands: Band[];
  elements: Record<string, ReportElement>;
  dataSources: DataSource[];
  parameters: Parameter[];
  styles: ReportStyle[];
  variables: Record<string, any>;
  overlay?: OverlaySettings;
  /**
   * Design pages, rendered one after another. `bands` and `pageSettings` above
   * are always the live copy of the active page; its entry here may be stale.
   * Absent on single-page reports. Read through `listPages()`.
   */
  pages?: ReportPage[];
  activePageId?: string; // page whose bands/pageSettings are live
  /** Review notes the FRX converter left for the team (its warnings). Part of the template content. */
  reviewNotes?: ReviewNote[];
  /** Where `reviewNotes` came from, and which notes were ticked as reviewed. */
  reviewNotesSource?: ReviewNotesSource;
}

/** What a review note is about. `name` is the element's/band's name when the note was made. */
export interface ReviewNoteTarget {
  kind: "element" | "band";
  id: string;
  name?: string;
}

/** One thing the converter wants a person to check. */
export interface ReviewNote {
  /** Stable within the report, for dismiss. */
  id: string;
  /** Absent = the whole report. */
  target?: ReviewNoteTarget;
  /** The converter's message, English as the converter writes it. */
  message: string;
  /** The FRX source text the note is about (`ConversionIssue.original`). */
  original?: string;
}

export interface ReviewNotesSource {
  templateName: string;
  /** ISO 8601 UTC. */
  attachedAt: string;
  /** Keys (`reviewNoteKey`) of notes ticked as reviewed, so attaching again does not bring them back. */
  reviewed?: string[];
}

/** One design page: its own paper and bands. Elements stay in `Report.elements`. */
export interface ReportPage {
  id: string;
  name: string;
  bands: Band[];
  pageSettings: PageSettings;
}

export interface OverlaySettings {
  enabled: boolean;
  src: string;
  opacity: number; // 0..1
  printOnly: boolean;
}

export interface ReportStyle {
  id: string;
  name: string;
  font?: FontConfig;
  backgroundColor?: string;
  borders?: Borders;
  padding?: Padding;
  horizontalAlign?: HorizontalAlign;
  verticalAlign?: VerticalAlign;
}

// ---- Designer support ---------------------------------------------------------

export interface SnapGuide {
  type: "vertical" | "horizontal";
  position: number;
}

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
