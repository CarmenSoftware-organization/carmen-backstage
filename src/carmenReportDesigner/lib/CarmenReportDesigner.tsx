/**
 * Public embeddable designer. Owns one store per instance, the host config and the locale.
 * Providers nest Host -> Locale -> DesignerStore inside the `.rd-root` element.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { configureAssets } from "../core/reportCore";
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
  /** Dialog control names (no prefix) offered in the Data panel as `[Param.<name>]` tags. */
  parameterNames?: string[];
  /** Preview-only parameter values by full key (`Param.DateFrom`, `BU.HotelName`). */
  previewParameters?: ReportParams;
}

export function CarmenReportDesigner(props: CarmenReportDesignerProps) {
  const { onSave, onCancel, onChange, dataSources, locale: localeProp, assetBaseUrl, className, standalone = false, parameterNames, previewParameters } = props;
  useState(() => configureAssets(assetBaseUrl));
  const [store] = useState(() => createDesignerStore(props.report));
  const [ownLocale, setOwnLocale] = useState<Locale>("th");
  const rootRef = useRef<HTMLDivElement>(null);

  // onChange: only when `report` identity changes; always calls the latest callback.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    let prev = store.getState().report;
    return store.subscribe((s) => {
      if (s.report === prev) return;
      prev = s.report;
      onChangeRef.current?.(stripHost(syncPages(s.report)));
    });
  }, [store]);

  const sourcesRef = useRef(dataSources);
  sourcesRef.current = dataSources;
  const host = useMemo<HostConfig>(
    () => ({
      embedded: !standalone,
      dataSources,
      onSave,
      onCancel,
      parameterNames,
      previewParameters,
      resolveHostData: async (key) => {
        const list = sourcesRef.current;
        const sample = (list?.find((d) => d.key === key) ?? list?.find((d) => d.previewFor === key))?.sample;
        return (typeof sample === "function" ? await sample() : sample) ?? [];
      },
    }),
    [onSave, onCancel, dataSources, parameterNames, previewParameters],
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
