import type { ReportElement, CrossTabElement } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";

export interface CrossTabPropertiesProps {
  element: CrossTabElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function CrossTabProperties({ element, onUpdate }: CrossTabPropertiesProps) {
  const t = useT();
  const set = (patch: Partial<CrossTabElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  return (
    <PropSection title={t.props.crosstabProps}>
      <PropRow label={t.props.rowField}>
        <input type="text" className="prop-input" value={element.rowField} onChange={(e) => set({ rowField: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.columnField}>
        <input type="text" className="prop-input" value={element.columnField} onChange={(e) => set({ columnField: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.valueField}>
        <input type="text" className="prop-input" value={element.valueField} onChange={(e) => set({ valueField: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.aggregation}>
        <select className="prop-select" value={element.valueFunction}
          onChange={(e) => set({ valueFunction: e.target.value as CrossTabElement["valueFunction"] })}>
          <option value="sum">{t.props.sum}</option>
          <option value="count">{t.props.count}</option>
          <option value="avg">{t.props.avg}</option>
          <option value="min">{t.props.min}</option>
          <option value="max">{t.props.max}</option>
        </select>
      </PropRow>
    </PropSection>
  );
}
