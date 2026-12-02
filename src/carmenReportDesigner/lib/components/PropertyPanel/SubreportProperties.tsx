/**
 * Subreport element: which template it prints, the master/child fields that pair a parent row with
 * the child's rows, and the parameters it passes. The child's fields come from its main source
 * (role="main", else the data band's source, else the first one).
 */
import { useEffect, useState } from "react";
import type { Report, ReportElement, SubreportElement } from "../../../types";
import { useT } from "../../i18n";
import { useDesignerStore } from "../../store";
import { useHost } from "../../host";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";

export interface SubreportPropertiesProps {
  element: SubreportElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

type Options = { id: string; name: string }[] | "loading" | "failed";

/** Same rule as the designer's detail bands and the engine: main role, else the data band's source, else the first. */
export function mainSourceOf(report: Report) {
  const dataBand = report.bands.find((b) => b.type === "data");
  return (
    report.dataSources.find((d) => d.role === "main") ??
    report.dataSources.find((d) => d.id === dataBand?.dataSourceId) ??
    report.dataSources[0]
  );
}

const alertStyle = {
  fontSize: 11, padding: "4px 8px", borderRadius: 3, marginTop: 4,
  background: "var(--c-danger-bg)", color: "var(--c-danger-text)",
};
const rowStyle = { display: "flex", gap: 4, marginBottom: 4 };

function ParamRows({ element, onUpdate }: SubreportPropertiesProps) {
  const t = useT();
  const [rows, setRows] = useState<[string, string][]>(() => Object.entries(element.parameters ?? {}));
  const commit = (next: [string, string][]) => {
    setRows(next);
    const entries = new Map<string, string>();
    for (const [n, v] of next) if (n.trim() && !entries.has(n.trim())) entries.set(n.trim(), v);
    onUpdate(element.id, {
      parameters: entries.size ? Object.fromEntries(entries) : undefined,
    } as Partial<ReportElement>);
  };
  return (
    <PropSection title={t.props.parameters}>
      {rows.map(([name, expr], i) => (
        <div key={i} style={rowStyle}>
          <input type="text" className="prop-input" style={{ flex: 1 }} value={name} placeholder={t.props.subreportParamName}
            aria-label={t.props.subreportParamName}
            onChange={(e) => commit(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} />
          <input type="text" className="prop-input" style={{ flex: 2 }} value={expr} placeholder={t.props.subreportParamExpr}
            aria-label={t.props.subreportParamExpr} spellCheck={false}
            onChange={(e) => commit(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} />
          <button type="button" className="prop-btn" title={t.props.subreportRemoveParam} aria-label={t.props.subreportRemoveParam}
            onClick={() => commit(rows.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button type="button" className="prop-btn" onClick={() => setRows([...rows, ["", ""]])}>{t.props.subreportAddParam}</button>
    </PropSection>
  );
}

export function SubreportProperties({ element, onUpdate }: SubreportPropertiesProps) {
  const t = useT();
  const host = useHost();
  const report = useDesignerStore((s) => s.report);
  const set = (patch: Partial<SubreportElement>) => onUpdate(element.id, patch as Partial<ReportElement>);

  const { loadSubreportOptions, loadSubreport } = host;
  const [options, setOptions] = useState<Options>("loading");
  useEffect(() => {
    if (!loadSubreportOptions) return;
    let live = true;
    loadSubreportOptions().then((o) => live && setOptions(o), () => live && setOptions("failed"));
    return () => { live = false; };
    // Once per panel mount, as the brief asks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [child, setChild] = useState<Report | null>(null);
  const reportId = element.reportId;
  useEffect(() => {
    setChild(null);
    if (!reportId || !loadSubreport) return;
    let live = true;
    loadSubreport(reportId).then((r) => live && setChild(r), () => live && setChild(null));
    return () => { live = false; };
  }, [reportId, loadSubreport]);

  const masterFields = mainSourceOf(report)?.fields;
  const childFields = child ? mainSourceOf(child)?.fields : undefined;
  const fieldSelect = (value: string | undefined, fields: { name: string }[] | undefined, key: "masterField" | "childField") => (
    <select className="prop-select" value={value || ""} onChange={(e) => set({ [key]: e.target.value || undefined })}>
      <option value="">{t.props.pickField}</option>
      {value && !(fields ?? []).some((f) => f.name === value) && <option value={value}>{value}</option>}
      {(fields ?? []).map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
    </select>
  );

  const pick = (id: string) => {
    if (!id) return set({ reportId: undefined, reportPath: undefined, masterField: undefined, childField: undefined });
    const name = Array.isArray(options) ? options.find((o) => o.id === id)?.name : undefined;
    set({ reportId: id, reportPath: name ?? id, childField: undefined });
  };

  const missing = !!reportId && (!element.masterField || !element.childField);

  return (
    <>
      <PropSection title={t.elementTypes.subreport}>
        <PropRow label={t.props.subreportReport}>
          {loadSubreportOptions ? (
            <select className="prop-select" value={reportId || ""} onChange={(e) => pick(e.target.value)}>
              <option value="">{options === "loading" ? t.props.subreportLoading : options === "failed" ? t.props.subreportLoadFailed : t.props.subreportNone}</option>
              {reportId && !(Array.isArray(options) && options.some((o) => o.id === reportId)) && (
                <option value={reportId}>{element.reportPath || reportId}</option>
              )}
              {Array.isArray(options) && options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          ) : (
            <span className="prop-hint" title={t.props.subreportHostOnly}>
              {element.reportPath || element.reportId || "-"} ({t.props.subreportHostOnly})
            </span>
          )}
        </PropRow>
        <PropRow label={t.props.masterField}>{fieldSelect(element.masterField, masterFields, "masterField")}</PropRow>
        <PropRow label={t.props.childField}>{fieldSelect(element.childField, childFields, "childField")}</PropRow>
        {missing && <div role="alert" style={alertStyle}>{t.props.subreportNeedFields}</div>}
      </PropSection>
      <ParamRows key={element.id} element={element} onUpdate={onUpdate} />
    </>
  );
}
