import type { ReportElement, QRCodeElement } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";

export interface QRCodePropertiesProps {
  element: QRCodeElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function QRCodeProperties({ element, onUpdate }: QRCodePropertiesProps) {
  const t = useT();
  const set = (patch: Partial<QRCodeElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  return (
    <PropSection title={t.props.qrProps}>
      <PropRow label={t.props.value} bind="value">
        <input type="text" className="prop-input" value={element.value} onChange={(e) => set({ value: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.errorCorrection}>
        <select className="prop-select" value={element.errorLevel}
          onChange={(e) => set({ errorLevel: e.target.value as QRCodeElement["errorLevel"] })}>
          <option value="L">L (7%)</option>
          <option value="M">M (15%)</option>
          <option value="Q">Q (25%)</option>
          <option value="H">H (30%)</option>
        </select>
      </PropRow>
    </PropSection>
  );
}
