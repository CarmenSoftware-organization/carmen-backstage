/**
 * Element factory and shared helpers for the Carmen Report Designer:
 * default style presets, `createElement` for all 10 element types,
 * expression evaluation (via the formula engine), display mask/format,
 * CSS conversion, and snap-to-grid / snap-guide helpers.
 */
import type { CSSProperties } from "react";
import { canonicalFamily } from "../engine/fontFamilies";
import { cssFontFamily } from "../lib/fontFaces";
import type {
  ReportElement,
  ElementType,
  TextElement,
  RectangleElement,
  LineElement,
  ImageElement,
  BarcodeElement,
  QRCodeElement,
  ChartElement,
  TableElement,
  SubreportElement,
  CrossTabElement,
  FontConfig,
  Borders,
  Padding,
  TableData,
  TableCell,
  TableRow,
  TableColumn,
  ChartData,
} from "../types";
import { evaluateFormula, type FormulaOptions } from "./formulaEngine";
import { getT } from "../i18n/locale";

/* ─── Style presets ─── */

const defaultFont: FontConfig = {
  family: "Microsoft YaHei",
  size: 12,
  bold: false,
  italic: false,
  underline: false,
  color: "#333333",
};

/** Four hidden edges (style "none"). */
const defaultBorders: Borders = {
  top: { style: "none", width: 1, color: "#000000" },
  right: { style: "none", width: 1, color: "#000000" },
  bottom: { style: "none", width: 1, color: "#000000" },
  left: { style: "none", width: 1, color: "#000000" },
};

const defaultPadding: Padding = { top: 2, right: 4, bottom: 2, left: 4 };

/* ─── Default data ─── */

/** 3 columns x 2 rows: a header row and an empty data row. */
function createDefaultTable(): TableData {
  const t = getT();
  const columns: TableColumn[] = [
    { id: crypto.randomUUID(), width: 120 },
    { id: crypto.randomUUID(), width: 120 },
    { id: crypto.randomUUID(), width: 120 },
  ];
  const rows: TableRow[] = [
    { id: crypto.randomUUID(), height: 30, isHeader: true },
    { id: crypto.randomUUID(), height: 28, isHeader: false },
  ];
  const edge = { style: "solid" as const, width: 1, color: "#d0d5dd" };

  const cells: TableCell[][] = rows.map((_row, ri) =>
    columns.map((_col, ci) => ({
      id: crypto.randomUUID(),
      rowSpan: 1,
      colSpan: 1,
      content: ri === 0 ? t.defaults.tableHeader(ci + 1) : "",
      font: { ...defaultFont, bold: ri === 0, size: ri === 0 ? 13 : 12 },
      backgroundColor: ri === 0 ? "#f0f4f8" : "#ffffff",
      borders: { top: { ...edge }, right: { ...edge }, bottom: { ...edge }, left: { ...edge } },
      padding: { ...defaultPadding },
      horizontalAlign: "center" as const,
      verticalAlign: "middle" as const,
      diagonalLine: false,
      wordWrap: false,
      autoGrow: false,
      mask: "",
      format: "",
    })),
  );

  return { columns, rows, cells };
}

/** Bar chart with quarterly categories and two sample series. */
function createDefaultChartData(): ChartData {
  const t = getT();
  return {
    chartType: "bar",
    title: t.defaults.chartTitle,
    categories: ["Q1", "Q2", "Q3", "Q4"],
    series: [
      { name: t.defaults.chartSales, data: [120, 200, 150, 180] },
      { name: t.defaults.chartProfit, data: [50, 80, 60, 75] },
    ],
  };
}

/* ─── Factory ─── */

/** A fresh default text element (also the fallback for unknown types). */
function newTextElement(base: Record<string, any>): TextElement {
  const t = getT();
  return {
    ...base,
    type: "text",
    width: 150,
    height: 30,
    name: t.elementTypes.text,
    content: t.defaults.textContent,
    font: { ...defaultFont },
    backgroundColor: "transparent",
    borders: { ...defaultBorders },
    padding: { ...defaultPadding },
    horizontalAlign: "left",
    verticalAlign: "middle",
    wordWrap: true,
    autoSize: false,
  } as TextElement;
}

/**
 * Create an element of `type` at (x, y) with default size/style/name, a new
 * id and a timestamp-based zOrder.
 */
