/**
 * @file TextEditorDialog.tsx
 * @description Popup editor for a text element's / table cell's `content`: a large text area plus
 * a filterable list of the names the Data tab offers (parameters, business unit, each source's
 * fields). Clicking a name inserts the same token the Data tab drags, at the caret. Uses the host
 * app's Dialog (portalled outside `.rd-root`), so it is styled with the app's Tailwind tokens.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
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
import {
  CATALOG_CATEGORIES,
  FORMULA_CATALOG,
  type CatalogEntry,
} from "../../../utils/formulaCatalog";
import { validateExpressionText } from "../../../utils/validateReport";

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
  /** Set on function rows: drives the caret placement, filter and help panel. */
  entry?: CatalogEntry;
}

interface InsertGroup {
  key: string;
  title: string;
  items: InsertItem[];
}

export function TextEditorDialog({
  open,
  onOpenChange,
  value,
  onSave,
}: TextEditorDialogProps) {
  const t = useT();
  const host = useHost();
  const sources = useDesignerStore((s) => s.report.dataSources);
  const [draft, setDraft] = useState(value);
  const [filter, setFilter] = useState("");
  const [active, setActive] = useState<CatalogEntry | null>(null);
  const [debounced, setDebounced] = useState(value);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Each opening starts from the current value.
  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setFilter("");
    setActive(null);
    setDebounced(value);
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
        items: (host.parameterNames ?? []).map((n) => ({
          label: n,
          token: `[${PARAM_PREFIX}${n}]`,
        })),
      });
      out.push({
        key: "bu",
        title: t.props.businessUnit,
        items: BU_PARAM_KEYS.map((k) => ({
          label: k.replace(/^BU\./, ""),
          token: `[${k}]`,
        })),
      });
    }
    const main = sources.find((d) => d.role === "main");
    if (main) {
      out.push({
        key: `src:${main.id}`,
        title: t.props.mainData(host.mainSourceName?.trim() || main.name),
        items: main.fields.map((f) => ({
          label: f.name,
          token: `{${f.name}}`,
        })),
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
    CATALOG_CATEGORIES.forEach((c) => {
      out.push({
        key: `fn:${c}`,
        title: `${t.fn.groupTitle} · ${t.fn.categories[c]}`,
        items: FORMULA_CATALOG.filter((e) => e.category === c).map((e) => ({
          label: e.signature,
          token: e.insert,
          entry: e,
        })),
      });
    });
    const q = filter.trim().toLowerCase();
    const matches = (i: InsertItem) =>
      i.entry
        ? i.entry.name.toLowerCase().includes(q) || i.entry.key.includes(q)
        : i.label.toLowerCase().includes(q);
    return out
      .map((g) => (q ? { ...g, items: g.items.filter(matches) } : g))
      .filter((g) => g.items.length > 0);
  }, [
    host.embedded,
    host.parameterNames,
    host.mainSourceName,
    sources,
    filter,
    t,
  ]);

  // Debounce the live check so typing does not re-parse on every keystroke.
  useEffect(() => {
    const id = setTimeout(() => setDebounced(draft), 300);
    return () => clearTimeout(id);
  }, [draft]);

  const problems = useMemo(
    () =>
      validateExpressionText(debounced, {
        parameterNames: host.embedded ? (host.parameterNames ?? []) : undefined,
      }),
    [debounced, host.embedded, host.parameterNames],
  );

  /** Replace the selection (or insert at the caret) and put the caret `caret` chars into the token. */
  const insert = (token: string, caret: number = token.length) => {
    const area = areaRef.current;
    const start = area ? area.selectionStart : draft.length;
    const end = area ? area.selectionEnd : draft.length;
    setDraft(draft.slice(0, start) + token + draft.slice(end));
    requestAnimationFrame(() => {
      if (!area) return;
      area.focus();
      area.setSelectionRange(start + caret, start + caret);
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
      <DialogContent
        className="flex max-h-[85vh] max-w-[min(92vw,960px)] flex-col gap-3 overflow-y-auto p-5"
        onKeyDown={onKeyDown}
      >
        <DialogHeader>
          <DialogTitle className="text-base">{t.props.editText}</DialogTitle>
          <DialogDescription className="text-xs">
            {t.props.editTextHint}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 md:min-h-0 md:flex-1 md:grid-cols-[1fr_240px]">
          <div className="flex min-h-0 flex-col gap-2">
            <textarea
              ref={areaRef}
              autoFocus
              spellCheck={false}
              aria-label={t.props.text}
              className="min-h-[160px] w-full resize-none rounded-md border bg-background px-3 py-2 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-[320px]"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            {problems.length > 0 && (
              <div
                role="status"
                aria-live="polite"
                className="space-y-0.5 text-xs"
              >
                {problems.slice(0, 3).map((p, i) => (
                  <div
                    key={i}
                    className={
                      p.level === "error"
                        ? "text-destructive"
                        : "text-muted-foreground"
                    }
                  >
                    {t.check[p.code](p.detail)}
                  </div>
                ))}
                {problems.length > 3 && (
                  <div className="text-muted-foreground">
                    {t.props.moreProblems(problems.length - 3)}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex min-h-0 flex-col gap-2">
            <input
              type="search"
              aria-label={t.props.filterNames}
              placeholder={t.props.filterNames}
              className="h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <div className="h-[160px] overflow-auto rounded-md border md:h-[320px]">
              {groups.length === 0 && (
                <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                  {t.props.noInsertables}
                </div>
              )}
              {groups.map((g) => (
                <div key={g.key} className="border-b last:border-b-0">
                  <div className="sticky top-0 bg-muted px-2 py-1 text-xs font-medium">
                    {g.title}
                  </div>
                  <ul>
                    {g.items.map((item) => (
                      <li
                        key={item.entry ? `fn:${item.entry.key}` : item.token}
                      >
                        <button
                          type="button"
                          className="w-full truncate px-3 py-1 text-left font-mono text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                          title={item.token}
                          // keep the textarea's selection: insert replaces it
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() =>
                            item.entry
                              ? insert(item.entry.insert, item.entry.caret)
                              : insert(item.token)
                          }
                          onMouseEnter={
                            item.entry
                              ? () => setActive(item.entry ?? null)
                              : undefined
                          }
                          onFocus={
                            item.entry
                              ? () => setActive(item.entry ?? null)
                              : undefined
                          }
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {active && (
              <div className="h-[6.5rem] shrink-0 space-y-0.5 overflow-auto rounded-md border bg-muted/40 px-2 py-1.5 text-xs">
                <div className="font-mono">{active.signature}</div>
                <div>{t.fn.items[active.key].desc}</div>
                {active.aliasOf && (
                  <div className="text-muted-foreground">
                    {t.fn.aliasOf(
                      FORMULA_CATALOG.find((e) => e.key === active.aliasOf)
                        ?.name ?? active.aliasOf,
                    )}
                  </div>
                )}
                <div className="text-muted-foreground">
                  {t.fn.example}:{" "}
                  <code className="font-mono">
                    {t.fn.items[active.key].example}
                  </code>
                </div>
              </div>
            )}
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
