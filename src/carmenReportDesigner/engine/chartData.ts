/**
 * Bind a chart to report rows: categories from `categoryField`, one aggregate per series.
 * Pure and DOM-free (also runs in micro-report via report-render).
 */
import type { ChartAggregate, ChartData } from "../types";

type Series = ChartData["series"][number];

function seriesIsBound(s: Series): boolean {
  return !!s.valueField || s.aggregate === "count";
}

/** Bound when `categoryField` is set and at least one series has a `valueField` or counts. */
export function isChartBound(cd: ChartData | undefined | null): boolean {
  if (!cd || !cd.categoryField || !Array.isArray(cd.series)) return false;
  return cd.series.some(seriesIsBound);
}

function num(v: unknown): number {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return isFinite(n) ? n : 0;
  }
  return 0;
}

function aggregate(kind: ChartAggregate, values: number[]): number {
  if (kind === "count") return values.length;
  if (values.length === 0) return 0;
  let acc = 0;
  if (kind === "min" || kind === "max") {
    acc = values[0];
    for (let i = 1; i < values.length; i++) acc = kind === "min" ? Math.min(acc, values[i]) : Math.max(acc, values[i]);
    return acc;
  }
  for (let i = 0; i < values.length; i++) acc += values[i];
  return kind === "avg" ? acc / values.length : acc;
}

export function bindChartData(cd: ChartData, rows: Record<string, unknown>[]): ChartData {
  if (!isChartBound(cd)) return cd;
  const field = cd.categoryField as string;
  const categories: string[] = [];
  const index: Record<string, number> = Object.create(null);
  const buckets: Record<string, unknown>[][] = [];
  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i] ? rows[i][field] : undefined;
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
    const data = buckets.map((bucket) => {
      if (kind === "count") return bucket.length;
      if (!s.valueField) return 0;
      const vf = s.valueField;
      return aggregate(kind, bucket.map((r) => num(r[vf])));
    });
    return { ...s, data };
  });
  return { ...cd, categories, series };
}
