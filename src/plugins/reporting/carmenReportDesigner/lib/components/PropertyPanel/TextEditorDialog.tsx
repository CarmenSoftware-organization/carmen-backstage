/**
 * @file TextEditorDialog.tsx
 * @description Popup editor for a text element's / table cell's `content`: a large text area plus
 * a filterable collapsible tree of the names the Data tab offers (data sources and fields,
 * parameters, business unit, system variables, functions). Clicking a name inserts the same token the Data tab drags, at the caret. Uses the host
 * app's Dialog (portalled outside `.rd-root`), so it is styled with the app's Tailwind tokens.
 */
import { ChevronRight } from "lucide-react";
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
} from "../../../../../../components/ui/dialog";
import { Button } from "../../../../../../components/ui/button";
import { useDesignerStore } from "../../store";
import { useHost } from "../../host";
import { useT } from "../../i18n";
import { BU_PARAM_KEYS, PARAM_PREFIX, REPORT_QR_LINK, REPORT_REVISION } from "../../../engine/params";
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

interface InsertLeaf {
  label: string;
  token: string;
  /** Tooltip hint shown after the token. */
  help?: string;
  caret?: number;
  /** Set on catalog rows: drives the filter and the help panel. */
  entry?: CatalogEntry;
}

interface TreeNode {
  key: string;
  title: string;
  children?: TreeNode[];
  leaf?: InsertLeaf;
}