export function createElement(type: ElementType, x: number, y: number): ReportElement {
  const t = getT();
  const base = {
    id: crypto.randomUUID(),
    x,
    y,
    rotation: 0,
    locked: false,
    visible: true,
    zOrder: Date.now(),
  };

  switch (type) {
    case "text":
      return newTextElement(base);

    case "rectangle":
      return {
        ...base,
        type: "rectangle",
        width: 200,
        height: 100,
        name: t.elementTypes.rectangle,
        fillColor: "#ffffff",
        borderColor: "#333333",
        borderWidth: 1,
        borderRadius: 0,
        borders: { ...defaultBorders },
      } as RectangleElement;

    case "line":
      return {
        ...base,
        type: "line",
        width: 200,
        height: 1,
        name: t.elementTypes.line,
        direction: "horizontal",
        color: "#333333",
        lineWidth: 1,
        style: "solid",
      } as LineElement;

    case "image":
      return {
        ...base,
        type: "image",
        width: 150,
        height: 150,
        name: t.elementTypes.image,
        src: "",
        objectFit: "contain",
      } as ImageElement;

    case "barcode":
      return {
        ...base,
        type: "barcode",
        width: 180,
        height: 60,
        name: t.elementTypes.barcode,
        format: "CODE128",
        value: "1234567890",
        showText: true,
      } as BarcodeElement;

    case "qrcode":
      return {
        ...base,
        type: "qrcode",
        width: 80,
        height: 80,
        name: t.elementTypes.qrcode,
        value: "https://example.com",
        errorLevel: "M",
        size: 80,
      } as QRCodeElement;

    case "chart":
      return {
        ...base,
        type: "chart",
        width: 350,
        height: 250,
        name: t.elementTypes.chart,
        chartData: createDefaultChartData(),
        backgroundColor: "#ffffff",
      } as ChartElement;

    case "table":
      return {
        ...base,
        type: "table",
        width: 360,
        height: 58,
        name: t.elementTypes.table,
        tableData: createDefaultTable(),
        repeatHeader: true,
      } as TableElement;

    case "subreport":
      return {
        ...base,
        type: "subreport",
        width: 300,
        height: 200,
        name: t.elementTypes.subreport,
        parameters: {},
      } as SubreportElement;

    case "crosstab":
      return {
        ...base,
        type: "crosstab",
        width: 300,
        height: 200,
        name: t.elementTypes.crosstab,
        rowField: "",
        columnField: "",
        valueField: "",
        valueFunction: "sum",
      } as CrossTabElement;

    default:
      return newTextElement(base);
  }
}

/* ─── Expressions ─── */

/**
 * Evaluate a report expression ("{field}", "=Sum(\"qty\")", "{PageNumber}", ...)
 * against the current row and render context, via the formula engine.
 */
export function evaluateExpression(
  expression: string,
  data?: any,
  context?: {
    pageNumber?: number;
    totalPages?: number;
    allData?: any[];
    groupData?: any[];
  },
  options?: FormulaOptions,
): any {
  return evaluateFormula(expression, data, context, options);
}

/* ─── Display mask & format ─── */

/**
 * Apply a display mask: '#' and '*' consume the next value character
 * ('*' pads with '*' when the value runs out), anything else is a literal.
 * Output stops when the value is used up.
 *
 * applyMask("13812345678", "###-####-####") => "138-1234-5678"
 */
export function applyMask(value: string, mask: string): string {
  if (!mask || !value) return value;
  const out: string[] = [];
  let vi = 0;
  for (let i = 0; i < mask.length && vi < value.length; i++) {
    const ch = mask[i];
    if (ch === "#" || ch === "*") {
      out.push(value[vi] || (ch === "*" ? "*" : ""));
      vi++;
    } else {
      out.push(ch);
    }
  }
  return out.join("");
}

/**
 * Apply a format string. Numeric values support "#,##0.00", "#,##0", "0.00",
 * "0.00%", "0%" and generic comma/decimal/percent patterns; values that parse
 * as dates support yyyy MM dd HH mm ss tokens. Anything else is returned as is.
 */
export function applyFormat(value: string, format: string): string {
  if (!format || !value) return value;

  const num = Number(value);
  if (!isNaN(num) && value.trim() !== "" && !value.startsWith("[")) {
    if (format === "#,##0.00")
      return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (format === "#,##0") return num.toLocaleString("en-US", { maximumFractionDigits: 0 });
    if (format === "0.00") return num.toFixed(2);
    if (format === "0.00%") return (num * 100).toFixed(2) + "%";
    if (format === "0%") return Math.round(num * 100) + "%";
    if (format.includes(",") || format.includes(".")) {
      const m = format.match(/\.(0+)/);
      const decimals = m ? m[1].length : 0;
      return num.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: format.includes(","),
      });
    }
    if (format.endsWith("%")) {
      const m = format.match(/\.(0+)/);
      return (num * 100).toFixed(m ? m[1].length : 0) + "%";
    }
  }

  const date = new Date(value);
  if (!isNaN(date.getTime()) && (format.includes("y") || format.includes("M") || format.includes("d"))) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return format
      .replace("yyyy", String(date.getFullYear()))
      .replace("MM", pad(date.getMonth() + 1))
      .replace("dd", pad(date.getDate()))
      .replace("HH", pad(date.getHours()))
      .replace("mm", pad(date.getMinutes()))
      .replace("ss", pad(date.getSeconds()));
  }

  return value;
}

