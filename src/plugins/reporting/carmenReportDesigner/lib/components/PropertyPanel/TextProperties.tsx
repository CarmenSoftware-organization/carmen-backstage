import { useState } from "react";
import type { ReportElement, TextElement, FontConfig } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";
import { PropSwitch } from "./PropSwitch";
import { Segmented } from "./Segmented";
import { StyleButtons } from "./StyleButtons";
import { BorderEdit } from "./BorderEdit";
import { TextEditorDialog } from "./TextEditorDialog";
import { FONT_FAMILIES, canonicalFamily } from "../../../engine/fontFamilies";

const FONT_NAMES = FONT_FAMILIES.map((f) => f.name);

type BorderSide = "top" | "bottom" | "left" | "right";

export interface TextPropertiesProps {
  element: TextElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function TextProperties({ element, onUpdate }: TextPropertiesProps) {
  const t = useT();
  const [editorOpen, setEditorOpen] = useState(false);
  const set = (patch: Partial<TextElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  const setFont = (patch: Partial<FontConfig>) => set({ font: { ...element.font, ...patch } });
  const toggleFont = (k: "bold" | "italic" | "underline") => setFont({ [k]: !element.font[k] });
  const sideLabel = {
    top: t.props.borderTop, bottom: t.props.borderBottom, left: t.props.borderLeft, right: t.props.borderRight,
  };
  const padLabel = {
    top: t.props.top, right: t.props.right, bottom: t.props.bottom, left: t.props.left,
  };

  const setBorderStyle = (side: BorderSide, style: NonNullable<TextElement["borders"][BorderSide]>["style"]) =>
    set({ borders: { ...element.borders, [side]: { ...element.borders[side], style, width: 1, color: "#000000" } } });
  const setBorderColor = (side: BorderSide, color: string) =>
    set({ borders: { ...element.borders, [side]: { ...element.borders[side], color } } });

  return (
    <>
      <PropSection title={t.props.textContent}>
        <PropRow label={t.props.text}>
          <textarea className="prop-textarea" rows={3} value={element.content} placeholder="{fieldName}"
            onChange={(e) => set({ content: e.target.value })} />
          <button type="button" className="prop-edit-btn" title={t.props.editText} aria-label={t.props.editText}
            onClick={() => setEditorOpen(true)}>…</button>
        </PropRow>
      </PropSection>
      <TextEditorDialog open={editorOpen} onOpenChange={setEditorOpen} value={element.content}
        onSave={(v) => set({ content: v })} />

      <PropSection title={t.props.font}>
        <PropRow label={t.props.font} bind="font.family">
          <select className="prop-select" value={canonicalFamily(element.font.family)} onChange={(e) => setFont({ family: e.target.value })}>
            {FONT_NAMES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </PropRow>
        <PropRow label={t.props.size} bind="font.size">
          <input type="number" className="prop-input-sm" value={element.font.size} onChange={(e) => setFont({ size: Number(e.target.value) })} />
        </PropRow>
        <PropRow label={t.props.color} bind="font.color">
          <input type="color" className="prop-color" value={element.font.color} onChange={(e) => setFont({ color: e.target.value })} />
        </PropRow>
        <PropRow label={t.props.background} bind="backgroundColor">
          <input type="color" className="prop-color"
            value={element.backgroundColor === "transparent" ? "#ffffff" : element.backgroundColor}
            onChange={(e) => set({ backgroundColor: e.target.value })} />
        </PropRow>
        <StyleButtons font={element.font} onToggle={toggleFont} />
        <PropRow label={t.props.hAlign} bind="horizontalAlign">
          <Segmented value={element.horizontalAlign} onPick={(a) => set({ horizontalAlign: a })}
            options={[
              { value: "left", label: t.props.left },
              { value: "center", label: t.props.center },
              { value: "right", label: t.props.right },
            ]} />
        </PropRow>
        <PropRow label={t.props.vAlign} bind="verticalAlign">
          <Segmented value={element.verticalAlign} onPick={(a) => set({ verticalAlign: a })}
            options={[
              { value: "top", label: t.props.top },
              { value: "middle", label: t.props.center },
              { value: "bottom", label: t.props.bottom },
            ]} />
        </PropRow>
        <PropRow label={t.props.wordWrap}>
          <PropSwitch checked={element.wordWrap} onChange={(v) => set({ wordWrap: v })} />
        </PropRow>
        <PropRow label={t.props.autoShrink}>
          {/* off is stored as absent, so the XML gains no attribute */}
          <PropSwitch checked={element.autoShrink === true} onChange={(v) => set({ autoShrink: v ? true : undefined })} />
        </PropRow>
        <PropRow label={t.props.canShrink}>
          {/* off is stored as absent, so the XML gains no attribute */}
          <PropSwitch checked={element.canShrink === true} onChange={(v) => set({ canShrink: v ? true : undefined })} />
        </PropRow>
        <PropRow label={t.props.hideZeros}>
          {/* off is stored as absent, so the XML gains no attribute */}
          <PropSwitch checked={element.hideZeros === true} onChange={(v) => set({ hideZeros: v ? true : undefined })} />
        </PropRow>
        {element.autoShrink === true && (
          <PropRow label={t.props.autoShrinkMinSize}>
            <input type="number" className="prop-input-sm" min={1} step={0.5} value={element.autoShrinkMinSize ?? 6}
              onChange={(e) => {
                const n = Number(e.target.value);
                set({ autoShrinkMinSize: n > 0 ? n : undefined });
              }} />
          </PropRow>
        )}
      </PropSection>

      <PropSection title={t.props.border}>
        {(["top", "bottom", "left", "right"] as const).map((side) => (
          <PropRow key={side} label={sideLabel[side]}>
            <BorderEdit
              borderStyle={element.borders[side]?.style}
              color={element.borders[side]?.color}
              onStyle={(s) => setBorderStyle(side, s)}
              onColor={(c) => setBorderColor(side, c)}
            />
          </PropRow>
        ))}
      </PropSection>

      <PropSection title={t.props.padding}>
        <div className="prop-grid-4">
          {(["top", "right", "bottom", "left"] as const).map((side) => (
            <div key={side} className="prop-field">
              <label>{padLabel[side]}</label>
              <input type="number" className="prop-input-sm" value={element.padding?.[side] || 0}
                onChange={(e) => set({ padding: { ...element.padding, [side]: Number(e.target.value) } })} />
            </div>
          ))}
        </div>
      </PropSection>
    </>
  );
}
