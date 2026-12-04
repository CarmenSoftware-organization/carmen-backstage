import type { ReportElement, ChartElement, ChartAggregate } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";

export interface ChartPropertiesProps {
  element: ChartElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

const AGGREGATES: ChartAggregate[] = ["sum", "count", "avg", "min", "max"];

type ChartSeries = ChartElement["chartData"]["series"][number];

const splitCsv = (text: string): string[] =>
  text.trim() === "" ? [] : text.split(",").map((v) => v.trim());

/** Comma-separated editor; commits on blur so a trailing comma can be typed. */
function CsvInput({ value, onCommit }: { value: string; onCommit: (text: string) => void }) {
  return (
    <input type="text" className="prop-input" key={value} defaultValue={value}
      onBlur={(e) => { if (e.target.value !== value) onCommit(e.target.value); }} />
  );
}

export function ChartProperties({ element, onUpdate }: ChartPropertiesProps) {
  const t = useT();
  const set = (patch: Partial<ChartElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  const setChart = (patch: Partial<ChartElement["chartData"]>) => set({ chartData: { ...element.chartData, ...patch } });
  const series = element.chartData.series;
  const patchSeries = (i: number, patch: Partial<ChartSeries>) =>
    setChart({ series: series.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const aggLabel: Record<ChartAggregate, string> = {
    sum: t.props.aggSum, count: t.props.aggCount, avg: t.props.aggAvg, min: t.props.aggMin, max: t.props.aggMax,
  };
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
      <PropRow label={t.props.chartCategoryField}>
        <input type="text" className="prop-input" value={element.chartData.categoryField ?? ""}
          placeholder={t.props.chartCategoryFieldPlaceholder}
          onChange={(e) => setChart({ categoryField: e.target.value || undefined })} />
      </PropRow>
      <PropRow label={t.props.chartFixedCategories}>
        <CsvInput value={element.chartData.categories.join(", ")}
          onCommit={(text) => setChart({ categories: splitCsv(text) })} />
      </PropRow>
      {series.map((s, i) => (
        <div key={i}>
          <PropRow label={`${t.props.chartSeries} ${i + 1}`}>
            <input type="text" className="prop-input" aria-label={t.props.chartSeriesName} value={s.name}
              placeholder={t.props.chartSeriesName} onChange={(e) => patchSeries(i, { name: e.target.value })} />
            <button type="button" className="band-sort-btn" style={{ width: "auto", padding: "0 6px" }}
              aria-label={t.props.chartRemoveSeries} disabled={series.length <= 1}
              onClick={() => setChart({ series: series.filter((_, j) => j !== i) })}>
              x
            </button>
          </PropRow>
          <PropRow label={t.props.chartValueField}>
            <input type="text" className="prop-input" value={s.valueField ?? ""}
              placeholder={t.props.chartValueFieldPlaceholder}
              onChange={(e) => patchSeries(i, { valueField: e.target.value || undefined })} />
          </PropRow>
          <PropRow label={t.props.chartAggregate}>
            <select className="prop-select" value={s.aggregate ?? "sum"}
              onChange={(e) => patchSeries(i, { aggregate: e.target.value as ChartAggregate })}>
              {AGGREGATES.map((a) => (
                <option key={a} value={a}>{aggLabel[a]}</option>
              ))}
            </select>
          </PropRow>
          <PropRow label={t.props.chartFixedData}>
            <CsvInput value={s.data.join(", ")}
              onCommit={(text) => patchSeries(i, { data: splitCsv(text).map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)) })} />
          </PropRow>
        </div>
      ))}
      <PropRow label="">
        <button type="button" className="band-sort-btn" style={{ width: "auto", padding: "0 6px" }}
          onClick={() => setChart({ series: [...series, { name: `${t.props.chartSeries} ${series.length + 1}`, data: [] }] })}>
          + {t.props.chartAddSeries}
        </button>
      </PropRow>
      <PropRow label={t.props.bgColor} bind="backgroundColor">
        <input type="color" className="prop-color" value={element.backgroundColor}
          onChange={(e) => set({ backgroundColor: e.target.value })} />
      </PropRow>
    </PropSection>
  );
}
