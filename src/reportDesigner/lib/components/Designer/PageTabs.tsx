/**
 * Tabs for the report's design pages, shown above the canvas. Click to
 * switch, double-click a name to rename, "x" removes (when more than one
 * page exists) and "+" adds a page. Each page owns its bands and paper.
 */
import { useRef, useState } from "react";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { activePageIdOf, listPages } from "../../../utils/reportPages";
import { useT } from "../../i18n";
import { Icon } from "../icons";

export function PageTabs() {
  const t = useT();
  const api = useDesignerStoreApi();
  const report = useDesignerStore((s) => s.report);
  /** Id of the page whose name is being edited, if any. */
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  /** Set by Escape so the blur that follows unmounting the input does not commit. */
  const cancelled = useRef(false);

  const pages = listPages(report);
  const activeId = activePageIdOf(report);

  const finishRename = () => {
    const name = draft.trim();
    if (!cancelled.current && renamingId && name) api.getState().renamePage(renamingId, name);
    setRenamingId(null);
  };

  const startRename = (id: string, name: string) => {
    cancelled.current = false;
    setRenamingId(id);
    setDraft(name);
  };

  return (
    <div className="page-tabs" role="tablist" aria-label={t.pages.label}>
      {pages.map((page) => (
        <div key={page.id} className={`page-tab${page.id === activeId ? " active" : ""}`}>
          {renamingId === page.id ? (
            <input
              autoFocus
              className="page-tab-input"
              value={draft}
              aria-label={t.pages.rename}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={finishRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") finishRename();
                else if (e.key === "Escape") {
                  cancelled.current = true;
                  setRenamingId(null);
                }
              }}
            />
          ) : (
            <button
              type="button"
              role="tab"
              aria-selected={page.id === activeId}
              className="page-tab-btn"
              title={t.pages.renameHint}
              onClick={() => api.getState().switchPage(page.id)}
              onDoubleClick={() => startRename(page.id, page.name)}
            >
              <Icon name="page" size={14} />
              <span>{page.name}</span>
            </button>
          )}
          {pages.length > 1 ? (
            <button
              type="button"
              className="page-tab-close"
              aria-label={t.pages.remove(page.name)}
              title={t.pages.remove(page.name)}
              onClick={() => api.getState().removePage(page.id)}
            >
              ×
            </button>
          ) : null}
        </div>
      ))}
      <button type="button" className="page-tab-add" aria-label={t.pages.add} title={t.pages.add} onClick={() => api.getState().addPage()}>
        +
      </button>
    </div>
  );
}
