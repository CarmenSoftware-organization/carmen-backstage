/**
 * @file DataSourcePanel.tsx
 * @description "Data" dock tab. Standalone: JSON / API / database sources.
 * When the host app supplies `dataSources`, the add form becomes a list of
 * those sources and nothing talks to the backend.
 */
import { toast } from "sonner";
import { useCallback, useMemo, useState, type DragEvent } from "react";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { testConnection, discoverFields } from "../../../services/api";
import { useT } from "../../i18n";
import { useHost } from "../../host";
import { BU_PARAM_KEYS, PARAM_PREFIX } from "../../../engine/params";
import { Icon } from "../icons";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";
import { DataPreviewDialog, type PreviewRows } from "./DataPreviewDialog";
import { loadSourceRows } from "../../../core/reportCore";
import "../PropertyPanel/PropertyPanel.css";

type SourceKind = "json" | "api" | "database";

const newId = () => crypto.randomUUID?.() || Date.now().toString();

const mutedLine = { fontSize: 10, color: "var(--c-text-muted)", marginTop: 2 };
const resultStyle = (ok: boolean) => ({
  fontSize: 11, padding: "4px 8px", borderRadius: 3, marginTop: 4,
  background: ok ? "var(--c-success-bg)" : "var(--c-danger-bg)",
  color: ok ? "var(--c-success-text)" : "var(--c-danger-text)",
});
const rowStyle = { display: "flex", gap: 4 };
const flex1 = { flex: 1 };
const hostBtnStyle = { display: "block", width: "100%", textAlign: "left" as const, marginBottom: 4 };

/** Dropping a tag on an element binds it as `text` (e.g. `{field}` or `[BU.Logo]`). */
const onTagDrag = (e: DragEvent, text: string) => e.dataTransfer?.setData("text/plain", text);

