/** Property grid body for one selected element. */
import type { ComponentType } from "react";
import type { BorderStyle, Borders, ReportElement, ShiftMode } from "../../../types";
import { BorderEdit } from "./BorderEdit";
import { useDesignerStore } from "../../store";
import { useT } from "../../i18n";
import { LengthInput } from "./LengthInput";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";
import { PropSwitch } from "./PropSwitch";
import { ExprProvider } from "./ExprProvider";
import { TextProperties } from "./TextProperties";
import { RectangleProperties } from "./RectangleProperties";
import { LineProperties } from "./LineProperties";
import { ImageProperties } from "./ImageProperties";
import { BarcodeProperties } from "./BarcodeProperties";
import { QRCodeProperties } from "./QRCodeProperties";
import { ChartProperties } from "./ChartProperties";
import { TableProperties } from "./TableProperties";
import { CrossTabProperties } from "./CrossTabProperties";
import { SubreportProperties } from "./SubreportProperties";

export interface ElementPropertiesProps {
  element: ReportElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

 
const typeEditors: Record<string, ComponentType<any>> = {
  text: TextProperties,
  rectangle: RectangleProperties,
  line: LineProperties,
  image: ImageProperties,
  barcode: BarcodeProperties,
  qrcode: QRCodeProperties,
  chart: ChartProperties,
  table: TableProperties,
  crosstab: CrossTabProperties,
  subreport: SubreportProperties,
};

const formatItemStyle = { background: "var(--c-bg-sunken)", border: "1px solid var(--c-line)", borderRadius: 4, padding: 6, marginBottom: 4 };
const deleteBtnStyle = { fontSize: 10, padding: "2px 8px", color: "var(--c-danger)" };

export function ElementProperties({ element, onUpdate }: ElementPropertiesProps) {
  const t = useT();
  const rulerUnit = useDesignerStore((s) => s.rulerUnit);

  const typeLabel = (type: string) => (t.elementTypes as Record<string, string>)[type] || type;
  const edit = (updates: Partial<ReportElement>) => onUpdate(element.id, updates);

  const geometry: { key: "x" | "y" | "width" | "height"; label: string }[] = [
    { key: "x", label: "X" }, { key: "y", label: "Y" },
    { key: "width", label: t.props.width }, { key: "height", label: t.props.height },
  ];

  const formats = element.conditionalFormats || [];
  const patchFormat = (idx: number, patch: Record<string, unknown>) => {
    const next = [...formats];
    next[idx] = { ...formats[idx], ...patch };
    edit({ conditionalFormats: next });
  };

  /** One edge of a format's borders: "none" removes the edge so the element's own one shows. */
  const patchFormatBorder = (idx: number, side: keyof Borders, style: BorderStyle | null, color?: string) => {
    const borders: Borders = { ...(formats[idx].borders ?? {}) };
    if (style === "none") delete borders[side];
    else {
      const prev = borders[side];
      borders[side] = { style: style ?? prev?.style ?? "solid", width: prev?.width ?? 1, color: color ?? prev?.color ?? "#000000" };
    }
    patchFormat(idx, { borders: Object.keys(borders).length > 0 ? borders : undefined });
  };
  const sideLabel: Record<keyof Borders, string> = {
    top: t.props.top, right: t.props.right, bottom: t.props.bottom, left: t.props.left,
  };

  /** Only these element types print `borders` (engine/pdf/index.ts), so only they get border rows. */
  const formatsCanBorder = element.type === "text" || element.type === "rectangle";

  const Editor = typeEditors[element.type];

  return (
    <ExprProvider target={element} onUpdate={onUpdate}>
      <div className="prop-sections">
        <PropSection title={t.props.basic}>
          <PropRow label={t.props.name}>
            <input type="text" className="prop-input" value={element.name} onChange={(e) => edit({ name: e.target.value })} />
          </PropRow>
          <PropRow label={t.props.type}>
            <span className="prop-type-badge">{typeLabel(element.type)}</span>
          </PropRow>
          {/* Geometry can follow the data row as well (e.g. indent by level). */}
          {geometry.map((g) => (
            <PropRow key={g.key} label={g.label} bind={g.key}>
              <LengthInput value={element[g.key]} onChange={(px) => edit({ [g.key]: px })} />
              <span className="prop-unit">{rulerUnit}</span>
            </PropRow>
          ))}
          <PropRow label={t.props.rotation} bind="rotation">
            <input type="number" className="prop-input-sm" value={element.rotation}
              onChange={(e) => edit({ rotation: Number(e.target.value) })} />
            <span className="prop-unit">°</span>
          </PropRow>
          <PropRow label={t.props.visible} bind="visible">
            <PropSwitch checked={element.visible} onChange={(v) => edit({ visible: v })} />
          </PropRow>
          <PropRow label={t.props.locked}>
            <PropSwitch checked={element.locked} onChange={(v) => edit({ locked: v })} />
          </PropRow>
          <PropRow label={t.props.growToBottom}>
            <PropSwitch checked={element.growToBottom === true} onChange={(v) => edit({ growToBottom: v ? true : undefined })} />
          </PropRow>
          {/* FastReport ShiftMode: what this element does when an element above it in the band grows */}
          <PropRow label={t.props.shiftMode}>
            <select className="prop-select" value={element.shiftMode ?? "always"}
              onChange={(e) => edit({ shiftMode: e.target.value === "always" ? undefined : (e.target.value as ShiftMode) })}>
              <option value="always">{t.props.shiftAlways}</option>
              <option value="never">{t.props.shiftNever}</option>
              <option value="whenOverlapped">{t.props.shiftWhenOverlapped}</option>
            </select>
          </PropRow>
        </PropSection>

        {Editor && <Editor element={element} onUpdate={onUpdate} />}

        {/* Each rule: a condition plus the background / font colour / borders applied when it holds. */}
        <PropSection title={t.props.conditionalFormat}>
          {formats.map((cf, idx) => (
            <div key={cf.id} className="conditional-format-item" style={formatItemStyle}>
              <PropRow label={t.props.condition}>
                <input type="text" className="prop-input" value={cf.condition} placeholder="{field} > 100"
                  onChange={(e) => patchFormat(idx, { condition: e.target.value })} />
              </PropRow>
              <PropRow label={t.props.bgColor}>
                <input type="color" className="prop-color" value={cf.backgroundColor || "#ff0000"}
                  onChange={(e) => patchFormat(idx, { backgroundColor: e.target.value })} />
              </PropRow>
              <PropRow label={t.props.fontColor}>
                <input type="color" className="prop-color" value={cf.font?.color || "#333333"}
                  onChange={(e) => patchFormat(idx, { font: { ...cf.font, color: e.target.value } })} />
              </PropRow>
              {formatsCanBorder && (["top", "bottom", "left", "right"] as const).map((side) => (
                <PropRow key={side} label={`${t.props.border} · ${sideLabel[side]}`}>
                  <BorderEdit
                    borderStyle={cf.borders?.[side]?.style}
                    color={cf.borders?.[side]?.color}
                    onStyle={(st) => patchFormatBorder(idx, side, st)}
                    onColor={(c) => patchFormatBorder(idx, side, null, c)}
                  />
                </PropRow>
              ))}
              <button className="prop-btn" style={deleteBtnStyle}
                onClick={() => edit({ conditionalFormats: formats.filter((_, i) => i !== idx) })}>
                {t.props.delete}
              </button>
            </div>
          ))}
          <button className="prop-btn primary"
            onClick={() => edit({ conditionalFormats: [...formats, { id: crypto.randomUUID(), condition: "", backgroundColor: "#ff0000" }] })}>
            {t.props.addCondition}
          </button>
        </PropSection>
      </div>
    </ExprProvider>
  );
}
