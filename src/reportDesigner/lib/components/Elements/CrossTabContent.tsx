import type { CSSProperties } from "react";
import type { CrossTabElement } from "../../../types";
import { computeCrossTab } from "../../../utils/crossTab";
import { useDesignerStore } from "../../store";
import { useT } from "../../i18n";

export interface CrossTabContentProps {
  element: CrossTabElement;
  dataRow?: Record<string, any>;
  previewMode: boolean;
}

const headerStyle: CSSProperties = {
  border: "1px solid #93c5fd",
  padding: "3px 6px",
  backgroundColor: "#dbeafe",
  color: "#1e40af",
  fontWeight: "bold",
  textAlign: "center",
  fontSize: "11px",
  whiteSpace: "nowrap",
};
const cellStyle: CSSProperties = {
  border: "1px solid #d0d5dd",
  padding: "2px 6px",
  textAlign: "right",
  fontSize: "11px",
  whiteSpace: "nowrap",
};
const totalStyle: CSSProperties = { ...cellStyle, fontWeight: "bold", color: "#1e40af" };
const grandStyle: CSSProperties = { ...totalStyle, color: "#1e3a8a", background: "#dbeafe" };

export function CrossTabContent({ element, previewMode }: CrossTabContentProps) {
  const t = useT();
  // The pivot reads the first data source in full, not just the current row.
  const sourceData = useDesignerStore((s) => s.report.dataSources[0]?.data);
  const data = sourceData || [];

  const { rowField, columnField, valueField, valueFunction } = element;
  const configured = !!(rowField && columnField && valueField);
  const result =
    !previewMode || !configured || data.length === 0
      ? null
      : computeCrossTab(data, rowField, columnField, valueField, valueFunction);

  const funcLabel: Record<string, string> = t.aggregate;
  const label = funcLabel[valueFunction] || t.aggregate.sum;
  const digits = valueFunction === "avg" ? 2 : 0;
  const show = (v: unknown) => (typeof v === "number" ? v.toFixed(digits) : (v as any));

  if (!previewMode || !configured) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          border: "2px dashed #f59e0b",
          borderRadius: 4,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "rgba(245, 158, 11, 0.05)",
          color: "#d97706",
          fontSize: 12,
          gap: 4,
        }}
      >
        <div style={{ fontWeight: "bold" }}>{t.renderer.crosstab}</div>
        <div style={{ fontSize: 10, color: "#92400e" }}>
          {t.renderer.crosstabFields(rowField || "-", columnField || "-", valueField || "-")}
        </div>
      </div>
    );
  }
  if (!result) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#d97706",
          fontSize: 12,
        }}
      >
        {t.renderer.noData}
      </div>
    );
  }
  return (
    <div className="table-element-content" style={{ overflow: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "auto", fontSize: 11 }}>
        <thead>
          <tr>
            <th style={headerStyle}>{rowField}</th>
            {result.columnHeaders.map((ch) => (
              <th key={ch} style={headerStyle}>
                {ch}
              </th>
            ))}
            <th style={headerStyle}>{label}</th>
          </tr>
        </thead>
        <tbody>
          {result.rowHeaders.map((rh, ri) => (
            <tr key={rh}>
              <td style={cellStyle}>{rh}</td>
              {result.columnHeaders.map((ch, ci) => (
                <td key={ch} style={cellStyle}>
                  {typeof result.values[ri]?.[ci] === "number"
                    ? show(result.values[ri][ci])
                    : (result.values[ri]?.[ci] ?? "")}
                </td>
              ))}
              <td style={totalStyle}>{show(result.rowTotals[ri])}</td>
            </tr>
          ))}
          <tr style={{ background: "#eff6ff" }}>
            <td style={totalStyle}>{label}</td>
            {result.columnTotals.map((ct, ci) => (
              <td key={ci} style={totalStyle}>
                {show(ct)}
              </td>
            ))}
            <td style={grandStyle}>{show(result.grandTotal)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
