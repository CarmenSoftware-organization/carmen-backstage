/**
 * Helpers for reports that have several design pages.
 *
 * Only one page is edited at a time: `report.bands` / `report.pageSettings`
 * are the live copy of the active page, while `report.pages` lists every page
 * (the active entry there can be out of date). Read pages via `listPages`.
 */
import type { Report, ReportPage } from "../types";
import { getT } from "../i18n/locale";

export const DEFAULT_PAGE_ID = "page-1";

export const activePageIdOf = (report: Report): string =>
  report.activePageId ?? report.pages?.[0]?.id ?? DEFAULT_PAGE_ID;

/** All design pages; the active one reflects the live bands and paper. */
export function listPages(report: Report): ReportPage[] {
  const activeId = activePageIdOf(report);
  const withLive = (p: Pick<ReportPage, "id" | "name">): ReportPage => ({
    ...p,
    bands: report.bands,
    pageSettings: report.pageSettings,
  });
  if (!report.pages?.length) return [withLive({ id: activeId, name: getT().defaults.pageName(1) })];
  return report.pages.map((p) => (p.id === activeId ? withLive(p) : p));
}

/** The report viewed through a single page's bands and paper. */
export const reportForPage = (report: Report, page: ReportPage): Report => ({
  ...report,
  bands: page.bands,
  pageSettings: page.pageSettings,
});

/** Copy the live page back into `pages` (before saving or switching pages). */
export const syncPages = (report: Report): Report =>
  report.pages?.length
    ? { ...report, pages: listPages(report), activePageId: activePageIdOf(report) }
    : report;

/** Display name of the page currently being edited. */
export const activePageNameOf = (report: Report): string => {
  const id = activePageIdOf(report);
  return listPages(report).find((p) => p.id === id)?.name ?? getT().defaults.pageName(1);
};
