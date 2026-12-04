/**
 * Bind a chart to report rows: categories from `categoryField`, one aggregate per series.
 * Pure and DOM-free (also runs in micro-report via report-render).
 */
import type { ChartAggregate, ChartData } from "../types";
import { getNestedProperty } from "../utils/formulaEngine";

type Series = ChartData["series"][number];

function seriesIsBound(s: Series): boolean {
  return !!s.valueField || s.aggregate === "count";
}

/** Bound when `categoryField` is set and at least one series has a `valueField` or counts. */
export function isChartBound(cd: ChartData | undefined | null): boolean {
  if (!cd || !cd.categoryField || !Array.isArray(cd.series)) return false;
  return cd.series.some(seriesIsBound);
}

/** Same semantics as the formula engine's Sum/Avg/Min/Max/Count (utils/formulaEngine.ts `aggregate`). */
function aggregate(kind: ChartAggregate, rows: Record<string, unknown>[], field: string | undefined): number {
  if (rows.length === 0) return 0;
  if (kind === "count") {
    if (!field) return rows.length;
    let n = 0;
    for (let i = 0; i < rows.length; i++) {
      const v = getNestedProperty(rows[i], field);
      if (v !== undefined && v !== null) n++;
    }
    return n;
  }
  if (!field) return 0;
  const nums: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const v = Number(getNestedProperty(rows[i], field));
    if (!isNaN(v)) nums.push(v);
  }
  if (nums.length === 0) return 0;
  let acc = 0;
  if (kind === "min" || kind === "max") {
    acc = nums[0];
    for (let i = 1; i < nums.length; i++) acc = kind === "min" ? Math.min(acc, nums[i]) : Math.max(acc, nums[i]);
  } else {
    for (let i = 0; i < nums.length; i++) acc += nums[i];
    if (kind === "avg") acc = acc / nums.length;
  }
  return isFinite(acc) ? acc : 0;
}

export function bindChartData(cd: ChartData, rows: Record<string, unknown>[]): ChartData {
  if (!isChartBound(cd)) return cd;
  const field = cd.categoryField as string;
  const categories: string[] = [];
  const index: Record<string, number> = Object.create(null);
  const buckets: Record<string, unknown>[][] = [];
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i] || typeof rows[i] !== "object") continue;
    const raw = getNestedProperty(rows[i], field);
    const key = raw === undefined || raw === null ? "" : String(raw);
    if (index[key] === undefined) {
      index[key] = categories.length;
      categories.push(key);
      buckets.push([]);
    }
    buckets[index[key]].push(rows[i]);
  }
  const series = cd.series.map((s) => {
    const kind: ChartAggregate = s.aggregate || "sum";
    const data = buckets.map((bucket) => aggregate(kind, bucket, s.valueField || undefined));
    return { ...s, data };
  });
  return { ...cd, categories, series };
}
