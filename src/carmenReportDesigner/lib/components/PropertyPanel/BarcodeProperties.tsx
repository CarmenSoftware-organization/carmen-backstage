import type { ReportElement, BarcodeElement } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";
import { PropSwitch } from "./PropSwitch";

export interface BarcodePropertiesProps {
  element: BarcodeElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function BarcodeProperties({ element, onUpdate }: BarcodePropertiesProps) {
  const t = useT();
  const set = (patch: Partial<BarcodeElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  return (
    <PropSection title={t.props.barcodeProps}>
      <PropRow label={t.props.value} bind="value">
        <input type="text" className="prop-input" value={element.value} onChange={(e) => set({ value: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.format}>
        <select className="prop-select" value={element.format}
          onChange={(e) => set({ format: e.target.value as BarcodeElement["format"] })}>
          <option value="CODE128">CODE128</option>
          <option value="EAN13">EAN13</option>
          <option value="CODE39">CODE39</option>
        </select>
      </PropRow>
      <PropRow label={t.props.displayText}>
        <PropSwitch checked={element.showText} onChange={(v) => set({ showText: v })} />
      </PropRow>
    </PropSection>
  );
}
