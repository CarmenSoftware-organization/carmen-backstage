/**
 * @file DataPreviewDialog.tsx
 * @description Rows as a table, opened from the Data panel: a data source's rows (resolved through
 * `loadSourceRows`, the same path the preview render takes, so the table shows exactly what the
 * data band will repeat over), or a fixed Name/Value list (parameters, business unit). Uses the
 * host app's Dialog (portalled outside `.rd-root`), so it is styled with the app's Tailwind
 * tokens, not the designer's CSS variables.
 */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../../../../../components/ui/dialog";
import { useT } from "../../i18n";

/** Rows drawn in the table; the rest are counted in the description only. */
const ROW_CAP = 500;

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; rows: Record<string, unknown>[] };

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export type PreviewRows = Record<string, unknown>[];

export interface DataPreviewDialogProps {
  title: string;
  /** Column order; keys only the rows carry are appended. */
  columns: string[];
  /** Fixed rows, or a loader. Keep its identity stable while open: a new one reloads. */
  rows: PreviewRows | (() => Promise<PreviewRows>);
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DataPreviewDialog({ title, columns: declared, rows: source, open, onOpenChange }: DataPreviewDialogProps) {
  const t = useT();
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    if (!open) return;
    if (typeof source !== "function") {
      setState({ status: "ready", rows: source });
      return;
    }
    let cancelled = false; // closing, or a newer source, supersedes this load
    setState({ status: "loading" });
    source()
      .then((rows) => {
        if (!cancelled) setState({ status: "ready", rows: rows ?? [] });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ status: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [open, source]);

  const rows = state.status === "ready" ? state.rows : [];
  // Declared fields first (their order is the designer's); keys only the rows carry go after.
  const columns = [...declared];
  for (const key of Object.keys(rows[0] ?? {})) if (!columns.includes(key)) columns.push(key);
  const shown = rows.slice(0, ROW_CAP);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-[min(92vw,1200px)] flex-col gap-3 p-5">
        <DialogHeader>
          <DialogTitle className="text-base">{title}</DialogTitle>
          <DialogDescription className="text-xs">
            {state.status === "ready" && rows.length > 0
              ? t.props.previewDataCount(shown.length, rows.length)
              : t.props.previewDataFields(declared.length)}
          </DialogDescription>
        </DialogHeader>

        {state.status === "loading" && (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t.props.previewDataLoading}
          </div>
        )}
        {state.status === "error" && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm" role="alert">
            <div className="font-medium text-destructive">{t.props.previewDataFailed}</div>
            <div className="mt-0.5 break-words text-xs text-muted-foreground">{state.message}</div>
          </div>
        )}
        {state.status === "ready" && rows.length === 0 && (
          <div className="py-10 text-center text-sm text-muted-foreground">{t.props.previewDataEmpty}</div>
        )}
        {state.status === "ready" && rows.length > 0 && (
          <div className="min-h-0 flex-1 overflow-auto rounded-md border">
            <table className="w-max min-w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-muted">
                <tr>
                  <th className="border-b px-2 py-1.5 text-right font-medium text-muted-foreground">#</th>
                  {columns.map((c) => (
                    <th key={c} className="whitespace-nowrap border-b px-2 py-1.5 text-left font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr key={i} className="odd:bg-background even:bg-muted/30">
                    <td className="border-b px-2 py-1 text-right tabular-nums text-muted-foreground">{i + 1}</td>
                    {columns.map((c) => {
                      const v = row[c];
                      return (
                        <td
                          key={c}
                          className={`max-w-[320px] truncate whitespace-nowrap border-b px-2 py-1 ${
                            typeof v === "number" ? "text-right tabular-nums" : ""
                          }`}
                          title={cellText(v)}
                        >
                          {cellText(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
