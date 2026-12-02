/**
 * Check panel: static expression problems (errors, warnings) from `validateReport`
 * plus the converter's review notes. Element rows jump to the element; band and
 * report rows are informational. A note whose target is gone is still listed and
 * can be ticked as reviewed, but not clicked.
 */
import { useMemo } from "react";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import { listPages } from "../../../utils/reportPages";
import type { Problem } from "../../../utils/validateReport";
import type { Report, ReviewNote } from "../../../types";
import "../ValidatePanel/ValidatePanel.css";

/** Which design page holds the element (a band lists its id). */
function pageOfElement(report: Report, id: string): string | undefined {
  return listPages(report).find((p) => p.bands.some((b) => b.elements.includes(id)))?.id;
}

function isNoteDeleted(report: Report, note: ReviewNote): boolean {
  const target = note.target;
  if (!target) return false;
  if (target.kind === "element") {
    const el = report.elements[target.id];
    return !el || (target.name !== undefined && el.name !== target.name);
  }
  return !listPages(report).some((p) => p.bands.some((b) => b.id === target.id));
}

export function ValidatePanel({ problems }: { problems: Problem[] }) {
  const t = useT();
  const api = useDesignerStoreApi();
  const report = useDesignerStore((s) => s.report);
  const notes = report.reviewNotes ?? [];

  const errors = useMemo(() => problems.filter((p) => p.level === "error"), [problems]);
  const warnings = useMemo(() => problems.filter((p) => p.level === "warning"), [problems]);

  const bandLabel = (id: string): string => {
    const band = listPages(report)
      .flatMap((p) => p.bands)
      .find((b) => b.id === id);
    return band ? (t.bands[band.type] ?? band.type) : t.check.report;
  };

  const targetLabel = (target: Problem["target"]): string => {
    if (!target) return t.check.report;
    if (target.kind === "element") {
      const el = report.elements[target.id];
      return el?.name || el?.type || target.id;
    }
    return bandLabel(target.id);
  };

  const jump = (id: string) => {
    const s = api.getState();
    const pageId = pageOfElement(s.report, id);
    if (!pageId) return;
    s.switchPage(pageId);
    s.selectElement(id);
  };

  const message = (p: Problem): string => t.check[p.code](p.detail);

  const renderProblem = (p: Problem, i: number) => {
    const clickable = p.target?.kind === "element" && !!report.elements[p.target.id];
    const body = (
      <>
        <span className="check-target">{targetLabel(p.target)}</span>
        <span className="check-where">{p.where}</span>
        <span className="check-msg">{message(p)}</span>
      </>
    );
    return (
      <li key={`${p.code}-${i}`} className={`check-row check-${p.level}`}>
        {clickable ? (
          <button type="button" className="check-row-main" onClick={() => jump(p.target!.id)}>
            {body}
          </button>
        ) : (
          <div className="check-row-main">{body}</div>
        )}
      </li>
    );
  };

  const renderNote = (n: ReviewNote) => {
    const deleted = isNoteDeleted(report, n);
    const clickable = !deleted && n.target?.kind === "element";
    const label = n.target ? n.target.name || targetLabel(n.target) : t.check.report;
    const body = (
      <>
        <span className="check-target">{label}</span>
        <span className="check-msg">{n.message}</span>
        {deleted ? <span className="check-deleted">{t.check.deleted}</span> : null}
      </>
    );
    return (
      <li key={n.id} className="check-row check-note">
        <div className="check-note-line">
          {clickable ? (
            <button type="button" className="check-row-main" onClick={() => jump(n.target!.id)}>
              {body}
            </button>
          ) : (
            <div className="check-row-main">{body}</div>
          )}
          <button type="button" className="check-reviewed" onClick={() => api.getState().dismissReviewNote(n.id)}>
            {t.check.reviewed}
          </button>
        </div>
        {n.original ? (
          <details className="check-original">
            <summary>{t.check.showOriginal}</summary>
            <pre>{n.original}</pre>
          </details>
        ) : null}
      </li>
    );
  };

  const section = (title: string, count: number, children: React.ReactNode) =>
    count === 0 ? null : (
      <section className="check-section">
        <h3 className="check-heading">
          {title} <span className="check-count">{count}</span>
        </h3>
        <ul className="check-list">{children}</ul>
      </section>
    );

  const empty = problems.length === 0 && notes.length === 0;

  return (
    <div className="check-panel">
      {empty ? <div className="check-empty">{t.check.empty}</div> : null}
      {section(t.check.errors, errors.length, errors.map(renderProblem))}
      {section(t.check.warnings, warnings.length, warnings.map(renderProblem))}
      {section(t.check.notes, notes.length, notes.map(renderNote))}
    </div>
  );
}
