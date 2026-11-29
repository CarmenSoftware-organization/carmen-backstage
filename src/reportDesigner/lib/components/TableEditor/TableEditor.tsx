/**
 * @file TableEditor.tsx
 * @description Spreadsheet-style editor for a table element's cell grid:
 * click/drag/keyboard selection, inline editing, merge and split (rowSpan /
 * colSpan, with 0 marking a covered cell), adding and removing rows and
 * columns, drag-resizing, diagonal-line toggle and single-cell clipboard.
 */
import { devLog } from "../../../../utils/errorParser";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { TableElement, ReportElement, TableCell, TableRow, TableColumn } from "../../../types";
import { useDesignerStoreApi } from "../../store";
import { useT } from "../../i18n";
import "../TableEditor/TableEditor.css";

export interface TableEditorProps {
  element: TableElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

interface Pos { row: number; col: number }

const DEFAULT_ROW_HEIGHT = 28;
const DEFAULT_COL_WIDTH = 120;
const MIN_COL_WIDTH = 30;
const MIN_ROW_HEIGHT = 16;

/** Style defaults for a freshly created cell; header cells are bold on a tinted fill. */
const freshCellStyle = (header = false): Omit<TableCell, 'id' | 'content' | 'dataField'> => {
  const edge = { style: 'solid' as const, width: 1, color: '#d0d5dd' };
  return {
    rowSpan: 1, colSpan: 1,
    font: { family: 'Microsoft YaHei', size: 12, bold: header, italic: false, underline: false, color: header ? '#1e293b' : '#333333' },
    backgroundColor: header ? '#f0f4f8' : '#ffffff',
    borders: { top: { ...edge }, right: { ...edge }, bottom: { ...edge }, left: { ...edge } },
    padding: { top: 2, right: 4, bottom: 2, left: 4 },
    horizontalAlign: 'center' as const,
    verticalAlign: 'middle' as const,
    diagonalLine: false,
    wordWrap: false,
    autoGrow: false,
    mask: '',
    format: '',
  };
};

const cloneGrid = (grid: TableCell[][]): TableCell[][] => grid.map(r => r.map(c => ({ ...c })));

/** Top-left cell of the merge region that covers (r, c), found by scanning up/left. */
function findMergeOwner(grid: TableCell[][], r: number, c: number): Pos | null {
  for (let pr = r; pr >= 0; pr--) {
    for (let pc = c; pc >= 0; pc--) {
      const cand = grid[pr]?.[pc];
      if (cand && cand.rowSpan > 0 && cand.colSpan > 0
        && pr + cand.rowSpan - 1 >= r && pc + cand.colSpan - 1 >= c) {
        return { row: pr, col: pc };
      }
    }
  }
  return null;
}

/**
 * Grow a rectangle until no merged region is cut by it (fixed point), then
 * list every grid position it contains.
 */
function growToMerges(r1: number, c1: number, r2: number, c2: number, grid: TableCell[][]) {
  let top = Math.min(r1, r2), bottom = Math.max(r1, r2);
  let left = Math.min(c1, c2), right = Math.max(c1, c2);

  const absorb = (t: number, b: number, l: number, r: number): boolean => {
    let grew = false;
    if (t < top) { top = t; grew = true; }
    if (b > bottom) { bottom = b; grew = true; }
    if (l < left) { left = l; grew = true; }
    if (r > right) { right = r; grew = true; }
    return grew;
  };

  let changed = true;
  while (changed) {
    changed = false;
    grid.forEach((cells, r) => {
      (cells || []).forEach((cell, c) => {
        if (!cell) return;
        if (cell.rowSpan > 1 || cell.colSpan > 1) {
          const endR = r + cell.rowSpan - 1;
          const endC = c + cell.colSpan - 1;
          if (r <= bottom && endR >= top && c <= right && endC >= left) {
            if (absorb(r, endR, c, endC)) changed = true;
          }
        } else if (cell.rowSpan === 0 || cell.colSpan === 0) {
          const owner = findMergeOwner(grid, r, c);
          if (!owner) return;
          const o = grid[owner.row][owner.col];
          const endR = owner.row + o.rowSpan - 1;
          const endC = owner.col + o.colSpan - 1;
          const hitsRows = (owner.row <= bottom && endR >= top) || (r <= bottom && r >= top);
          const hitsCols = (owner.col <= right && endC >= left) || (c <= right && c >= left);
          if (hitsRows && hitsCols && absorb(owner.row, endR, owner.col, endC)) changed = true;
        }
      });
    });
  }

  const selected: Pos[] = [];
  for (let r = top; r <= bottom; r++) {
    for (let c = left; c <= right; c++) selected.push({ row: r, col: c });
  }
  return { selected, minRow: top, maxRow: bottom, minCol: left, maxCol: right };
}

export function TableEditor({ element, onUpdate }: TableEditorProps) {
  const t = useT();
  const storeApi = useDesignerStoreApi();

  const [selection, setSelection] = useState<Pos[]>([]);
  const [editing, setEditingState] = useState<Pos | null>(null);
  const [draft, setDraft] = useState("");
  const editingRef = useRef<Pos | null>(null);
  const draftRef = useRef("");
  const setEditing = (p: Pos | null) => { editingRef.current = p; setEditingState(p); };
  const setDraftBoth = (v: string) => { draftRef.current = v; setDraft(v); };

  const dragging = useRef(false);
  const dragOrigin = useRef<Pos | null>(null);

  /* Resize previews live locally and are committed on mouse-up. */
  const [previewCols, setPreviewCols] = useState<TableColumn[] | null>(null);
  const [previewRows, setPreviewRows] = useState<TableRow[] | null>(null);
  const previewColsRef = useRef<TableColumn[] | null>(null);
  const previewRowsRef = useRef<TableRow[] | null>(null);
  const resizeAnchor = useRef<{ pos: number; size: number } | null>(null);

  // Latest props for handlers that outlive a render (document listeners, async paste).
  const elementRef = useRef(element);
  elementRef.current = element;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const tableData = element.tableData;
  const cols = previewCols ?? tableData.columns;
  const rows = previewRows ?? tableData.rows;

  // Listeners still attached when the component goes away.
  const cleanupTrack = useRef<(() => void) | null>(null);

  /** Run a handler's mouse-move/up pair on the document until release. */
  const trackMouse = (onMove: (ev: globalThis.MouseEvent) => void, onUp: () => void) => {
    const up = () => {
      onUp();
      resizeAnchor.current = null;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", up);
      cleanupTrack.current = null;
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", up);
    cleanupTrack.current = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", up);
    };
  };

  const startColumnResize = (index: number, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const td = tableData;
    resizeAnchor.current = { pos: e.clientX, size: td.columns[index].width };
    trackMouse(
      (ev) => {
        const a = resizeAnchor.current;
        if (!a) return;
        const width = Math.max(MIN_COL_WIDTH, a.size + (ev.clientX - a.pos));
        const next = td.columns.map((c, i) => (i === index ? { ...c, width } : c));
        previewColsRef.current = next;
        setPreviewCols(next);
      },
      () => {
        const prev = previewColsRef.current;
        if (prev) onUpdateRef.current(elementRef.current.id, { tableData: { ...td, columns: prev } } as Partial<ReportElement>);
        previewColsRef.current = null;
        setPreviewCols(null);
      },
    );
  };

  const startRowResize = (index: number, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const td = tableData;
    resizeAnchor.current = { pos: e.clientY, size: td.rows[index].height };
    trackMouse(
      (ev) => {
        const a = resizeAnchor.current;
        if (!a) return;
        const height = Math.max(MIN_ROW_HEIGHT, a.size + (ev.clientY - a.pos));
        const next = td.rows.map((r, i) => (i === index ? { ...r, height } : r));
        previewRowsRef.current = next;
        setPreviewRows(next);
      },
      () => {
        const prev = previewRowsRef.current;
        if (prev) {
          const total = prev.reduce((s, r) => s + r.height, 0);
          onUpdateRef.current(elementRef.current.id, { tableData: { ...td, rows: prev }, height: total } as Partial<ReportElement>);
        }
        previewRowsRef.current = null;
        setPreviewRows(null);
      },
    );
  };

  // Releasing the mouse anywhere ends a drag selection.
  useEffect(() => {
    const stop = () => { dragging.current = false; };
    window.addEventListener("mouseup", stop);
    return () => {
      window.removeEventListener("mouseup", stop);
      cleanupTrack.current?.();
    };
  }, []);

  const pushCells = (cells: TableCell[][]) =>
    onUpdateRef.current(elementRef.current.id, { tableData: { ...elementRef.current.tableData, cells } } as Partial<ReportElement>);

  /* ── rows and columns ── */

  const addRow = () => {
    const td = tableData;
    const row: TableRow = { id: crypto.randomUUID(), height: DEFAULT_ROW_HEIGHT, isHeader: false };
    const cells: TableCell[] = td.columns.map(() => ({ id: crypto.randomUUID(), content: "", ...freshCellStyle(false) }));
    const height = td.rows.reduce((s, r) => s + r.height, 0) + DEFAULT_ROW_HEIGHT;
    onUpdate(element.id, {
      tableData: { ...td, rows: [...td.rows, row], cells: [...td.cells, cells] },
      height,
    } as Partial<ReportElement>);
  };

  const addColumn = () => {
    const td = tableData;
    const column: TableColumn = { id: crypto.randomUUID(), width: DEFAULT_COL_WIDTH };
    const width = td.columns.reduce((s, c) => s + c.width, 0) + DEFAULT_COL_WIDTH;
    onUpdate(element.id, {
      tableData: {
        ...td,
        columns: [...td.columns, column],
        cells: td.cells.map((cells, ri) => [
          ...cells,
          { id: crypto.randomUUID(), content: "", ...freshCellStyle(td.rows[ri].isHeader) },
        ]),
      },
      width,
    } as Partial<ReportElement>);
  };

  const removeRow = (index: number) => {
    const td = tableData;
    if (td.rows.length <= 1) return;
    const grid = cloneGrid(td.cells);
    grid.forEach((cells, r) => cells.forEach((cell) => {
      if (cell.rowSpan > 1 && r <= index && r + cell.rowSpan > index) cell.rowSpan -= 1;
    }));
    const remaining = td.rows.filter((_, i) => i !== index);
    onUpdate(element.id, {
      tableData: { ...td, rows: remaining, cells: grid.filter((_, i) => i !== index) },
      height: remaining.reduce((s, r) => s + r.height, 0),
    } as Partial<ReportElement>);
  };

  const removeColumn = (index: number) => {
    const td = tableData;
    if (td.columns.length <= 1) return;
    const grid = cloneGrid(td.cells);
    grid.forEach((cells) => cells.forEach((cell, c) => {
      if (cell.colSpan > 1 && c <= index && c + cell.colSpan > index) cell.colSpan -= 1;
    }));
    const remaining = td.columns.filter((_, i) => i !== index);
    onUpdate(element.id, {
      tableData: { ...td, columns: remaining, cells: grid.map((cells) => cells.filter((_, i) => i !== index)) },
      width: remaining.reduce((s, c) => s + c.width, 0),
    } as Partial<ReportElement>);
  };

  /* ── merge / split ── */

  const mergeSelection = () => {
    const sel = selection;
    if (sel.length < 2) return;
    const rs = sel.map((p) => p.row);
    const cs = sel.map((p) => p.col);
    const r0 = Math.min(...rs), r1 = Math.max(...rs);
    const c0 = Math.min(...cs), c1 = Math.max(...cs);
    const grid = cloneGrid(tableData.cells);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const owner = r === r0 && c === c0;
        grid[r][c].rowSpan = owner ? r1 - r0 + 1 : 0;
        grid[r][c].colSpan = owner ? c1 - c0 + 1 : 0;
      }
    }
    pushCells(grid);
    setSelection([]);
  };

  const splitSelection = () => {
    if (selection.length !== 1) return;
    const { row, col } = selection[0];
    const target = tableData.cells[row]?.[col];
    if (!target || (target.rowSpan <= 1 && target.colSpan <= 1)) return;
    const grid = cloneGrid(tableData.cells);
    for (let r = row; r < row + target.rowSpan; r++) {
      for (let c = col; c < col + target.colSpan; c++) {
        const cell = grid[r]?.[c];
        if (!cell) continue;
        cell.rowSpan = 1;
        cell.colSpan = 1;
        if (r !== row || c !== col) cell.content = "";
      }
    }
    pushCells(grid);
    setSelection([]);
  };

  const toggleDiagonal = (row: number, col: number) => {
    const grid = cloneGrid(tableData.cells);
    grid[row][col].diagonalLine = !grid[row][col].diagonalLine;
    pushCells(grid);
  };

  /* ── inline editing ── */

  const beginEdit = (row: number, col: number) => {
    const cell = tableData.cells[row]?.[col];
    if (!cell) return;
    setEditing({ row, col });
    setDraftBoth(cell.content);
  };

  /** Idempotent: Enter followed by the input's blur commits once. */
  const commitEdit = () => {
    const ed = editingRef.current;
    if (!ed) return;
    const grid = cloneGrid(elementRef.current.tableData.cells);
    if (grid[ed.row]?.[ed.col]) grid[ed.row][ed.col].content = draftRef.current;
    pushCells(grid);
    setEditing(null);
  };

  /* ── pointer selection ── */

  const onCellDown = (row: number, col: number, e: MouseEvent) => {
    if (e.button !== 0) return;
    if (editingRef.current) commitEdit();
    dragging.current = true;
    dragOrigin.current = { row, col };
    const cells = tableData.cells;
    const cell = cells[row]?.[col];
    const inMerge = !!cell && (cell.rowSpan !== 1 || cell.colSpan !== 1);
    setSelection(inMerge ? growToMerges(row, col, row, col, cells).selected : [{ row, col }]);
    storeApi.getState().selectTableCell({ elementId: element.id, row, col });
  };

  const onCellEnter = (row: number, col: number) => {
    const origin = dragOrigin.current;
    if (!dragging.current || !origin) return;
    setSelection(growToMerges(origin.row, origin.col, row, col, tableData.cells).selected);
  };

  /* ── keyboard ── */

  const onKeyDown = (e: KeyboardEvent) => {
    // Keys typed in the inline cell input edit text, not the grid.
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const sel = selection;
    if (editing || !sel[0]) return;
    const td = tableData;

    const anchorRow = Math.min(...sel.map((p) => p.row));
    const anchorCol = Math.min(...sel.map((p) => p.col));
    const ctrl = e.ctrlKey || e.metaKey;

    if (ctrl && e.key === "c") {
      const cell = td.cells[anchorRow]?.[anchorCol];
      if (cell) navigator.clipboard.writeText(cell.content || "");
      return;
    }
    if (ctrl && e.key === "v") {
      navigator.clipboard.readText().then((text) => {
        const grid = cloneGrid(elementRef.current.tableData.cells);
        if (grid[anchorRow]?.[anchorCol]) {
          grid[anchorRow][anchorCol].content = text;
          pushCells(grid);
        }
      }).catch((err) => devLog("Paste error", err));
      return;
    }

    // A printable key starts editing with that character (spreadsheet behaviour).
    if (e.key.length === 1 && !ctrl && !e.altKey && e.key !== " ") {
      e.preventDefault();
      setEditing({ row: anchorRow, col: anchorCol });
      setDraftBoth(e.key);
      return;
    }

    let nextRow = anchorRow;
    let nextCol = anchorCol;
    const lastRow = td.rows.length - 1;
    const lastCol = td.columns.length - 1;
    let moved = false;

    switch (e.key) {
      case "ArrowUp": nextRow = Math.max(0, anchorRow - 1); moved = true; break;
      case "ArrowDown": nextRow = Math.min(lastRow, anchorRow + 1); moved = true; break;
      case "ArrowLeft": nextCol = Math.max(0, anchorCol - 1); moved = true; break;
      case "ArrowRight": nextCol = Math.min(lastCol, anchorCol + 1); moved = true; break;
      case "Tab":
        e.preventDefault();
        nextCol = e.shiftKey ? Math.max(0, anchorCol - 1) : Math.min(lastCol, anchorCol + 1);
        moved = true;
        break;
      case "Enter":
        e.preventDefault();
        beginEdit(anchorRow, anchorCol);
        moved = true;
        break;
      case "Delete":
      case "Backspace": {
        const grid = cloneGrid(td.cells);
        sel.forEach((p) => { if (grid[p.row]?.[p.col]) grid[p.row][p.col].content = ""; });
        pushCells(grid);
        moved = true;
        break;
      }
      default:
        break;
    }

    if (moved) {
      setSelection(growToMerges(nextRow, nextCol, nextRow, nextCol, td.cells).selected);
      storeApi.getState().selectTableCell({ elementId: element.id, row: nextRow, col: nextCol });
    }
  };

  const litRows = new Set(selection.map((p) => p.row));
  const litCols = new Set(selection.map((p) => p.col));

  const isPicked = (ri: number, ci: number) => selection.some((p) => p.row === ri && p.col === ci);
  const isEditingCell = (ri: number, ci: number) => editing?.row === ri && editing?.col === ci;
  const isCovered = (cell: TableCell) => cell.rowSpan <= 0 || cell.colSpan <= 0;

  return (
    <div className="table-editor" tabIndex={0} style={{ outline: "none" }} onKeyDown={onKeyDown}>
      <div className="table-editor-toolbar">
        <button className="te-btn" title={t.tableEditor.addRow} onClick={addRow}>{t.tableEditor.addRowShort}</button>
        <button className="te-btn" title={t.tableEditor.addColumn} onClick={addColumn}>{t.tableEditor.addColumnShort}</button>
        <button className="te-btn" title={t.tableEditor.mergeCells} disabled={selection.length < 2} onClick={mergeSelection}>{t.tableEditor.merge}</button>
        <button className="te-btn" title={t.tableEditor.splitCell} disabled={selection.length !== 1} onClick={splitSelection}>{t.tableEditor.split}</button>
        <button
          className="te-btn"
          title={t.tableEditor.diagonalLine}
          disabled={selection.length !== 1}
          onClick={() => { if (selection.length === 1) toggleDiagonal(selection[0].row, selection[0].col); }}
        >{t.tableEditor.diagonal}</button>
      </div>

      <div className="table-editor-grid-wrapper">
        <div className="table-editor-row-controls">
          {rows.map((row, ri) => (
            <div
              key={row.id}
              className={["te-row-control", litRows.has(ri) ? "selected-control" : ""].filter(Boolean).join(" ")}
              style={{ height: row.height + "px" }}
            >
              <span className="te-row-num">{ri + 1}</span>
              <button className="te-row-del" title={t.tableEditor.deleteRow} onClick={() => removeRow(ri)}>x</button>
              <div className="te-row-resize-handle" onMouseDown={(e) => startRowResize(ri, e)} />
            </div>
          ))}
        </div>

        <div className="table-editor-grid-container">
          <div className="table-editor-col-controls">
            {cols.map((col, ci) => (
              <div
                key={col.id}
                className={["te-col-control", litCols.has(ci) ? "selected-control" : ""].filter(Boolean).join(" ")}
                style={{ width: col.width + "px" }}
              >
                <span className="te-col-letter">{String.fromCharCode(65 + ci)}</span>
                <button className="te-col-del" title={t.tableEditor.deleteColumn} onClick={() => removeColumn(ci)}>x</button>
                <div className="te-col-resize-handle" onMouseDown={(e) => startColumnResize(ci, e)} />
              </div>
            ))}
          </div>

          <table className="table-editor-grid">
            <colgroup>
              {cols.map((col) => (
                <col key={col.id} style={{ width: col.width + "px" }} />
              ))}
            </colgroup>
            <tbody>
              {tableData.cells.map((cells, ri) => (
                <tr key={ri} style={{ height: (rows[ri]?.height ?? tableData.rows[ri].height) + "px" }}>
                  {/* Cells covered by a merge are not rendered. */}
                  {cells.map((cell, ci) =>
                    isCovered(cell) ? null : (
                      <td
                        key={cell.id}
                        rowSpan={cell.rowSpan}
                        colSpan={cell.colSpan}
                        className={["te-cell", isPicked(ri, ci) ? "selected" : "", tableData.rows[ri].isHeader ? "header" : ""].filter(Boolean).join(" ")}
                        style={{ backgroundColor: cell.backgroundColor, border: "1px solid #475569" }}
                        onMouseDown={(e) => onCellDown(ri, ci, e)}
                        onMouseEnter={() => onCellEnter(ri, ci)}
                        onDoubleClick={() => beginEdit(ri, ci)}
                      >
                        {isEditingCell(ri, ci) ? (
                          <input
                            autoFocus
                            className="te-cell-input"
                            value={draft}
                            onChange={(e) => setDraftBoth(e.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={(e) => { if (e.key === "Enter") commitEdit(); }}
                          />
                        ) : (
                          <span>{cell.content || cell.dataField || (cell.diagonalLine ? "/" : "")}</span>
                        )}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
