/**
 * @file TextEditorDialog.tsx
 * @description Popup editor for a text element's / table cell's `content`: a large text area plus
 * a filterable list of the names the Data tab offers (parameters, business unit, each source's
 * fields). Clicking a name inserts the same token the Data tab drags, at the caret. Uses the host
 * app's Dialog (portalled outside `.rd-root`), so it is styled with the app's Tailwind tokens.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../../components/ui/dialog";
import { Button } from "../../../../components/ui/button";
import { useDesignerStore } from "../../store";
import { useHost } from "../../host";
import { useT } from "../../i18n";
import { BU_PARAM_KEYS, PARAM_PREFIX } from "../../../engine/params";

export interface TextEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  /** Called once, on OK. */
  onSave: (next: string) => void;
}

interface InsertItem {
  label: string;
  token: string;
}

interface InsertGroup {
  key: string;
  title: string;
  items: InsertItem[];
}

export function TextEditorDialog({ open, onOpenChange, value, onSave }: TextEditorDialogProps) {
  const t = useT();
  const host = useHost();
  const sources = useDesignerStore((s) => s.report.dataSources);
  const [draft, setDraft] = useState(value);
  const [filter, setFilter] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Each opening starts from the current value.
  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setFilter("");
    // Caret at the end, where most additions go (autoFocus alone leaves it at 0).
    const id = requestAnimationFrame(() => {
      const area = areaRef.current;
      if (area) area.setSelectionRange(value.length, value.length);
    });
    return () => cancelAnimationFrame(id);
  }, [open, value]);

  const groups = useMemo<InsertGroup[]>(() => {
    const out: InsertGroup[] = [];
    if (host.embedded) {
      out.push({
        key: "params",
        title: t.props.parameters,
        items: (host.parameterNames ?? []).map((n) => ({ label: n, token: `[${PARAM_PREFIX}${n}]` })),
      });
      out.push({
        key: "bu",
        title: t.props.businessUnit,
        items: BU_PARAM_KEYS.map((k) => ({ label: k.replace(/^BU\./, ""), token: `[${k}]` })),
      });
    }
    const main = sources.find((d) => d.role === "main");
    if (main) {
      out.push({
        key: `src:${main.id}`,
        title: t.props.mainData(host.mainSourceName?.trim() || main.name),
        items: main.fields.map((f) => ({ label: f.name, token: `{${f.name}}` })),
      });
    }
    sources
      .filter((d) => d.role !== "main")
      .forEach((d) => {
        out.push({
          key: `src:${d.id}`,
          title: d.name,
          items: d.fields.map((f) => ({ label: f.name, token: `{${f.name}}` })),
        });
      });
    const q = filter.trim().toLowerCase();
    return out
      .map((g) => (q ? { ...g, items: g.items.filter((i) => i.label.toLowerCase().includes(q)) } : g))
      .filter((g) => g.items.length > 0);
  }, [host.embedded, host.parameterNames, host.mainSourceName, sources, filter, t]);

  /** Replace the selection (or insert at the caret) and put the caret after the token. */
  const insert = (token: string) => {
    const area = areaRef.current;
    const start = area ? area.selectionStart : draft.length;
    const end = area ? area.selectionEnd : draft.length;
    setDraft(draft.slice(0, start) + token + draft.slice(end));
    requestAnimationFrame(() => {
      if (!area) return;
      area.focus();
      area.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const apply = () => {
    onSave(draft);
    onOpenChange(false);
  };

  // Keep designer shortcuts (Delete, arrows, Ctrl+Z…) off the canvas while typing here.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      apply();
    }
    if (e.key !== "Escape") e.stopPropagation();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-[min(92vw,960px)] flex-col gap-3 p-5" onKeyDown={onKeyDown}>
        <DialogHeader>
          <DialogTitle className="text-base">{t.props.editText}</DialogTitle>
          <DialogDescription className="text-xs">{t.props.editTextHint}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[1fr_240px]">
          <textarea
            ref={areaRef}
            autoFocus
            spellCheck={false}
            aria-label={t.props.text}
            className="min-h-[200px] w-full resize-none rounded-md border bg-background px-3 py-2 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-[320px]"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />

          <div className="flex min-h-0 flex-col gap-2">
            <input
              type="search"
              aria-label={t.props.filterNames}
              placeholder={t.props.filterNames}
              className="h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <div className="h-[240px] overflow-auto rounded-md border md:h-[320px]">
              {groups.length === 0 && (
                <div className="px-3 py-6 text-center text-xs text-muted-foreground">{t.props.noInsertables}</div>
              )}
              {groups.map((g) => (
                <div key={g.key} className="border-b last:border-b-0">
                  <div className="sticky top-0 bg-muted px-2 py-1 text-xs font-medium">{g.title}</div>
                  <ul>
                    {g.items.map((item) => (
                      <li key={item.token}>
                        <button
                          type="button"
                          className="w-full truncate px-3 py-1 text-left font-mono text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                          title={item.token}
                          // keep the textarea's selection: insert replaces it
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => insert(item.token)}
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t.menu.cancel}
          </Button>
          <Button onClick={apply}>{t.props.ok}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
