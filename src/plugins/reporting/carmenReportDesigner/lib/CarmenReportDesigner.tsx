/**
 * Public embeddable designer. Owns one store per instance, the host config and the locale.
 * Providers nest Host -> Locale -> DesignerStore inside the `.rd-root` element.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { configureAssets } from "../core/reportCore";
import { ensureFontFaces } from "./fontFaces";
import { syncPages } from "../utils/reportPages";
import type { Locale } from "../i18n/locale";
import type { Report } from "../types";
import type { ReportParams } from "../engine/params";
import { Designer } from "./components/Designer/Designer";
import { HostProvider, stripHost, type HostConfig, type HostDataSource } from "./host";
import { LocaleProvider } from "./i18n";
import { RootRefContext } from "./root";
import { DesignerStoreProvider, createDesignerStore } from "./store";
import "../index.css";

export interface CarmenReportDesignerProps {
  /** Initial report only: later changes are ignored; remount with `key` to load another. */
  report?: Report;
  onSave?: (r: Report) => void;
  /** Adds a Cancel button beside Save: the host throws the edits away and closes the designer. */
  onCancel?: () => void;
  /** Fires with host rows stripped whenever the report changes. */
  onChange?: (r: Report) => void;
  dataSources?: HostDataSource[];
  /** Controlled locale. Omit to let the designer keep its own (the ribbon then shows a language toggle). */
  locale?: Locale;
  /** Where `fonts/sarabun/` (the Sarabun TTFs the PDF embeds) is served from. */
  assetBaseUrl: string;
  className?: string;
  /** Dev playground only: keep reports in localStorage and use `/api/*`. Hosts leave this off (embedded). */
  standalone?: boolean;
  /** List templates: the template's `source_name`. On open the designer marks the matching source `role="main"` (name, then id, then first source), or adds one when there is none. */
  mainSourceName?: string;
  /** Other list templates the user can add as dataset sources (embedded hosts only). */
  datasetOptions?: { id: string; name: string }[];
  /** Designer-format templates a subreport element can point at (embedded hosts only; exclude the template being edited). */
  loadSubreportOptions?: () => Promise<{ id: string; name: string }[]>;
  /** The child template of a subreport, parsed; null when it cannot be loaded. */
  loadSubreport?: (id: string) => Promise<Report | null>;
  /** FastReport templates the Check panel can attach converter notes from (embedded hosts only). */
  loadFrxSourceOptions?: () => Promise<{ id: string; name: string }[]>;
  loadFrxSource?: (id: string) => Promise<{ name: string; content: string; dialog?: string } | null>;
  /** Dialog control names (no prefix) offered in the Data panel as `[Param.<name>]` tags. */
  parameterNames?: string[];
  /** Preview-only parameter values by full key (`Param.DateFrom`, `BU.HotelName`). */
  previewParameters?: ReportParams;
}

export function CarmenReportDesigner(props: CarmenReportDesignerProps) {
  const { onSave, onCancel, onChange, dataSources, locale: localeProp, assetBaseUrl, className, standalone = false, mainSourceName, datasetOptions, loadSubreportOptions, loadSubreport, loadFrxSourceOptions, loadFrxSource, parameterNames, previewParameters } = props;
  useState(() => { configureAssets(assetBaseUrl); ensureFontFaces(assetBaseUrl); });
  const [store] = useState(() => createDesignerStore(props.report));
  const [ownLocale, setOwnLocale] = useState<Locale>("th");
  const rootRef = useRef<HTMLDivElement>(null);

  // onChange: only when `report` identity changes; always calls the latest callback.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // Once per open: subscribe first (watching from the report as loaded), then mark the main source,
  // so the marked report reaches the host through one onChange. StrictMode's second run finds the
  // mark already set and does nothing, so there is no loop.
  const sourcesForMain = useRef(dataSources);
  const initialReport = useRef(store.getState().report);
  useEffect(() => {
    let prev = initialReport.current;
    const unsub = store.subscribe((s) => {
      if (s.report === prev) return;
      prev = s.report;
      onChangeRef.current?.(stripHost(syncPages(s.report)));
    });
    const main = mainSourceName?.trim();
    if (main) {
      const s = store.getState();
      const list = s.report.dataSources.filter((d) => d.type !== "dataset");
      if (!list.some((d) => d.role === "main")) {
        const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
        const hit = list.find((d) => eq(d.name, main)) ?? list.find((d) => eq(d.id, main)) ?? list[0];
        // The data band loops the main source when it is not bound to anything yet (same pass, once).
        const bindDataBand = (id: string) => {
          const db = s.report.bands.find((b) => b.type === "data");
          if (db && !db.dataSourceId) s.updateBand(db.id, { dataSourceId: id });
        };
        if (hit) {
          s.updateDataSource(hit.id, { role: "main" });
          bindDataBand(hit.id);
        } else {
          const fields = sourcesForMain.current?.find((d) => d.key === main)?.fields ?? [];
          s.addDataSource({ id: main, name: main, type: "json", role: "main", fields: fields.map((f) => ({ ...f })) });
          bindDataBand(main);
        }
      }
    }
    // A dataset source saved without fields takes them from the host source keyed by its id (once per
    // open; a source that already has fields is left alone, so StrictMode's second run does nothing).
    for (const ds of store.getState().report.dataSources) {
      if (ds.type !== "dataset" || ds.fields.length > 0) continue;
      const fields = sourcesForMain.current?.find((d) => d.key === ds.id)?.fields;
      if (fields?.length) store.getState().updateDataSource(ds.id, { fields: fields.map((f) => ({ ...f })) });
    }
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  const sourcesRef = useRef(dataSources);
  sourcesRef.current = dataSources;
  const host = useMemo<HostConfig>(
    () => ({
      embedded: !standalone,
      dataSources,
      onSave,
      onCancel,
      mainSourceName,
      datasetOptions,
      loadSubreportOptions,
      loadSubreport,
      loadFrxSourceOptions,
      loadFrxSource,
      parameterNames,
      previewParameters,
      resolveHostData: async (key) => {
        const list = sourcesRef.current;
        const sample = (list?.find((d) => d.key === key) ?? list?.find((d) => d.previewFor === key))?.sample;
        return (typeof sample === "function" ? await sample() : sample) ?? [];
      },
    }),
    [standalone, onSave, onCancel, dataSources, mainSourceName, datasetOptions, loadSubreportOptions, loadSubreport, loadFrxSourceOptions, loadFrxSource, parameterNames, previewParameters],
  );

  const locale = localeProp ?? ownLocale;
  return (
    <div ref={rootRef} className={`rd-root${className ? ` ${className}` : ""}`} data-locale={locale}>
      <RootRefContext.Provider value={rootRef}>
        <HostProvider value={host}>
          <LocaleProvider locale={locale} onLocaleChange={localeProp === undefined ? setOwnLocale : undefined}>
            <DesignerStoreProvider store={store}>
              <Designer />
            </DesignerStoreProvider>
          </LocaleProvider>
        </HostProvider>
      </RootRefContext.Provider>
    </div>
  );
}
