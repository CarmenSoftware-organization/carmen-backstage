/** Cross-tab pivot used by the designer's cross-tab element preview. */
import { decimalSum } from "./formulaEngine";
type Row = Record<string, any>;

const stripBraces = (s: string) => s.replace(/^\{|\}$/g, "");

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

export interface CrossTabResult {
  rowHeaders: string[];
  columnHeaders: string[];
  values: (number | string)[][];
  rowTotals: (number | string)[];
  columnTotals: (number | string)[];
  grandTotal: number | string;
}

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

