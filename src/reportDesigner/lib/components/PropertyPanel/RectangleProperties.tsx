import type { ReportElement, RectangleElement } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";

export interface RectanglePropertiesProps {
  element: RectangleElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function RectangleProperties({ element, onUpdate }: RectanglePropertiesProps) {
  const t = useT();
  const set = (patch: Partial<RectangleElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  return (
    <PropSection title={t.props.rectProps}>
      <PropRow label={t.props.fillColor} bind="fillColor">
        <input type="color" className="prop-color" value={element.fillColor} onChange={(e) => set({ fillColor: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.borderColor} bind="borderColor">
        <input type="color" className="prop-color" value={element.borderColor} onChange={(e) => set({ borderColor: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.borderWidth} bind="borderWidth">
        <input type="number" className="prop-input-sm" value={element.borderWidth} onChange={(e) => set({ borderWidth: Number(e.target.value) })} />
      </PropRow>
      <PropRow label={t.props.cornerRadius}>
        <input type="number" className="prop-input-sm" value={element.borderRadius} onChange={(e) => set({ borderRadius: Number(e.target.value) })} />
      </PropRow>
    </PropSection>
  );
}
