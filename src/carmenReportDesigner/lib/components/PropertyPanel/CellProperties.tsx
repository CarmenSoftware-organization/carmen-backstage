/** Editor for the selected table cell. */
import { useState } from "react";
import type {
  ReportElement, TableElement, TableCell, FontConfig, Padding, Borders, BorderStyle,
} from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";
import { PropSwitch } from "./PropSwitch";
import { Segmented } from "./Segmented";
import { StyleButtons } from "./StyleButtons";
import { BorderEdit } from "./BorderEdit";
import { TextEditorDialog } from "./TextEditorDialog";

const FONT_FAMILIES = [
  "Microsoft YaHei", "SimSun", "SimHei", "KaiTi", "FangSong",
  "Arial", "Times New Roman", "Courier New", "Verdana",
  "Georgia", "Tahoma", "Impact",
];

const BASE_CELL_FONT: FontConfig = {
  family: "Microsoft YaHei", size: 12, bold: false, italic: false, underline: false, color: "#333333",
};

type Side = "top" | "right" | "bottom" | "left";

export interface CellPropertiesProps {
  element: TableElement;
  rowIndex: number;
  colIndex: number;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function CellProperties({ element, rowIndex, colIndex, onUpdate }: CellPropertiesProps) {
  const t = useT();
  const [editorOpen, setEditorOpen] = useState(false);
  const cell = element.tableData.cells[rowIndex]?.[colIndex];
  // Cells covered by a merge have nothing to edit.
  if (!cell || !(cell.rowSpan > 0 && cell.colSpan > 0)) return null;

  const patchCell = (patch: Partial<TableCell>) => {
    const grid = element.tableData.cells.map((r) => r.map((c) => ({ ...c })));
    if (!grid[rowIndex]?.[colIndex]) return;
    grid[rowIndex][colIndex] = { ...grid[rowIndex][colIndex], ...patch };
    onUpdate(element.id, { tableData: { ...element.tableData, cells: grid } } as Partial<ReportElement>);
  };
  const patchFont = (patch: Partial<FontConfig>) =>
    patchCell({ font: { ...(cell.font || BASE_CELL_FONT), ...patch } });
  const toggleFont = (k: "bold" | "italic" | "underline") => patchFont({ [k]: !cell.font?.[k] });

  const patchBorder = (side: "top" | "bottom" | "left" | "right", style: BorderStyle, color?: string) => {
    const edge = () => ({ style: "solid" as BorderStyle, width: 1, color: "#000" });
    const borders: Borders = { ...(cell.borders || { top: edge(), bottom: edge(), left: edge(), right: edge() }) };
    borders[side] = { ...borders[side], style, width: 1, color: color ?? borders[side]?.color ?? "#000000" };
    patchCell({ borders });
  };

  const patchPadding = (side: Side, value: number) => {
    const padding: Padding = { ...(cell.padding || { top: 2, right: 4, bottom: 2, left: 4 }) };
    padding[side] = value;
    patchCell({ padding });
  };

  const sideLabel = {
    top: t.props.borderTop, bottom: t.props.borderBottom, left: t.props.borderLeft, right: t.props.borderRight,
  };
  const padLabel: Record<Side, string> = {
    top: t.props.top, right: t.props.right, bottom: t.props.bottom, left: t.props.left,
  };

  return (
    <>
      <PropSection title={t.props.cellContent}>
        <PropRow label={t.props.text}>
          <input type="text" className="prop-input" value={cell.content} placeholder="{fieldName}"
            onChange={(e) => patchCell({ content: e.target.value })} />
          <button type="button" className="prop-edit-btn" title={t.props.editText} aria-label={t.props.editText}
            onClick={() => setEditorOpen(true)}>…</button>
        </PropRow>
      </PropSection>
      <TextEditorDialog open={editorOpen} onOpenChange={setEditorOpen} value={cell.content}
        onSave={(v) => patchCell({ content: v })} />

      <PropSection title={t.props.cellFont}>
        <PropRow label={t.props.font}>
          <select className="prop-select" value={cell.font?.family || "Microsoft YaHei"}
            onChange={(e) => patchFont({ family: e.target.value })}>
            {FONT_FAMILIES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </PropRow>
        <PropRow label={t.props.size} bind="font.size">
          <input type="number" className="prop-input-sm" value={cell.font?.size || 12}
            onChange={(e) => patchFont({ size: Number(e.target.value) })} />
        </PropRow>
        <PropRow label={t.props.color} bind="font.color">
          <input type="color" className="prop-color" value={cell.font?.color || "#333333"}
            onChange={(e) => patchFont({ color: e.target.value })} />
        </PropRow>
        <PropRow label={t.props.background} bind="backgroundColor">
          <input type="color" className="prop-color" value={cell.backgroundColor || "#ffffff"}
            onChange={(e) => patchCell({ backgroundColor: e.target.value })} />
        </PropRow>
        <StyleButtons font={cell.font} onToggle={toggleFont} />
      </PropSection>

      <PropSection title={t.props.alignment}>
        <PropRow label={t.props.hAlign} bind="horizontalAlign">
          <Segmented value={cell.horizontalAlign} onPick={(a) => patchCell({ horizontalAlign: a })}
            options={[
              { value: "left", label: t.props.left },
              { value: "center", label: t.props.center },
              { value: "right", label: t.props.right },
            ]} />
        </PropRow>
        <PropRow label={t.props.vAlign}>
          <Segmented value={cell.verticalAlign} onPick={(a) => patchCell({ verticalAlign: a })}
            options={[
              { value: "top", label: t.props.top },
              { value: "middle", label: t.props.center },
              { value: "bottom", label: t.props.bottom },
            ]} />
        </PropRow>
      </PropSection>

      <PropSection title={t.props.border}>
        {(["top", "bottom", "left", "right"] as const).map((side) => (
          <PropRow key={side} label={sideLabel[side]}>
            <BorderEdit
              borderStyle={cell.borders?.[side]?.style}
              color={cell.borders?.[side]?.color}
              onStyle={(s) => patchBorder(side, s)}
              onColor={(c) => patchBorder(side, cell.borders?.[side]?.style || "solid", c)}
            />
          </PropRow>
        ))}
      </PropSection>

      <PropSection title={t.props.padding}>
        <div className="prop-grid-4">
          {(["top", "right", "bottom", "left"] as const).map((side) => (
            <div key={side} className="prop-field">
              <label>{padLabel[side]}</label>
              <input type="number" className="prop-input-sm"
                value={cell.padding?.[side] ?? (side === "top" || side === "bottom" ? 2 : 4)}
                onChange={(e) => patchPadding(side, Number(e.target.value))} />
            </div>
          ))}
        </div>
      </PropSection>

      <PropSection title={t.props.advanced}>
        <PropRow label={t.props.wordWrap}>
          <PropSwitch checked={cell.wordWrap ?? false} onChange={(v) => patchCell({ wordWrap: v })} />
        </PropRow>
        <PropRow label={t.props.autoGrow}>
          <PropSwitch checked={cell.autoGrow ?? false} onChange={(v) => patchCell({ autoGrow: v })} />
        </PropRow>
        <PropRow label={t.props.displayMask}>
          <input type="text" className="prop-input" value={cell.mask || ""} placeholder="###-####-####"
            onChange={(e) => patchCell({ mask: e.target.value })} />
        </PropRow>
        <PropRow label={t.props.formatting}>
          <input type="text" className="prop-input" value={cell.format || ""} placeholder="#,##0.00 / yyyy-MM-dd"
            onChange={(e) => patchCell({ format: e.target.value })} />
        </PropRow>
      </PropSection>
    </>
  );
}