export function DataSourcePanel() {
  const t = useT();
  const host = useHost();
  const storeApi = useDesignerStoreApi();
  const allSources = useDesignerStore((s) => s.report.dataSources);
  const mainSource = allSources.find((d) => d.role === "main");
  const dataSources = allSources.filter((d) => d.role !== "main");

  // Host-supplied sources replace the whole add form (and the /api/* calls behind it).
  const hostSources = host.dataSources;
  const hostMode = hostSources !== undefined;
  // Embedded without host sources: JSON only, the backend is not available.
  const kinds: readonly SourceKind[] = host.embedded && !hostMode ? ["json"] : ["json", "api", "database"];

  const [name, setName] = useState("");
  const [kind, setKind] = useState<SourceKind>("json");
  const [jsonText, setJsonText] = useState("");
  const [url, setUrl] = useState("");
  const [method, setMethod] = useState<"GET" | "POST">("GET");
  const [connStr, setConnStr] = useState("");
  const [sql, setSql] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  /** Parse the pasted JSON (object or array) and register it with fields typed from the first row. */
  const addJson = () => {
    if (!name.trim()) return;
    let rows: any[];  
    try {
      const parsed = JSON.parse(jsonText);
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      toast.error(t.props.invalidJson);
      return;
    }
    const first = rows[0] || {};
    const fields = Object.keys(first).map((key) => ({
      name: key,
      type: (typeof first[key] === "number" ? "number"
        : typeof first[key] === "boolean" ? "boolean"
        : "string") as "number" | "boolean" | "string",
    }));
    storeApi.getState().addDataSource({ id: newId(), name, type: "json", data: rows, fields });
    setName("");
    setJsonText("");
  };

  /** Fill in fields/sample rows of a source once the backend answers; silent when it can't. */
  const fillFromBackend = async (id: string, req: Parameters<typeof discoverFields>[0]) => {
    try {
      const found = await discoverFields(req);
      if (found.fields.length > 0) {
        const s = storeApi.getState();
        if (s.report.dataSources.some((d) => d.id === id)) {
          s.updateDataSource(id, {
            fields: found.fields.map((f) => ({ name: f.name, type: f.type as never })),
            data: found.sampleData,
          });
        }
      }
    } catch {
      // No backend: the source simply keeps empty fields.
    }
  };

  const addApi = async () => {
    if (!name.trim() || !url.trim()) return;
    const id = newId();
    const u = url;
    const m = method;
    storeApi.getState().addDataSource({ id, name, type: "api", url: u, method: m, headers: { "Content-Type": "application/json" }, fields: [] });
    const req = { type: "api" as const, url: u, method: m };
    setName("");
    setUrl("");
    await fillFromBackend(id, req);
  };

  const addDatabase = async () => {
    if (!name.trim() || !connStr.trim() || !sql.trim()) return;
    const id = newId();
    const cs = connStr;
    const q = sql;
    storeApi.getState().addDataSource({ id, name, type: "database", connectionString: cs, query: q, fields: [] });
    const req = { type: "database" as const, connectionString: cs, query: q };
    setName("");
    setConnStr("");
    setSql("");
    await fillFromBackend(id, req);
  };

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      let outcome: { success: boolean; message: string };
      if (kind === "api") outcome = await testConnection({ type: "api", url, method });
      else if (kind === "database") outcome = await testConnection({ type: "database", connectionString: connStr, query: sql });
      else outcome = { success: true, message: t.props.jsonNoTest };
      setTestResult({ success: outcome.success, message: outcome.message });
    } catch (err) {
      setTestResult({ success: false, message: (err as Error).message || t.props.connectionFailed });
    } finally {
      setTesting(false);
    }
  };

  /** Register a host-supplied source: no data is stored, rows are resolved at preview time. */
  const addHostSource = (key: string, hostName: string, fields: NonNullable<typeof hostSources>[number]["fields"]) => {
    const s = storeApi.getState();
    if (s.report.dataSources.some((d) => d.id === key)) return;
    s.addDataSource({ id: key, name: hostName, type: "host", fields: fields.map((f) => ({ ...f })) });
  };

  const [datasetPick, setDatasetPick] = useState("");
  const addDataset = () => {
    const opt = host.datasetOptions?.find((o) => o.id === datasetPick);
    if (!opt) return;
    storeApi.getState().addDataSource({ id: newId(), name: opt.name, type: "dataset", datasetTemplateId: opt.id, fields: [] });
    setDatasetPick("");
  };
  const datasetIds = new Set(allSources.filter((d) => d.type === "dataset").map((d) => d.id));

  // One dialog for the whole panel. A source is held by id so one edited meanwhile shows its
  // latest shape; the parameter and business-unit lists are Name/Value rows of previewParameters.
  type PreviewTarget = { kind: "source"; id: string } | { kind: "params" } | { kind: "bu" };
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const previewSource = preview?.kind === "source" ? allSources.find((d) => d.id === preview.id) : undefined;
  const { resolveHostData, previewParameters } = host;
  const loadPreviewSource = useCallback(
    () => (previewSource ? loadSourceRows(previewSource, { hostData: resolveHostData }) : Promise.resolve([])),
    [previewSource, resolveHostData],
  );
  const nameValueRows = useCallback(
    (names: readonly string[], key: (n: string) => string, label: (n: string) => string): PreviewRows =>
      names.map((n) => ({ [t.props.name]: label(n), [t.props.previewDataValue]: previewParameters?.[key(n)] ?? "" })),
    [previewParameters, t],
  );
  const paramRows = useMemo(
    () => nameValueRows(host.parameterNames ?? [], (n) => `${PARAM_PREFIX}${n}`, (n) => n),
    [nameValueRows, host.parameterNames],
  );
  const buRows = useMemo(() => nameValueRows(BU_PARAM_KEYS, (k) => k, (k) => k.replace(/^BU\./, "")), [nameValueRows]);
  const closePreview = (o: boolean) => !o && setPreview(null);
  const nameValueColumns = [t.props.name, t.props.previewDataValue];

  /** "Preview data" button; `label` names what it opens for screen readers. */
  const previewBtn = (label: string, target: PreviewTarget) => (
    <button type="button" className="ds-preview-btn" title={t.props.previewData} aria-label={`${t.props.previewData}: ${label}`}
      onClick={() => setPreview(target)}>
      <Icon name="table" size={13} />
      <span>{t.props.previewData}</span>
    </button>
  );

  const kindLabel = (k: SourceKind) => (k === "json" ? "JSON" : k === "api" ? "API" : t.props.database);

  const renderSource = (ds: (typeof allSources)[number], isMain = false) => (
      <div key={ds.id} className="data-source-item">
        <div className="ds-header">
          <span className="ds-name">{ds.name}</span>
          <span className="ds-type-badge">{ds.type === "host" ? t.props.host : ds.type}</span>
          {previewBtn(ds.name, { kind: "source", id: ds.id })}
          {!isMain && <button className="ds-remove" onClick={() => storeApi.getState().removeDataSource(ds.id)}>×</button>}
        </div>
        <div className="ds-fields">
          {ds.fields.map((f) => (
            <span key={f.name} className="ds-field-tag" draggable="true" onDragStart={(e) => onTagDrag(e, `{${f.name}}`)}>
              {f.name}
            </span>
          ))}
        </div>
        {ds.type === "api" && ds.url && <div style={mutedLine}>{ds.method || "GET"} {ds.url}</div>}
        {ds.type === "database" && ds.connectionString && (
          <div style={mutedLine}>DB: {ds.connectionString.substring(0, 30)}...</div>
        )}
        {ds.data && ds.data.length > 0 && (
          <div className="ds-preview">
            <div className="ds-preview-label">{t.props.previewRows(ds.data.length)}</div>
            <div className="ds-preview-table">
              <table>
                <thead>
                  <tr>{ds.fields.slice(0, 5).map((f) => <th key={f.name}>{f.name}</th>)}</tr>
                </thead>
                <tbody>
                  {ds.data.slice(0, 3).map((row, i) => (
                    <tr key={i}>
                      {ds.fields.slice(0, 5).map((f) => <td key={f.name}>{String(row[f.name] ?? "")}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
  );

  return (
    <div className="prop-sections">
      {host.embedded && (
        <>
          <PropSection title={t.props.parameters}>
            {(host.parameterNames ?? []).length > 0 && (
              <div className="ds-section-actions">{previewBtn(t.props.parameters, { kind: "params" })}</div>
            )}
            {(host.parameterNames ?? []).length === 0 && <div style={mutedLine}>{t.props.noParameters}</div>}
            <div className="ds-fields">
              {(host.parameterNames ?? []).map((n) => (
                <span key={n} className="ds-field-tag" draggable="true"
                  onDragStart={(e) => onTagDrag(e, `[${PARAM_PREFIX}${n}]`)}>
                  {n}
                </span>
              ))}
            </div>
          </PropSection>
          <PropSection title={t.props.businessUnit}>
            <div className="ds-section-actions">{previewBtn(t.props.businessUnit, { kind: "bu" })}</div>
            <div className="ds-fields">
              {BU_PARAM_KEYS.map((k) => (
                <span key={k} className="ds-field-tag" draggable="true" onDragStart={(e) => onTagDrag(e, `[${k}]`)}>
                  {k.replace(/^BU\./, "")}
                </span>
              ))}
            </div>
          </PropSection>
        </>
      )}
      {mainSource && (
        <PropSection title={t.props.mainData(host.mainSourceName?.trim() || mainSource.name)}>
          <div style={mutedLine}>{t.props.mainDataHint}</div>
          {renderSource(mainSource, true)}
        </PropSection>
      )}
      <PropSection title={t.props.dataSource}>
        {dataSources.length === 0 && !mainSource && (
          <div className="ds-empty">
            <Icon name="database" size={28} strokeWidth={1.5} />
            <div className="ds-empty-title">{t.props.noDataSources}</div>
            <div className="ds-empty-hint">{t.props.noDataSourcesHint}</div>
          </div>
        )}
        {dataSources.map((ds) => renderSource(ds))}
      </PropSection>

      {host.embedded && host.datasetOptions && (
        <PropSection title={t.props.addDatasetSource}>
          {host.datasetOptions.length === 0 ? (
            <div style={mutedLine}>{t.props.noDatasetOptions}</div>
          ) : (
            <div style={rowStyle}>
              <select className="prop-select" style={flex1} value={datasetPick} onChange={(e) => setDatasetPick(e.target.value)}>
                <option value="">{t.props.datasetPick}</option>
                {(host.datasetOptions ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              <button className="prop-btn primary" disabled={!datasetPick} onClick={addDataset}>{t.props.add}</button>
            </div>
          )}
          <div style={mutedLine}>{t.props.datasetHint}</div>
        </PropSection>
      )}

      {hostMode ? (
        <PropSection title={t.props.addDataSource}>
          {hostSources.length === 0 && <div style={mutedLine}>{t.props.noDataSources}</div>}
          {hostSources.filter((hs) => !datasetIds.has(hs.key)).filter((hs) => !(mainSource && host.mainSourceName && hs.key.toLowerCase() === host.mainSourceName.trim().toLowerCase())).map((hs) => {
            const added = allSources.some((d) => d.id === hs.key);
            return (
              <button key={hs.key} className="prop-btn" style={hostBtnStyle} disabled={added}
                onClick={() => addHostSource(hs.key, hs.name, hs.fields)}>
                {hs.name}
              </button>
            );
          })}
        </PropSection>
      ) : (
        <PropSection title={t.props.addDataSource}>
          <PropRow label={t.props.name}>
            <input type="text" className="prop-input" value={name} placeholder={t.props.dsNamePlaceholder}
              onChange={(e) => setName(e.target.value)} />
          </PropRow>
          <PropRow label={t.props.type}>
            <div className="prop-toggle-group">
              {kinds.map((k) => (
                <button key={k} className={`toggle-btn ${kind === k ? "active" : ""}`}
                  onClick={() => { setKind(k); setTestResult(null); }}>
                  {kindLabel(k)}
                </button>
              ))}
            </div>
          </PropRow>

          {kind === "json" && (
            <>
              <PropRow label={t.props.jsonData}>
                <textarea className="prop-textarea" rows={5} value={jsonText} placeholder={t.props.jsonPlaceholder}
                  onChange={(e) => setJsonText(e.target.value)} />
              </PropRow>
              <button className="prop-btn primary" onClick={addJson}>{t.props.addJsonSource}</button>
            </>
          )}

          {kind === "api" && (
            <>
              <PropRow label="URL">
                <input type="text" className="prop-input" value={url} placeholder="https://api.example.com/data"
                  onChange={(e) => setUrl(e.target.value)} />
              </PropRow>
              <PropRow label={t.props.method}>
                <div className="prop-toggle-group">
                  <button className={`toggle-btn ${method === "GET" ? "active" : ""}`} onClick={() => setMethod("GET")}>GET</button>
                  <button className={`toggle-btn ${method === "POST" ? "active" : ""}`} onClick={() => setMethod("POST")}>POST</button>
                </div>
              </PropRow>
              <div style={rowStyle}>
                <button className="prop-btn primary" style={flex1} onClick={addApi}>{t.props.add}</button>
                <button className="prop-btn" disabled={testing} onClick={runTest}>
                  {testing ? t.props.testing : t.props.testConnection}
                </button>
              </div>
            </>
          )}

          {kind === "database" && (
            <>
              <PropRow label={t.props.connectionString}>
                <input type="text" className="prop-input" value={connStr} placeholder="mysql://user:pass@host:3306/dbname"
                  onChange={(e) => setConnStr(e.target.value)} />
              </PropRow>
              <PropRow label={t.props.sqlQuery}>
                <textarea className="prop-textarea" rows={3} value={sql} placeholder="SELECT * FROM users WHERE age > :minAge"
                  onChange={(e) => setSql(e.target.value)} />
              </PropRow>
              <div style={rowStyle}>
                <button className="prop-btn primary" style={flex1} onClick={addDatabase}>{t.props.add}</button>
                <button className="prop-btn" disabled={testing} onClick={runTest}>
                  {testing ? t.props.testing : t.props.testConnection}
                </button>
              </div>
            </>
          )}

          {testResult && (
            <div style={resultStyle(testResult.success)}>
              {testResult.success ? "✓" : "✗"} {testResult.message}
            </div>
          )}
        </PropSection>
      )}
      {previewSource && (
        <DataPreviewDialog open onOpenChange={closePreview} title={t.props.previewDataTitle(previewSource.name)}
          columns={previewSource.fields.map((f) => f.name)} rows={loadPreviewSource} />
      )}
      {preview?.kind === "params" && (
        <DataPreviewDialog open onOpenChange={closePreview} title={t.props.previewDataTitle(t.props.parameters)}
          columns={nameValueColumns} rows={paramRows} />
      )}
      {preview?.kind === "bu" && (
        <DataPreviewDialog open onOpenChange={closePreview} title={t.props.previewDataTitle(t.props.businessUnit)}
          columns={nameValueColumns} rows={buRows} />
      )}
    </div>
  );
}
