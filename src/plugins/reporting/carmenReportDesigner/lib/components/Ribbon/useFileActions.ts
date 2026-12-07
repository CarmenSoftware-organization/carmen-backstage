/**
 * File operations behind the ribbon's File menu: New, Open, Save and the
 * export targets (PDF, Excel layout/data, CSV, PNG image, print). Open needs a hidden file
 * picker: render `<input type="file" ref={pickerRef} accept=".json,.rpt.json"
 * hidden onChange={handleFileChange} />` once in the Ribbon.
 */
import { toast } from "sonner";
import { devLog } from "../../../utils/devLog";
import { useRef, type ChangeEvent } from "react";
import { useDesignerStoreApi } from "../../store";
import { useT, useLocale } from "../../i18n";
import { useHost, stripHost } from "../../host";
import { useRootQuery } from "../../root";
import type { Workbook } from "exceljs";
import type { RenderedPage } from "../../../engine/reportRenderer";
import { dataTableToCsv, pagesToDataTable, pagesToLayoutGrid } from "../../../utils/exportGrid";
import { addDataSheet, addLayoutSheet, addRawDataSheets } from "../../export/writeWorkbook";
import { paginateDetached, renderPdf } from "../../../core/reportCore";
import { syncPages } from "../../../utils/reportPages";

/** Base name for downloaded files. */
const fileBase = (name: string | undefined) => name || "report";

/** Trigger a browser download for a Blob / URL. */
function download(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
}

/** Print a PDF through a hidden iframe (opens the browser's print dialog). */
function printPdf(bytes: Uint8Array) {
  const blobUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const iframe = document.createElement("iframe");
  Object.assign(iframe.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  iframe.src = blobUrl;
  document.body.appendChild(iframe);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    iframe.remove();
    URL.revokeObjectURL(blobUrl);
  };
  // if the frame never loads, do not leak it and the blob
  const fallback = setTimeout(cleanup, 120000);
  iframe.onerror = () => {
    clearTimeout(fallback);
    cleanup();
  };
  iframe.onload = () => {
    clearTimeout(fallback);
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    // keep the frame around while the print dialog is open
    setTimeout(cleanup, 60000);
  };
}

