/**
 * Child reports for per-row subreports (B14): `Subreports` maps a subreport element's `reportId` to
 * the child template and its rows. `withSubreports` pins them for one synchronous render, the same
 * way `withRenderParams` pins parameters, so the pure engine needs no extra argument threading.
 * Outside it the set is empty and a subreport with a `reportId` prints empty.
 */
import type { Report } from "../types";
import type { RowsBySource } from "./paginate";
import { parseReportContent } from "./xml";

export interface SubreportSource {
  report: Report;
  data?: RowsBySource;
}

/** Keyed by `reportId`. */
export type Subreports = Readonly<Record<string, SubreportSource>>;

/** Key under which a data object carries its child reports. */
export const SUBREPORTS_KEY = "__subreports";

interface Scope {
  subs: Subreports;
  /** Child rows grouped by `String(childField)`, built once per `${reportId}\u0000${childField}`. */
  indexes: Map<string, Map<string, Record<string, unknown>[]>>;
}

const EMPTY: Subreports = Object.freeze({});
let current: Scope = { subs: EMPTY, indexes: new Map() };
let depth = 0;

export function withSubreports<T>(subs: Subreports, fn: () => T): T {
  const prev = current;
  const prevDepth = depth;
  current = { subs, indexes: new Map() };
  depth = 0;
  try {
    return fn();
  } finally {
    current = prev;
    depth = prevDepth;
  }
}

export function currentSubreports(): Subreports {
  return current.subs;
}

/** How many subreports deep the render is (0 = the parent report). */
export function subreportDepth(): number {
  return depth;
}

/** Runs `fn` one subreport level deeper. */
export function inChildReport<T>(fn: () => T): T {
  depth++;
  try {
    return fn();
  } finally {
    depth--;
  }
}

/** Rows of `rows` grouped by `String(row[childField])` (null/undefined keys skipped), cached per scope. */
export function childRowIndex(
  reportId: string,
  childField: string,
  rows: () => Record<string, unknown>[],
): Map<string, Record<string, unknown>[]> {
  const key = `${reportId}\u0000${childField}`;
  let idx = current.indexes.get(key);
  if (!idx) {
    idx = new Map();
    for (const row of rows()) {
      const raw = row?.[childField];
      if (raw === null || raw === undefined) continue;
      const k = String(raw);
      const list = idx.get(k);
      if (list) list.push(row);
      else idx.set(k, [row]);
    }
    current.indexes.set(key, idx);
  }
  return idx;
}

/**
 * Removes `__subreports` from a data object and returns it with the remaining rows. Each entry is
 * `{ report: Report | string, data? }`; a string goes through `parseReportContent`. A bad entry is
 * dropped with a warning.
 */
export function takeSubreports(
  data: Record<string, unknown>,
  warn?: (msg: string) => void,
): { rows: RowsBySource; subreports: Subreports } {
  const { [SUBREPORTS_KEY]: raw, ...rows } = data ?? {};
  const subreports: Record<string, SubreportSource> = {};
  if (raw && typeof raw === "object") {
    for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
      try {
        const e = entry as { report?: unknown; data?: unknown } | null;
        if (!e || typeof e !== "object" || e.report === undefined || e.report === null) throw new Error("no report");
        const report = typeof e.report === "string" ? parseReportContent(e.report) : (e.report as Report);
        if (!report || typeof report !== "object" || !Array.isArray(report.bands)) throw new Error("not a report");
        subreports[id] = { report, data: (e.data as RowsBySource | undefined) ?? undefined };
      } catch (err) {
        warn?.(`subreport "${id}" skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  return { rows: rows as RowsBySource, subreports };
}

/** Distinct non-empty `reportId`s of the report's subreport elements, in order of first appearance. */
export function subreportIds(report: Report): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const visit = (r: Report) => {
    for (const band of r.bands) {
      for (const elId of band.elements || []) {
        const el = r.elements[elId] as { type?: string; reportId?: string } | undefined;
        if (el?.type === "subreport" && el.reportId && !seen.has(el.reportId)) {
          seen.add(el.reportId);
          ids.push(el.reportId);
        }
      }
    }
  };
  visit(report);
  for (const p of report.pages ?? []) {
    if (p.bands) visit({ ...report, bands: p.bands, elements: report.elements });
  }
  return ids;
}
