/**
 * Read-only viewer: paginated preview pages plus a zoom / PDF / print / Excel toolbar.
 * Reuses the designer's Canvas in preview mode, so rendering and session handling are shared.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { configureAssets } from "../core/reportCore";
import { ensureFontFaces } from "./fontFaces";
import type { Locale } from "../i18n/locale";
import type { Report } from "../types";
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
      <span className="viewer-spacer" />
      <button type="button" onClick={actions.handleExportPDF}>PDF</button>
      <button type="button" onClick={actions.handlePrint}>{t.menu.print}</button>
      <button type="button" onClick={actions.handleExportExcel}>Excel</button>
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

export function CarmenReportViewer({ report, data, locale = "th", assetBaseUrl, className }: CarmenReportViewerProps) {
  useState(() => { configureAssets(assetBaseUrl); ensureFontFaces(assetBaseUrl); });
  const rootRef = useRef<HTMLDivElement>(null);
  const [store] = useState(() => {
    const s = createDesignerStore(bindHostSources(report, data));
    s.getState().setPreviewMode(true);
    return s;
  });
  const dataRef = useRef(data);
  dataRef.current = data;

  // Reload when `report` or `data` changes after mount (previewMode stays on, so Canvas re-paginates).
  const loaded = useRef({ report, data });
  useEffect(() => {
    if (loaded.current.report === report && loaded.current.data === data) return;
    loaded.current = { report, data };
    store.getState().loadReport(bindHostSources(report, data));
  }, [store, report, data]);
  const host = useMemo<HostConfig>(
    () => ({ embedded: true, resolveHostData: async (key) => dataRef.current[key] ?? [] }),
    [],
  );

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
