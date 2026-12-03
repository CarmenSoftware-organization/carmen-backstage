/**
 * The three selects that bind a detail band to a dataset source: Source, Master field (a field of
 * the source of the data band above it) and Child field (a field of the chosen dataset). Rendered inline in the band
 * list, so a freshly added empty detail band can be configured without selecting an element in it.
 */
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import type { Band } from "../../../types";
import { PropRow } from "./PropRow";

export function DetailBandBinding({ band }: { band: Band }) {
  const t = useT();
  const storeApi = useDesignerStoreApi();
  const report = useDesignerStore((s) => s.report);
  const patch = (p: Partial<Band>) => storeApi.getState().updateBand(band.id, p);

  const datasets = report.dataSources.filter((d) => d.type === "dataset");
  // The master is the data band this detail band prints under: the nearest one above it.
  const at = report.bands.findIndex((b) => b.id === band.id);
  let dataBand: Band | undefined;
  for (let i = at - 1; i >= 0 && !dataBand; i--) if (report.bands[i].type === "data") dataBand = report.bands[i];
  dataBand = dataBand ?? report.bands.find((b) => b.type === "data");
  const masterSrc =
    report.dataSources.find((d) => d.id === dataBand?.dataSourceId) ??
    report.dataSources.find((d) => d.role === "main");
  const childSrc = report.dataSources.find((d) => d.id === band.dataSourceId);
  const fieldSelect = (value: string | undefined, fields: { name: string }[] | undefined, key: "masterField" | "childField") => (
    <select className="prop-select" value={value || ""} onChange={(e) => patch({ [key]: e.target.value || undefined })}>
      <option value="">{t.props.pickField}</option>
      {value && !(fields ?? []).some((f) => f.name === value) && <option value={value}>{value}</option>}
      {(fields ?? []).map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
    </select>
  );
  return (
    <div style={{ flexBasis: "100%" }}>
      <PropRow label={t.props.detailSource}>
        <select className="prop-select" value={band.dataSourceId || ""}
          onChange={(e) => patch({ dataSourceId: e.target.value || undefined, childField: undefined })}>
          <option value="">{t.props.detailSourceNone}</option>
          {datasets.map((ds) => <option key={ds.id} value={ds.id}>{ds.name}</option>)}
        </select>
      </PropRow>
      <PropRow label={t.props.masterField}>{fieldSelect(band.masterField, masterSrc?.fields, "masterField")}</PropRow>
      <PropRow label={t.props.childField}>{fieldSelect(band.childField, childSrc?.fields, "childField")}</PropRow>
    </div>
  );
}