/** Leaves of a catalog category as tree nodes. */
const catalogLeaves = (keys: (c: CatalogEntry) => boolean): TreeNode[] =>
  FORMULA_CATALOG.filter(keys).map((e) => ({
    key: `fn:${e.key}`,
    title: e.signature,
    leaf: { label: e.signature, token: e.insert, caret: e.caret, entry: e },
  }));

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
  // User-chosen expand state per node key; unset keys fall back to the default (Data + main source).
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [debounced, setDebounced] = useState(value);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Each opening starts from the current value.
  useEffect(() => {
    if (!open) return;
    setDraft(value);
    setFilter("");
    setActive(null);
    setExpanded({});
    setDebounced(value);
    // Caret at the end, where most additions go (autoFocus alone leaves it at 0).
    const id = requestAnimationFrame(() => {
      const area = areaRef.current;
      if (area) area.setSelectionRange(value.length, value.length);
    });
    return () => cancelAnimationFrame(id);
  }, [open, value]);

  const mainId = sources.find((d) => d.role === "main")?.id;
  const defaultOpen = (key: string) =>
    key === "data" || (mainId !== undefined && key === `src:${mainId}`);

  const tree = useMemo<TreeNode[]>(() => {
    const fieldLeaves = (fields: { name: string }[]): TreeNode[] =>
      fields.map((f) => ({
        key: `f:${f.name}`,
        title: f.name,
        leaf: { label: f.name, token: `{${f.name}}` },
      }));
    const out: TreeNode[] = [];
    const main = sources.find((d) => d.role === "main");
    const dataChildren: TreeNode[] = [];
    if (main) {
      dataChildren.push({
        key: `src:${main.id}`,
        title: t.props.mainData(host.mainSourceName?.trim() || main.name),
        children: fieldLeaves(main.fields),
      });
    }
    sources
      .filter((d) => d.role !== "main")
      .forEach((d) => {
        dataChildren.push({
          key: `src:${d.id}`,
          title: d.name,
          children: fieldLeaves(d.fields),
        });
      });
    out.push({ key: "data", title: t.props.treeData, children: dataChildren });
    if (host.embedded) {
      out.push({
        key: "params",
        title: t.props.parameters,
        children: (host.parameterNames ?? []).map((n) => ({
          key: `p:${n}`,
          title: n,
          leaf: { label: n, token: `[${PARAM_PREFIX}${n}]` },
        })),
      });
      out.push({
        key: "bu",
        title: t.props.businessUnit,
        children: BU_PARAM_KEYS.map((k) => ({
          key: `bu:${k}`,
          title: k,
          leaf: { label: k.replace(/^BU\./, ""), token: `[${k}]` },
        })),
      });
      out.push({
        key: "report",
        title: t.props.reportGroup,
        children: [
          { key: `rp:${REPORT_QR_LINK}`, title: REPORT_QR_LINK, help: t.props.reportQrLinkHelp },
          { key: `rp:${REPORT_REVISION}`, title: REPORT_REVISION, help: t.props.reportRevisionHelp },
        ].map(({ key, title, help }) => ({
          key,
          title,
          leaf: { label: title.replace(/^Report\./, ""), token: `[${title}]`, help },
        })),
      });
    }
    // Snippets replace the whole intent of a formula, so they go in as-is.
    const snippet = (key: string, label: string, token: string): TreeNode => ({
      key,
      title: label,
      leaf: { label, token },
    });
    const sysOrder = [
      "pagenumber",
      "totalpages",
      "rownumber",
      "absrownumber",
      "rowindex",
    ];
    out.push({
      key: "system",
      title: t.props.treeSystem,
      children: [
        ...catalogLeaves((e) => e.category === "system").sort(
          (x, y) =>
            sysOrder.indexOf(x.leaf?.entry?.key ?? "") -
            sysOrder.indexOf(y.leaf?.entry?.key ?? ""),
        ),
        snippet(
          "snip:date",
          t.props.snippetDate,
          "=Format(Today(), 'dd/MM/bbbb')",
        ),
        snippet(
          "snip:pageof",
          t.props.snippetPageOf,
          t.props.snippetPageOfText,
        ),
      ],
    });
    out.push({
      key: "fn",
      title: t.fn.groupTitle,
      children: CATALOG_CATEGORIES.filter((c) => c !== "system").map((c) => ({
        key: `fn:${c}`,
        title: t.fn.categories[c],
        children: catalogLeaves((e) => e.category === c),
      })),
    });
    return out;
  }, [host.embedded, host.parameterNames, host.mainSourceName, sources, t]);

  // While filtering, keep only matching leaves and their ancestors (rendered open); the stored
  // expand state is untouched, so clearing the filter restores it.
  const q = filter.trim().toLowerCase();
  const visible = useMemo<TreeNode[]>(() => {
    if (!q) return tree;
    const matches = (l: InsertLeaf) =>
      l.entry
        ? l.entry.name.toLowerCase().includes(q) || l.entry.key.includes(q)
        : l.label.toLowerCase().includes(q);
    const prune = (n: TreeNode): TreeNode | null => {
      if (n.leaf) return matches(n.leaf) ? n : null;
      const kids = (n.children ?? [])
        .map(prune)
        .filter((k): k is TreeNode => k !== null);
      return kids.length > 0 ? { ...n, children: kids } : null;
    };
    return tree.map(prune).filter((n): n is TreeNode => n !== null);
  }, [tree, q]);

  const renderNode = (n: TreeNode, depth: number) => {
    const pad = { paddingLeft: `${8 + depth * 14}px` };
    if (n.leaf) {
      const leaf = n.leaf;
      return (
        <li key={n.key}>
          <button
            type="button"
            className="w-full truncate py-1 pr-2 text-left font-mono text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
            style={{ paddingLeft: `${8 + depth * 14 + 16}px` }}
            title={leaf.help ? `${leaf.token} — ${leaf.help}` : leaf.token}
            // keep the textarea's selection: insert replaces it
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert(leaf.token, leaf.caret)}
            onMouseEnter={
              leaf.entry ? () => setActive(leaf.entry ?? null) : undefined
            }
            onFocus={
              leaf.entry ? () => setActive(leaf.entry ?? null) : undefined
            }
          >
            {leaf.label}
          </button>
        </li>
      );
    }
    const open = q ? true : (expanded[n.key] ?? defaultOpen(n.key));
    return (
      <li key={n.key}>
        <button
          type="button"
          aria-expanded={open}
          className="flex w-full items-center gap-1 py-1 pr-2 text-left text-xs font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          style={pad}
          onClick={() => setExpanded((p) => ({ ...p, [n.key]: !open }))}
        >
          <ChevronRight
            aria-hidden="true"
            className={`h-3 w-3 shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
          />
          <span className="truncate">{n.title}</span>
        </button>
        {open && (
          <ul>{(n.children ?? []).map((c) => renderNode(c, depth + 1))}</ul>
        )}
      </li>
    );
  };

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
              {visible.length === 0 && (
                <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                  {t.props.noInsertables}
                </div>
              )}
              <ul>{visible.map((n) => renderNode(n, 0))}</ul>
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