/* ─── CSS conversion ─── */

/** FontConfig -> CSS properties (size in px). */
export function fontToCSS(font: FontConfig): CSSProperties {
  return {
    fontFamily: `"${cssFontFamily(canonicalFamily(font.family))}", "${cssFontFamily("Sarabun")}", sans-serif`,
    fontSize: `${font.size}px`,
    fontWeight: font.bold ? "bold" : "normal",
    fontStyle: font.italic ? "italic" : "normal",
    textDecoration: font.underline ? "underline" : "none",
    color: font.color,
  };
}

/** Borders -> per-side CSS border strings; missing or "none" edges become "none". */
export function bordersToCSS(borders: Borders): CSSProperties {
  const side = (b?: { style: string; width: number; color: string }) =>
    b && b.style !== "none" ? `${b.style} ${b.width}px ${b.color}` : "none";
  return {
    borderTop: side(borders.top),
    borderRight: side(borders.right),
    borderBottom: side(borders.bottom),
    borderLeft: side(borders.left),
  };
}

/* ─── Snapping ─── */

/** Round to the nearest multiple of `gridSize`. */
export function snapToGrid(value: number, gridSize: number): number {
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Snap a moving rectangle to other elements and (optionally) the canvas
 * origin, far corner and centre. Per axis it tests left/left, right/right,
 * left/right, right/left and centre/centre (top/bottom on the Y axis) within
 * `threshold` px, returning the adjusted position and the guide lines to draw.
 */
export function computeSnapGuides(
  movingEl: { x: number; y: number; width: number; height: number },
  allElements: { x: number; y: number; width: number; height: number }[],
  threshold: number = 5,
  canvasBounds?: { width: number; height: number },
): {
  x: number;
  y: number;
  guides: { type: "vertical" | "horizontal"; position: number }[];
} {
  const guides: { type: "vertical" | "horizontal"; position: number }[] = [];
  let snappedX = movingEl.x;
  let snappedY = movingEl.y;

  const movingCX = movingEl.x + movingEl.width / 2;
  const movingCY = movingEl.y + movingEl.height / 2;
  const movingRight = movingEl.x + movingEl.width;
  const movingBottom = movingEl.y + movingEl.height;

  // Canvas reference points behave like zero-sized elements.
  const targets = [...allElements];
  if (canvasBounds) {
    targets.push(
      { x: 0, y: 0, width: 0, height: 0 },
      { x: canvasBounds.width, y: canvasBounds.height, width: 0, height: 0 },
      { x: canvasBounds.width / 2, y: canvasBounds.height / 2, width: 0, height: 0 },
    );
  }

  for (const el of targets) {
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const right = el.x + el.width;
    const bottom = el.y + el.height;

    // X axis
    if (Math.abs(movingEl.x - el.x) < threshold) {
      snappedX = el.x;
      guides.push({ type: "vertical", position: el.x });
    }
    if (Math.abs(movingRight - right) < threshold) {
      snappedX = right - movingEl.width;
      guides.push({ type: "vertical", position: right });
    }
    if (Math.abs(movingEl.x - right) < threshold) {
      snappedX = right;
      guides.push({ type: "vertical", position: right });
    }
    if (Math.abs(movingRight - el.x) < threshold) {
      snappedX = el.x - movingEl.width;
      guides.push({ type: "vertical", position: el.x });
    }
    if (Math.abs(movingCX - cx) < threshold) {
      snappedX = cx - movingEl.width / 2;
      guides.push({ type: "vertical", position: cx });
    }

    // Y axis
    if (Math.abs(movingEl.y - el.y) < threshold) {
      snappedY = el.y;
      guides.push({ type: "horizontal", position: el.y });
    }
    if (Math.abs(movingBottom - bottom) < threshold) {
      snappedY = bottom - movingEl.height;
      guides.push({ type: "horizontal", position: bottom });
    }
    if (Math.abs(movingEl.y - bottom) < threshold) {
      snappedY = bottom;
      guides.push({ type: "horizontal", position: bottom });
    }
    if (Math.abs(movingBottom - el.y) < threshold) {
      snappedY = el.y - movingEl.height;
      guides.push({ type: "horizontal", position: el.y });
    }
    if (Math.abs(movingCY - cy) < threshold) {
      snappedY = cy - movingEl.height / 2;
      guides.push({ type: "horizontal", position: cy });
    }
  }

  return { x: snappedX, y: snappedY, guides };
}
