/**
 * Check panel: static expression problems (errors, warnings) from `validateReport`
 * plus the converter's review notes. Element rows jump to the element; band and
 * report rows are informational. A note whose target is gone is still listed and
 * can be ticked as reviewed, but not clicked.
 */
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import { useHost } from "../../host";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../../../components/ui/dialog";
import { ConfirmDialog } from "../../../../../../components/ui/confirm-dialog";
import { Button } from "../../../../../../components/ui/button";
import { Input } from "../../../../../../components/ui/input";
import { attachReviewNotes } from "../../../utils/attachReviewNotes";
import { FrxConvertError } from "../../../convert/frx/xmlReader";
import { listPages } from "../../../utils/reportPages";
import type { Problem } from "../../../utils/validateReport";
import type { Report, ReviewNote } from "../../../types";
import "./ValidatePanel.css";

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

type FrxOption = { id: string; name: string };

/** The FRX this report was probably converted from: same name once a trailing " v2" is dropped (case-insensitive). */
function guessFrxOption(reportName: string, options: FrxOption[]): string {
  const want = reportName.replace(/\s+v2\s*$/i, "").trim().toLowerCase();
  if (!want) return "";
  for (let i = 0; i < options.length; i++) if (options[i].name.trim().toLowerCase() === want) return options[i].id;
  return "";
}

export function ValidatePanel({ problems }: { problems: Problem[] }) {
  const t = useT();
  const host = useHost();
  const { loadFrxSourceOptions, loadFrxSource } = host;
  const canAttach = !!loadFrxSourceOptions && !!loadFrxSource;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [options, setOptions] = useState<FrxOption[] | "loading">("loading");
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const api = useDesignerStoreApi();
  const report = useDesignerStore((s) => s.report);
  const notes = report.reviewNotes ?? [];

  // Options load each time the picker opens; the pre-selection runs once they arrive.
  useEffect(() => {
    if (!pickerOpen || !loadFrxSourceOptions) return;
    let live = true;
    setOptions("loading");
    setFilter("");
    setPicked("");
    loadFrxSourceOptions().then(
      (o) => {
        if (!live) return;
        setOptions(o);
        setPicked(guessFrxOption(api.getState().report.name, o));
      },
      // The host reports its own load failure (toast); an empty list is all the picker needs.
      () => live && setOptions([]),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerOpen]);

  const doAttach = async () => {
    if (!loadFrxSource || !picked) return;
    setBusy(true);
    try {
      const src = await loadFrxSource(picked);
      if (!src) {
        toast.error(t.check.attachFailed);
        return;
      }
      const res = attachReviewNotes(api.getState().report, src, new Date().toISOString());
      api.getState().setReviewNotes(res.notes, res.source);
      toast.success(t.check.attachDone(res.notes.length));
      setPickerOpen(false);
    } catch (err) {
      if (err instanceof FrxConvertError) {
        toast.error(t.check.attachFailed + ": " + err.message);
      } else {
        if (process.env.NODE_ENV === "development") console.error("[ValidatePanel] attach failed", err);
        toast.error(t.check.attachFailed);
      }
    } finally {
      setBusy(false);
      setConfirmOpen(false);
    }
  };

  const onPickerOk = () => {
    if ((api.getState().report.reviewNotes ?? []).length > 0) setConfirmOpen(true);
    else void doAttach();
  };

  const shown = Array.isArray(options)
    ? options.filter((o) => o.name.toLowerCase().indexOf(filter.trim().toLowerCase()) >= 0)
    : [];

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
      {canAttach ? (
        <div className="check-attach">
          <button type="button" className="check-reviewed" onClick={() => setPickerOpen(true)}>
            {t.check.attach}
          </button>
        </div>
      ) : null}
      {section(t.check.notes, notes.length, notes.map(renderNote))}
      <Dialog open={pickerOpen} onOpenChange={(v) => { if (!busy) setPickerOpen(v); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t.check.attachTitle}</DialogTitle>
          </DialogHeader>
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} autoFocus />
          <ul role="listbox" className="max-h-60 overflow-y-auto rounded-md border text-sm">
            {options === "loading" ? <li className="px-3 py-2 text-muted-foreground">...</li> : null}
            {shown.map((o) => (
              <li key={o.id} role="option" aria-selected={o.id === picked}>
                <button
                  type="button"
                  className={"w-full px-3 py-1.5 text-left hover:bg-accent " + (o.id === picked ? "bg-accent font-medium" : "")}
                  onClick={() => setPicked(o.id)}
                >
                  {o.name}
                </button>
              </li>
            ))}
          </ul>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setPickerOpen(false)} disabled={busy}>
              {t.check.attachCancel}
            </Button>
            <Button size="sm" onClick={onPickerOk} disabled={busy || !picked}>
              {t.check.attachConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t.check.attachTitle}
        description={t.check.attachReplace}
        onConfirm={doAttach}
      />
    </div>
  );
}
