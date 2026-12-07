/**
 * Band print rules in the property panel: print-if, row filter, sort and
 * keep-together. Sort strings follow the engine's grammar: `field`, `-field`,
 * `=formula`, `-=formula` (a leading `-` means descending).
 */
import { useEffect, useRef, useState } from "react";
import { useDesignerStore } from "../../store";
import { useT } from "../../i18n";
import type { Band } from "../../../types";
import { PropRow } from "./PropRow";
import { PropSwitch } from "./PropSwitch";
import { TextEditorDialog } from "./TextEditorDialog";

interface SortRow {
  text: string;
  desc: boolean;
}

const parseSort = (list: string[] | undefined): SortRow[] =>
  (list ?? []).map((s) => (s.startsWith("-") ? { text: s.slice(1), desc: true } : { text: s, desc: false }));

const serializeSort = (rows: SortRow[]): string[] | undefined => {
  const out = rows.filter((r) => r.text.trim()).map((r) => (r.desc ? "-" : "") + r.text.trim());
  return out.length ? out : undefined;
};

type ExprKey = "printIf" | "filterExpression";

export function BandConditions({
  band,
  onPatch,
}: {
  band: Band;
  onPatch: (patch: Partial<Band>, discrete?: boolean) => void;
}) {
  const t = useT();
  const sources = useDesignerStore((s) => s.report.dataSources);
  const patch = onPatch;

  const [editing, setEditing] = useState<ExprKey | null>(null);
  const hasRows = band.type === "data"; // the engine sorts/filters only the data band (reportRenderer.ts sortAndFilterData callers)

  const source = band.dataSourceId
    ? sources.find((d) => d.id === band.dataSourceId)
    : sources.find((d) => d.role === "main");
  const fieldNames = source?.fields?.map((f) => f.name) ?? [];
  const listId = `band-sort-fields-${band.id}`;

  // Local draft so an empty row survives mid-edit; empties are dropped on write only.
  const [rows, setRows] = useState<SortRow[]>(() => parseSort(band.sortExpressions));
  const lastWritten = useRef(JSON.stringify(band.sortExpressions ?? null));
  useEffect(() => {
    const incoming = JSON.stringify(band.sortExpressions ?? null);
    if (incoming !== lastWritten.current) {
      lastWritten.current = incoming;
      setRows(parseSort(band.sortExpressions));
    }
  }, [band.sortExpressions]);

  const commitRows = (next: SortRow[], discrete = true) => {
    setRows(next);
    const out = serializeSort(next);
    lastWritten.current = JSON.stringify(out ?? null);
    patch({ sortExpressions: out }, discrete);
  };
  const setRow = (i: number, p: Partial<SortRow>) =>
    commitRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)), !("text" in p));
  const move = (i: number, d: -1 | 1) => {
    const next = rows.slice();
    [next[i], next[i + d]] = [next[i + d], next[i]];
    commitRows(next);
  };

  const exprRow = (key: ExprKey, label: string, placeholder: string) => (
    <PropRow label={label}>
      <input type="text" className="prop-input" value={band[key] ?? ""} placeholder={placeholder}
        onChange={(e) => patch({ [key]: e.target.value || undefined })} />
      <button type="button" className="band-sort-btn" style={{ width: "auto", padding: "0 6px" }}
        onClick={() => setEditing(key)}>
        {t.props.editExpression}
      </button>
    </PropRow>
  );

  return (
    <>
      {exprRow("printIf", t.props.printIf, t.props.printIfPlaceholder)}
      {hasRows && exprRow("filterExpression", t.props.filter, t.props.filterPlaceholder)}
      {hasRows && (
        <>
          <PropRow label={t.props.sort}>
            <button type="button" className="band-sort-btn" style={{ width: "auto", padding: "0 6px" }}
              onClick={() => setRows([...rows, { text: "", desc: false }])}>
              + {t.props.addSort}
            </button>
          </PropRow>
          {/* Rows sit full width under the label: beside it, four 22px buttons left the field ~20px wide. */}
          <div className="band-sort-list">
            <datalist id={listId}>
              {fieldNames.map((n) => <option key={n} value={n} />)}
            </datalist>
            {rows.map((r, i) => (
              <div key={i} className="band-sort-row">
                <input type="text" className="prop-input" list={listId} value={r.text}
                  placeholder={t.props.sortField}
                  onChange={(e) => setRow(i, { text: e.target.value })} />
                <button type="button" className="band-sort-btn"
                  aria-label={r.desc ? t.props.descending : t.props.ascending}
                  title={r.desc ? t.props.descending : t.props.ascending}
                  onClick={() => setRow(i, { desc: !r.desc })}>
                  {r.desc ? "↓" : "↑"}
                </button>
                <button type="button" className="band-sort-btn" aria-label={t.props.moveUp}
                  title={t.props.moveUp} disabled={i === 0} onClick={() => move(i, -1)}>▲</button>
                <button type="button" className="band-sort-btn" aria-label={t.props.moveDown}
                  title={t.props.moveDown} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>▼</button>
                <button type="button" className="band-sort-btn" aria-label={t.props.removeSort}
                  title={t.props.removeSort} onClick={() => commitRows(rows.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
          </div>
        </>
      )}
      <PropRow label={t.props.keepTogether}>
        <PropSwitch checked={band.keepTogether || false} onChange={(v) => patch({ keepTogether: v }, true)} />
      </PropRow>
      <PropRow label={t.props.canShrink}>
        <PropSwitch checked={band.canShrink === true} onChange={(v) => patch({ canShrink: v ? true : undefined }, true)} />
      </PropRow>
      {band.type === "reportFooter" && (
        <PropRow label={t.props.printOnBottom}>
          <PropSwitch checked={band.printOnBottom === true} onChange={(v) => patch({ printOnBottom: v ? true : undefined }, true)} />
        </PropRow>
      )}
      {band.type === "groupHeader" && (
        <PropRow label={t.props.keepGroupTogether}>
          <PropSwitch checked={band.keepGroupTogether === true} onChange={(v) => patch({ keepGroupTogether: v ? true : undefined }, true)} />
        </PropRow>
      )}
      {editing && (
        <TextEditorDialog open onOpenChange={(o) => { if (!o) setEditing(null); }}
          value={band[editing] ?? ""}
          onSave={(v) => patch({ [editing]: v || undefined }, true)} />
      )}
    </>
  );
}
