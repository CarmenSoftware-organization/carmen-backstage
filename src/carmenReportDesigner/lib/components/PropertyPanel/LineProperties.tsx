import type { ReportElement, LineElement, BorderStyle } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";
import { Segmented } from "./Segmented";

export interface LinePropertiesProps {
  element: LineElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function LineProperties({ element, onUpdate }: LinePropertiesProps) {
  const t = useT();
  const set = (patch: Partial<LineElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  return (
    <PropSection title={t.props.lineProps}>
      <PropRow label={t.props.direction}>
        <Segmented value={element.direction} onPick={(d) => set({ direction: d })}
          options={[
            { value: "horizontal", label: t.props.horizontal },
            { value: "vertical", label: t.props.vertical },
            { value: "diagonal", label: t.props.diagonal },
          ]} />
      </PropRow>
      <PropRow label={t.props.color} bind="color">
        <input type="color" className="prop-color" value={element.color} onChange={(e) => set({ color: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.style}>
        <select className="prop-select" value={element.style} onChange={(e) => set({ style: e.target.value as BorderStyle })}>
          <option value="solid">{t.props.solid}</option>
          <option value="dashed">{t.props.dashed}</option>
          <option value="dotted">{t.props.dotted}</option>
        </select>
      </PropRow>
    </PropSection>
  );
}
