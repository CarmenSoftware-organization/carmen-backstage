/**
 * Pure pagination entry: report + rows by data-source id -> RenderedReport.
 * Runs in the browser and in Node (no DOM). Rows for a source replace its inline `data`, which is
 * how the goldens were produced and how report-render feeds server data.
 */
import type { Report } from "../types";
import type { RenderedReport } from "../core/types";
import { renderReportPaginated } from "./reportRenderer";
import { withRenderParams, type ReportParams } from "./params";
import { takeSubreports, withSubreports, type Subreports } from "./subreports";

export type RowsBySource = Record<string, unknown[]>;

export function paginateReport(
  report: Report,
  data: RowsBySource = {},
  params?: ReportParams,
  subreports?: Subreports,
): RenderedReport {
  const taken = subreports ? null : takeSubreports(data);
  const rows = taken ? taken.rows : data;
  const subs = subreports ?? taken!.subreports;
  const input: Report = {
    ...report,
    dataSources: report.dataSources.map((ds) =>
      ds.id in rows ? { ...ds, data: rows[ds.id] as Record<string, unknown>[] } : ds,
    ),
  };
  return withRenderParams(params ?? {}, () =>
    withSubreports(subs, () => renderReportPaginated(input) as unknown as RenderedReport),
  );
}
