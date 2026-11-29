import type { ReportElement, ChartElement } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";

export interface ChartPropertiesProps {
  element: ChartElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function ChartProperties({ element, onUpdate }: ChartPropertiesProps) {
  const t = useT();
  const set = (patch: Partial<ChartElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  const setChart = (patch: Partial<ChartElement["chartData"]>) => set({ chartData: { ...element.chartData, ...patch } });
  return (
    <PropSection title={t.props.chartProps}>
      <PropRow label={t.props.chartType}>
        <select className="prop-select" value={element.chartData.chartType}
          onChange={(e) => setChart({ chartType: e.target.value as ChartElement["chartData"]["chartType"] })}>
          <option value="bar">{t.props.barChart}</option>
          <option value="line">{t.props.lineChart}</option>
          <option value="pie">{t.props.pieChart}</option>
          <option value="area">{t.props.areaChart}</option>
        </select>
      </PropRow>
      <PropRow label={t.props.title} bind="chartData.title">
        <input type="text" className="prop-input" value={element.chartData.title || ""}
          onChange={(e) => setChart({ title: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.bgColor} bind="backgroundColor">
        <input type="color" className="prop-color" value={element.backgroundColor}
          onChange={(e) => set({ backgroundColor: e.target.value })} />
      </PropRow>
    </PropSection>
  );
}