export function useFileActions() {
  const api = useDesignerStoreApi();
  const t = useT();
  const locale = useLocale();
  const host = useHost();
  const query = useRootQuery();
  /** Ref for the hidden file input backing "Open". */
  const pickerRef = useRef<HTMLInputElement>(null);
  const hostData = host.resolveHostData;
  const loadSubreport = host.loadSubreport;
  // Same inputs as the preview (Canvas): without `parameters` every export printed Param.* / BU.* blank.
  const renderOpts = { hostData, locale, parameters: host.previewParameters, loadSubreport };

  // ── New / Save / Open ──────────────────────────────────────────────

  /** Replace the current report with an empty A4 portrait one. The Ribbon confirms first. */
  const handleNew = () => {
    api.getState().setReport({
      id: crypto.randomUUID?.() || Date.now().toString(),
      name: t.defaults.untitledReport,
      version: "1.0.0",
      pageSettings: {
        width: 794,
        height: 1123,
        orientation: "portrait",
        marginTop: 40,
        marginBottom: 40,
        marginLeft: 40,
        marginRight: 40,
        columns: 1,
        columnGap: 0,
      },
      bands: [],
      elements: {},
      dataSources: [],
      parameters: [],
      styles: [],
      variables: {},
    });
  };

  /** Hand the report to the host (`onSave`), or download it as `<name>.rpt.json`. */
  const handleSave = () => {
    const s = api.getState();
    if (host.onSave) {
      host.onSave(stripHost(syncPages(s.report)));
      return;
    }
    const blob = new Blob([s.saveReport()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    download(url, `${fileBase(s.report.name)}.rpt.json`);
    URL.revokeObjectURL(url);
  };

  /** Open the OS file picker through the hidden input. */
  const handleLoad = () => pickerRef.current?.click();

  /** Parse the chosen JSON file and load it; bad files raise an alert. */
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        api.getState().loadReport(JSON.parse(ev.target?.result as string));
      } catch {
        toast.error(t.menu.invalidFile);
      }
    };
    reader.readAsText(file);
    // Clear so choosing the same file again still fires change.
    input.value = "";
  };

  // ── Exports ────────────────────────────────────────────────────────

  /** Render all pages, build a vector PDF and save it. */
  const handleExportPDF = async () => {
    const report = api.getState().report;
    try {
      const bytes = await renderPdf(report, undefined, renderOpts);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      download(url, `${fileBase(report.name)}.pdf`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      devLog("PDF export error:", err);
      toast.error(t.menu.pdfFailed, { description: err instanceof Error ? err.message : String(err) });
    }
  };

  /** Paginate, build a workbook with `fill`, append raw data sheets and download it. */
  const exportWorkbook = async (suffix: string, fill: (wb: Workbook, pages: RenderedPage[]) => void) => {
    const report = api.getState().report;
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const { pages } = await paginateDetached(report, renderOpts);
      fill(wb, pages);
      addRawDataSheets(wb, report, new Set<string>());
      const buf = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      );
      download(url, `${fileBase(report.name)}${suffix}.xlsx`);
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      devLog("Excel export error:", err);
      toast.error(t.menu.excelFailed);
    }
  };

  /** Excel laid out like the rendered pages (merged cells, fonts, fills, borders). */
  const handleExportExcelLayout = () =>
    exportWorkbook("", (wb, pages) => addLayoutSheet(wb, t.menu.excelLayoutSheet, pagesToLayoutGrid(pages)));

  /** Excel with one flat data table (header, rows, group and footer rows). */
  const handleExportExcelData = () =>
    exportWorkbook("-data", (wb, pages) => addDataSheet(wb, t.menu.excelDataSheet, pagesToDataTable(pages)));

  /** CSV of the same flat data table (UTF-8 BOM, CRLF, formula-guarded). */
  const handleExportCsv = async () => {
    const report = api.getState().report;
    try {
      const { pages } = await paginateDetached(report, renderOpts);
      const csv = dataTableToCsv(pagesToDataTable(pages));
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      download(url, `${fileBase(report.name)}.csv`);
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      devLog("CSV export error:", err);
      toast.error(t.menu.csvFailed);
    }
  };

  /**
   * PNG export: switch to 100% zoom in preview mode so the page renders
   * cleanly, wait for it to repaint, capture `.canvas-page` at 2x with
   * html2canvas, then restore zoom and leave preview mode.
   */
  const handleExportImage = async () => {
    const s = api.getState();
    const savedZoom = s.zoom;
    s.setZoom(1);
    s.setPreviewMode(true);
    await new Promise((resolve) => setTimeout(resolve, 400));

    try {
      const html2canvas = (await import("html2canvas")).default;
      const pageEl = query<HTMLElement>(".canvas-page");
      if (!pageEl) return;
      const canvas = await html2canvas(pageEl, { scale: 2, useCORS: true, backgroundColor: "#ffffff" });
      download(canvas.toDataURL("image/png"), `${fileBase(api.getState().report.name)}.png`);
    } catch (err) {
      devLog("Image export error:", err);
      toast.error(t.menu.imageFailed);
    } finally {
      api.getState().setZoom(savedZoom);
      api.getState().setPreviewMode(false);
    }
  };

  /** Send the report to the printer through the vector print pipeline. */
  const handlePrint = async () => {
    const report = api.getState().report;
    try {
      const bytes = await renderPdf(report, undefined, renderOpts);
      printPdf(bytes);
    } catch (err) {
      devLog("Direct print error:", err);
      toast.error(t.menu.printFailed);
    }
  };

  return {
    handleNew,
    handleSave,
    handleLoad,
    handleFileChange,
    handleExportPDF,
    handleExportExcelLayout,
    handleExportExcelData,
    handleExportCsv,
    handleExportImage,
    handlePrint,
    pickerRef,
  };
}
