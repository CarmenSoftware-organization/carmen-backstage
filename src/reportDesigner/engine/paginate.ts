/**
 * Pure pagination entry: report + rows by data-source id -> RenderedReport.
 * Runs in the browser and in Node (no DOM). Rows for a source replace its inline `data`, which is
 * how the goldens were produced and how report-render feeds server data.
 */
import type { Report } from "../types";
import type { RenderedReport } from "../core/types";
import { renderReportPaginated } from "./reportRenderer";

export type RowsBySource = Record<string, unknown[]>;

export function paginateReport(report: Report, data: RowsBySource = {}): RenderedReport {
  const input: Report = {
    ...report,
    dataSources: report.dataSources.map((ds) =>
      ds.id in data ? { ...ds, data: data[ds.id] as Record<string, unknown>[] } : ds,
    ),
  };
  return renderReportPaginated(input) as unknown as RenderedReport;
}
