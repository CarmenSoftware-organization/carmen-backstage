/**
 * Read-only viewer: paginated preview pages plus a zoom / PDF / print / Excel toolbar.
 * Reuses the designer's Canvas in preview mode, so rendering and session handling are shared.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { configureAssets } from "../core/reportCore";
import { ensureFontFaces } from "./fontFaces";
import type { Locale } from "../i18n/locale";
import type { Report } from "../types";
import type { ReportParams } from "../engine/params";
import { PageNavigator } from "./components/Canvas/PageNavigator";
import { Canvas } from "./components/Canvas/Canvas";
import { useFileActions } from "./components/Ribbon/useFileActions";
import { HostProvider, type HostConfig } from "./host";
import { LocaleProvider, useT } from "./i18n";
import { RootRefContext } from "./root";
import { DesignerStoreProvider, createDesignerStore, useDesignerStore, useDesignerStoreApi } from "./store";
import { useViewActions } from "./components/viewActions";
import "../index.css";
import "./viewer.css";

export interface CarmenReportViewerProps {
  /** Reactive: a new `report` or `data` identity reloads the viewer and re-paginates. */
  report: Report;
  /** Rows by data source id. Reactive (see `report`). */
  data: Record<string, Record<string, unknown>[]>;
  /** Values for `Param.*` / `BU.*` tags. Reactive, compared by value (an inline object literal is fine). */
  parameters?: ReportParams;
  locale?: Locale;
  assetBaseUrl: string;
  className?: string;
}

function ViewerToolbar() {
  const t = useT();
  const api = useDesignerStoreApi();
  const zoom = useDesignerStore((s) => s.zoom);
  const actions = useFileActions();
  const { fitPageToWidth } = useViewActions();
  const setZoom = (z: number) => api.getState().setZoom(z);
  return (
    <div className="viewer-toolbar">
      <button type="button" title={t.options.zoomOut} aria-label={t.options.zoomOut} onClick={() => setZoom(zoom - 0.1)}>
        -
      </button>
      <span className="tabular viewer-zoom">{Math.round(zoom * 100)}%</span>
      <button type="button" title={t.options.zoomIn} aria-label={t.options.zoomIn} onClick={() => setZoom(zoom + 0.1)}>
        +
      </button>
      <button type="button" title={t.status.fitWidth} onClick={fitPageToWidth}>
        {t.status.fitWidth}
      </button>
      <PageNavigator />
      <span className="viewer-spacer" />
      <button type="button" onClick={actions.handleExportPDF}>PDF</button>
      <button type="button" onClick={actions.handlePrint}>{t.menu.print}</button>
      <button type="button" onClick={actions.handleExportExcelLayout}>{t.menu.excelButton}</button>
      <button type="button" onClick={actions.handleExportExcelData}>{t.menu.excelDataButton}</button>
      <button type="button" onClick={actions.handleExportCsv}>CSV</button>
    </div>
  );
}

/** Sources the host supplied rows for are served through the host hook (json sources carry no rows). */
function bindHostSources(report: Report, data: CarmenReportViewerProps["data"]): Report {
  return {
    ...report,
    dataSources: report.dataSources.map((ds) => {
      if (!(ds.id in data)) return ds;
      const { data: _rows, ...rest } = ds;
      return { ...rest, type: "host" as const };
    }),
  };
}

/** Returns the previous object while `value` is shallow-equal to it. */
function useStableParams(value: ReportParams | undefined): ReportParams | undefined {
  const ref = useRef(value);
  const prev = ref.current;
  const same =
    prev === value ||
    (!!prev && !!value && Object.keys(prev).length === Object.keys(value).length && Object.keys(value).every((k) => prev[k] === value[k]));
  if (!same) ref.current = value;
  return ref.current;
}

export function CarmenReportViewer({ report, data, parameters, locale = "th", assetBaseUrl, className }: CarmenReportViewerProps) {
  useState(() => { configureAssets(assetBaseUrl); ensureFontFaces(assetBaseUrl); });
  const rootRef = useRef<HTMLDivElement>(null);
  const [store] = useState(() => {
    const s = createDesignerStore(bindHostSources(report, data));
    s.getState().setPreviewMode(true);
    return s;
  });
  const dataRef = useRef(data);
  dataRef.current = data;

  // Value-stable identity: an inline `parameters={{...}}` must not reload or re-render hosts each render.
  const stableParams = useStableParams(parameters);
  const host = useMemo<HostConfig>(
    () => ({ embedded: true, resolveHostData: async (key) => dataRef.current[key] ?? [], previewParameters: stableParams }),
    [stableParams],
  );
  // Reload when `report`, `data` or `parameters` changes after mount (previewMode stays on, so Canvas
  // re-paginates; it reads parameters through a ref, so the reload is what triggers the new run).
  const loaded = useRef({ report, data, parameters: stableParams });
  useEffect(() => {
    const l = loaded.current;
    if (l.report === report && l.data === data && l.parameters === stableParams) return;
    loaded.current = { report, data, parameters: stableParams };
    store.getState().loadReport(bindHostSources(report, data));
  }, [store, report, data, stableParams]);

  return (
    <div ref={rootRef} className={`rd-root rd-viewer${className ? ` ${className}` : ""}`} data-locale={locale}>
      <RootRefContext.Provider value={rootRef}>
        <HostProvider value={host}>
          <LocaleProvider locale={locale}>
            <DesignerStoreProvider store={store}>
              <ViewerToolbar />
              <Canvas />
            </DesignerStoreProvider>
          </LocaleProvider>
        </HostProvider>
      </RootRefContext.Provider>
    </div>
  );
}
