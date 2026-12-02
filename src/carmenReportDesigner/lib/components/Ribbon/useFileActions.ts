/**
 * File operations behind the ribbon's File menu: New, Open, Save and the
 * export targets (PDF, Excel, PNG image, print). Open needs a hidden file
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
import type { TextElement, TableElement, BarcodeElement, QRCodeElement, ChartElement } from "../../../types";
import { paginateDetached, renderPdf } from "../../../core/reportCore";
import { syncPages } from "../../../utils/reportPages";

/** Base name for downloaded files. */
const fileBase = (name: string | undefined) => name || "report";

/** A data-source value as an Excel cell: primitives pass through, objects become JSON text. */
function cellValue(v: unknown): string | number | boolean | Date | null {
  if (v == null) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean" || v instanceof Date) return v;
  return JSON.stringify(v);
}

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
      const bytes = await renderPdf(report, undefined, { hostData, locale, loadSubreport });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      download(url, `${fileBase(report.name)}.pdf`);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      devLog("PDF export error:", err);
      toast.error(t.menu.pdfFailed, { description: err instanceof Error ? err.message : String(err) });
    }
  };

  /**
   * Workbook export: one sheet per rendered page (text, table cells, chart
   * series, barcode/QR values), followed by one sheet per data source that
   * has rows. exceljs is loaded lazily.
   */
  const handleExportExcel = async () => {
    const report = api.getState().report;
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const used = new Set<string>();
      const addSheet = (name: string, rows: unknown[][]) => {
        const base = name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet";
        let candidate = base;
        for (let i = 2; used.has(candidate.toLowerCase()); i++) {
          const suffix = ` (${i})`;
          candidate = base.slice(0, 31 - suffix.length) + suffix;
        }
        used.add(candidate.toLowerCase());
        wb.addWorksheet(candidate).addRows(rows);
      };
      const { pages } = await paginateDetached(report, { hostData, locale, loadSubreport });

      pages.forEach((page, pageIndex) => {
        const rows: (string | number)[][] = [];
        for (const band of page.bands) {
          for (const el of band.elements) {
            if (el.type === "text") {
              const text = el as TextElement;
              rows.push([text.content || text.dataField || ""]);
            } else if (el.type === "table") {
              for (const row of (el as TableElement).tableData.cells) {
                // Cells swallowed by a merge have a span of 0 or less.
                rows.push(row.filter((c) => c.rowSpan > 0 && c.colSpan > 0).map((c) => c.content || ""));
              }
            } else if (el.type === "chart") {
              const { series, categories } = (el as ChartElement).chartData;
              rows.push([t.menu.excelCategory, ...series.map((s) => s.name)]);
              categories.forEach((cat, i) => rows.push([cat, ...series.map((s) => s.data[i] ?? "")]));
            } else if (el.type === "barcode") {
              rows.push([t.menu.excelBarcode((el as BarcodeElement).value)]);
            } else if (el.type === "qrcode") {
              rows.push([t.menu.excelQRCode((el as QRCodeElement).value)]);
            }
          }
        }
        if (rows.length > 0) {
          addSheet(t.menu.excelPage(pageIndex + 1), rows);
        }
      });

      for (const ds of report.dataSources) {
        if (ds.data?.length) {
          // Header = every key in order of first appearance (what xlsx's json_to_sheet did).
          const header: string[] = [];
          for (const row of ds.data) for (const k of Object.keys(row)) if (!header.includes(k)) header.push(k);
          addSheet(ds.name, [header, ...ds.data.map((row) => header.map((k) => cellValue(row[k])))]);
        }
      }

      // A workbook needs at least one sheet.
      if (wb.worksheets.length === 0) {
        addSheet("Sheet1", [[t.common.noData]]);
      }
      const buf = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      );
      download(url, `${fileBase(report.name)}.xlsx`);
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      devLog("Excel export error:", err);
      toast.error(t.menu.excelFailed);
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
      const bytes = await renderPdf(report, undefined, { hostData, locale, loadSubreport });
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
    handleExportExcel,
    handleExportImage,
    handlePrint,
    pickerRef,
  };
}
