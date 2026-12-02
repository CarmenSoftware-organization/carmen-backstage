import type { SubreportElement } from "../../../types";
import { useT } from "../../i18n";

export interface SubreportContentProps {
  element: SubreportElement;
  dataRow?: Record<string, any>;
  previewMode: boolean;
}

export function SubreportContent({ element, dataRow, previewMode }: SubreportContentProps) {
  const t = useT();
  const params = element.parameters
    ? Object.entries(element.parameters)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ")
    : "";

  if (!previewMode && element.reportId && (!element.masterField || !element.childField)) {
    return (
      <div
        role="alert"
        style={{
          width: "100%",
          height: "100%",
          border: "2px dashed #dc2626",
          borderRadius: 4,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          background: "rgba(220, 38, 38, 0.05)",
          color: "#dc2626",
          fontSize: 11,
          padding: 4,
        }}
      >
        {t.props.subreportNeedFields}
      </div>
    );
  }

  if (!previewMode || !element.reportPath) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          border: "2px dashed #8b5cf6",
          borderRadius: 4,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "rgba(139, 92, 246, 0.05)",
          color: "#8b5cf6",
          fontSize: 13,
        }}
      >
        {t.renderer.subreport(element.reportPath || t.renderer.unbound)}
      </div>
    );
  }
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        border: "1px solid #8b5cf6",
        borderRadius: 4,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(139, 92, 246, 0.05)",
        color: "#7c3aed",
        fontSize: 11,
        padding: 4,
      }}
    >
      <div style={{ fontWeight: "bold", fontSize: 12 }}>{t.renderer.subreport(element.reportPath)}</div>
      {params && <div style={{ fontSize: 10, color: "#a78bfa", marginTop: 2 }}>{t.renderer.params(params)}</div>}
      {dataRow && <div style={{ fontSize: 9, color: "#a78bfa", marginTop: 2 }}>{t.renderer.dataBound}</div>}
    </div>
  );
}
