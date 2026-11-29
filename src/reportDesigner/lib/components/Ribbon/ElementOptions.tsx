/**
 * Quick type-specific controls for the ribbon's Format group, shown when
 * exactly one element is selected (font and colours for text, chart type,
 * barcode format, table size, ...).
 */
import { useShallow } from "zustand/react/shallow";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import type {
  ReportElement, CrossTabElement, TextElement, BarcodeElement, QRCodeElement,
  ChartElement, TableElement, LineElement, RectangleElement, ImageElement,
} from "../../../types";
import { useT } from "../../i18n";
import { OptLabel, OptPick, OptToggle, OptAlignGlyph } from "./optionParts";

const newId = () => crypto.randomUUID?.() ?? Date.now().toString();

const FONT_FAMILIES = ["Microsoft YaHei", "SimSun", "SimHei", "KaiTi", "Arial", "Times New Roman", "Courier New"];
const fontChoices = FONT_FAMILIES.map((f): [string, string] => [f, f]);

export function ElementOptions({ element }: { element: ReportElement }) {
  const api = useDesignerStoreApi();
  const t = useT();
  const fieldNames = useDesignerStore(
    useShallow((s) => s.report.dataSources.flatMap((ds) => ds.fields.map((f) => f.name))),
  );

  /** Partial update of the current element. */
  const upd = (patch: Partial<ReportElement>) => api.getState().updateElement(element.id, patch);

  const fieldChoices: [string, string][] = [
    ["", "--"],
    ...(fieldNames.length > 0 ? fieldNames : [t.options.addDataSourceFirst]).map((n): [string, string] => [n, n]),
  ];
  const aggregateChoices: [string, string][] = [
    ["sum", t.options.sum],
    ["count", t.options.count],
    ["avg", t.options.avg],
    ["min", t.options.min],
    ["max", t.options.max],
  ];

  if (element.type === "crosstab") {
    const crosstab = element as CrossTabElement;
    return (
      <>
        <OptLabel>{t.options.rowField}</OptLabel>
        <OptPick value={crosstab.rowField} choices={fieldChoices} onChange={(v) => upd({ rowField: v } as Partial<CrossTabElement>)} />
        <OptLabel>{t.options.columnField}</OptLabel>
        <OptPick value={crosstab.columnField} choices={fieldChoices} onChange={(v) => upd({ columnField: v } as Partial<CrossTabElement>)} />
        <OptLabel>{t.options.valueField}</OptLabel>
        <OptPick value={crosstab.valueField} choices={fieldChoices} onChange={(v) => upd({ valueField: v } as Partial<CrossTabElement>)} />
        <OptLabel>{t.options.aggregate}</OptLabel>
        <OptPick
          narrow
          value={crosstab.valueFunction}
          choices={aggregateChoices}
          onChange={(v) => upd({ valueFunction: v as CrossTabElement["valueFunction"] } as Partial<CrossTabElement>)}
        />
      </>
    );
  }

  if (element.type === "text") {
    const text = element as TextElement;
    const setFont = (patch: Partial<TextElement["font"]>) =>
      upd({ font: { ...text.font, ...patch } } as Partial<TextElement>);
    const setAlign = (a: TextElement["horizontalAlign"]) => upd({ horizontalAlign: a } as Partial<TextElement>);
    return (
      <>
        <OptLabel>{t.options.font}</OptLabel>
        <OptPick value={text.font.family} choices={fontChoices} onChange={(v) => setFont({ family: v })} />
        <OptLabel>{t.options.size}</OptLabel>
        <input
          className="opt-input narrow"
          type="number"
          value={text.font.size}
          min={6}
          max={72}
          onChange={(e) => setFont({ size: Number(e.target.value) || 12 })}
        />
        <OptToggle on={!!text.font.bold} title={t.options.bold} onClick={() => setFont({ bold: !text.font.bold })}><b>B</b></OptToggle>
        <OptToggle on={!!text.font.italic} title={t.options.italic} onClick={() => setFont({ italic: !text.font.italic })}><i>I</i></OptToggle>
        <OptToggle on={!!text.font.underline} title={t.options.underline} onClick={() => setFont({ underline: !text.font.underline })}><u>U</u></OptToggle>
        <OptLabel>{t.options.color}</OptLabel>
        <input className="opt-color" type="color" value={text.font.color} onChange={(e) => setFont({ color: e.target.value })} />
        <OptLabel>{t.options.align}</OptLabel>
        <OptToggle on={text.horizontalAlign === "left"} title={t.options.alignLeft} onClick={() => setAlign("left")}>
          <OptAlignGlyph d="M17 10H3M21 6H3M21 14H3M17 18H3" />
        </OptToggle>
        <OptToggle on={text.horizontalAlign === "center"} title={t.options.alignCenter} onClick={() => setAlign("center")}>
          <OptAlignGlyph d="M18 10H6M21 6H3M21 14H3M18 18H6" />
        </OptToggle>
        <OptToggle on={text.horizontalAlign === "right"} title={t.options.alignRight} onClick={() => setAlign("right")}>
          <OptAlignGlyph d="M21 10H7M21 6H3M21 14H3M21 18H7" />
        </OptToggle>
      </>
    );
  }

  if (element.type === "barcode") {
    const barcode = element as BarcodeElement;
    return (
      <>
        <OptLabel>{t.options.format}</OptLabel>
        <OptPick
          narrow
          value={barcode.format}
          choices={[["CODE128", "CODE128"], ["EAN13", "EAN13"], ["CODE39", "CODE39"]]}
          onChange={(v) => upd({ format: v as BarcodeElement["format"] } as Partial<BarcodeElement>)}
        />
        <OptLabel>{t.options.value}</OptLabel>
        <input
          className="opt-input"
          value={barcode.value}
          placeholder={t.options.barcodeValue}
          onChange={(e) => upd({ value: e.target.value } as Partial<BarcodeElement>)}
        />
        <OptToggle on={!!barcode.showText} title={t.options.showText} onClick={() => upd({ showText: !barcode.showText } as Partial<BarcodeElement>)}>Aa</OptToggle>
      </>
    );
  }

  if (element.type === "qrcode") {
    const qrcode = element as QRCodeElement;
    return (
      <>
        <OptLabel>{t.options.errorCorrection}</OptLabel>
        <OptPick
          narrow
          value={qrcode.errorLevel}
          choices={[["L", "L (7%)"], ["M", "M (15%)"], ["Q", "Q (25%)"], ["H", "H (30%)"]]}
          onChange={(v) => upd({ errorLevel: v as QRCodeElement["errorLevel"] } as Partial<QRCodeElement>)}
        />
        <OptLabel>{t.options.value}</OptLabel>
        <input
          className="opt-input"
          value={qrcode.value}
          placeholder={t.options.qrContent}
          onChange={(e) => upd({ value: e.target.value } as Partial<QRCodeElement>)}
        />
      </>
    );
  }

  if (element.type === "chart") {
    const chart = element as ChartElement;
    const setChartData = (patch: Partial<ChartElement["chartData"]>) =>
      upd({ chartData: { ...chart.chartData, ...patch } } as Partial<ChartElement>);
    return (
      <>
        <OptLabel>{t.options.type}</OptLabel>
        <OptPick
          narrow
          value={chart.chartData.chartType}
          choices={[
            ["bar", t.options.barChart],
            ["line", t.options.lineChart],
            ["pie", t.options.pieChart],
            ["area", t.options.areaChart],
          ]}
          onChange={(v) => setChartData({ chartType: v as ChartElement["chartData"]["chartType"] })}
        />
        <OptLabel>{t.options.title}</OptLabel>
        <input
          className="opt-input"
          value={chart.chartData.title ?? ""}
          placeholder={t.options.chartTitle}
          onChange={(e) => setChartData({ title: e.target.value })}
        />
        <OptLabel>{t.options.background}</OptLabel>
        <input className="opt-color" type="color" value={chart.backgroundColor} onChange={(e) => upd({ backgroundColor: e.target.value } as Partial<ChartElement>)} />
      </>
    );
  }

  if (element.type === "table") {
    const table = element as TableElement;
    const setColumnCount = (raw: string) => {
      const n = Math.max(1, Number(raw) || 1);
      const columns = table.tableData.columns.slice(0, n);
      while (columns.length < n) columns.push({ id: newId(), width: 80 });
      upd({ tableData: { ...table.tableData, columns } } as Partial<TableElement>);
    };
    const setRowCount = (raw: string) => {
      const n = Math.max(1, Number(raw) || 1);
      const rows = table.tableData.rows.slice(0, n);
      while (rows.length < n) rows.push({ id: newId(), height: 30, isHeader: false });
      upd({ tableData: { ...table.tableData, rows } } as Partial<TableElement>);
    };
    return (
      <>
        <OptLabel>{t.options.columns}</OptLabel>
        <input className="opt-input narrow" type="number" min={1} max={20} value={table.tableData.columns.length} onChange={(e) => setColumnCount(e.target.value)} />
        <OptLabel>{t.options.rows}</OptLabel>
        <input className="opt-input narrow" type="number" min={1} max={100} value={table.tableData.rows.length} onChange={(e) => setRowCount(e.target.value)} />
        <OptToggle on={!!table.repeatHeader} title={t.options.repeatHeader} onClick={() => upd({ repeatHeader: !table.repeatHeader } as Partial<TableElement>)}>
          {t.options.repeatHeader}
        </OptToggle>
      </>
    );
  }

  if (element.type === "line") {
    const line = element as LineElement;
    return (
      <>
        <OptLabel>{t.options.direction}</OptLabel>
        <OptPick
          narrow
          value={line.direction}
          choices={[
            ["horizontal", t.options.horizontal],
            ["vertical", t.options.vertical],
            ["diagonal", t.options.diagonal],
          ]}
          onChange={(v) => upd({ direction: v as LineElement["direction"] } as Partial<LineElement>)}
        />
        <OptLabel>{t.options.lineWidth}</OptLabel>
        <input className="opt-input narrow" type="number" min={1} max={10} value={line.lineWidth} onChange={(e) => upd({ lineWidth: Number(e.target.value) || 1 } as Partial<LineElement>)} />
        <OptLabel>{t.options.color}</OptLabel>
        <input className="opt-color" type="color" value={line.color} onChange={(e) => upd({ color: e.target.value } as Partial<LineElement>)} />
        <OptLabel>{t.options.style}</OptLabel>
        <OptPick
          narrow
          value={line.style}
          choices={[
            ["solid", t.options.solid],
            ["dashed", t.options.dashed],
            ["dotted", t.options.dotted],
          ]}
          onChange={(v) => upd({ style: v as LineElement["style"] } as Partial<LineElement>)}
        />
      </>
    );
  }

  if (element.type === "rectangle") {
    const rectangle = element as RectangleElement;
    return (
      <>
        <OptLabel>{t.options.fill}</OptLabel>
        <input className="opt-color" type="color" value={rectangle.fillColor} onChange={(e) => upd({ fillColor: e.target.value } as Partial<RectangleElement>)} />
        <OptLabel>{t.options.border}</OptLabel>
        <input className="opt-color" type="color" value={rectangle.borderColor} onChange={(e) => upd({ borderColor: e.target.value } as Partial<RectangleElement>)} />
        <OptLabel>{t.options.lineWidth}</OptLabel>
        <input className="opt-input narrow" type="number" min={0} max={10} value={rectangle.borderWidth} onChange={(e) => upd({ borderWidth: Number(e.target.value) || 0 } as Partial<RectangleElement>)} />
        <OptLabel>{t.options.cornerRadius}</OptLabel>
        <input className="opt-input narrow" type="number" min={0} max={100} value={rectangle.borderRadius} onChange={(e) => upd({ borderRadius: Number(e.target.value) || 0 } as Partial<RectangleElement>)} />
      </>
    );
  }

  if (element.type === "image") {
    const image = element as ImageElement;
    return (
      <>
        <OptLabel>{t.options.fit}</OptLabel>
        <OptPick
          narrow
          value={image.objectFit}
          choices={[
            ["contain", t.options.contain],
            ["cover", t.options.cover],
            ["fill", t.options.stretch],
          ]}
          onChange={(v) => upd({ objectFit: v as ImageElement["objectFit"] } as Partial<ImageElement>)}
        />
      </>
    );
  }

  // Subreport: nothing here, the property panel has the settings
  if (element.type === "subreport") {
    return <span className="options-hint">{t.options.subreportHint}</span>;
  }
  return null;
}
