import { createContext, useContext, type ReactNode } from "react";
import type { DataField, Report } from "../types";
import type { ReportParams } from "../engine/params";

export interface HostDataSource {
  key: string;
  name: string;
  fields: DataField[];
  sample: Record<string, unknown>[] | (() => Promise<Record<string, unknown>[]>);
  /** Id of a template source (one with no embedded rows) that previews with this source's `sample`. */
  previewFor?: string;
}

export interface HostConfig {
  embedded: boolean;
  dataSources?: HostDataSource[];
  /** Embedded hosts close the designer on save, so the Save button reads "Save & close". */
  onSave?: (r: Report) => void;
  /** Shown as a Cancel button beside Save; the host discards the edits and closes. */
  onCancel?: () => void;
  resolveHostData: (key: string) => Promise<Record<string, unknown>[]>;
  /** The list template's `source_name`: shown as the "Main data" section, one name for the main source. */
  mainSourceName?: string;
  /** List templates other than this one, offered as dataset sources in the Data panel. */
  datasetOptions?: { id: string; name: string }[];
  /** Designer-format templates a subreport can point at (the host leaves out the template being edited). */
  loadSubreportOptions?: () => Promise<{ id: string; name: string }[]>;
  /** The child template of a subreport, parsed; null when it cannot be loaded. */
  loadSubreport?: (id: string) => Promise<Report | null>;
  /** FastReport templates whose converter notes can be attached to this report (embedded hosts only). */
  loadFrxSourceOptions?: () => Promise<{ id: string; name: string }[]>;
  /** One FRX template's text (and dialog XML); null when it cannot be loaded. */
  loadFrxSource?: (id: string) => Promise<{ name: string; content: string; dialog?: string } | null>;
  /** Dialog control names (no `Param.` prefix) offered as draggable tags in the Data panel. */
  parameterNames?: string[];
  /** Preview-only values keyed by full name (`Param.DateFrom`, `BU.HotelName`). */
  previewParameters?: ReportParams;
}

const DEFAULT_HOST: HostConfig = { embedded: false, resolveHostData: async () => [] };

const HostContext = createContext<HostConfig>(DEFAULT_HOST);

export function HostProvider({ value, children }: { value: HostConfig; children: ReactNode }) {
  return <HostContext.Provider value={value}>{children}</HostContext.Provider>;
}

export function useHost(): HostConfig {
  return useContext(HostContext);
}

/** Copy of `report` whose host data sources carry no `data` key (the host owns those rows). */
export function stripHost(report: Report): Report {
  return {
    ...report,
    dataSources: report.dataSources.map((ds) => {
      if (ds.type !== "host") return ds;
      const { data: _data, ...rest } = ds;
      return rest;
    }),
  };
}
