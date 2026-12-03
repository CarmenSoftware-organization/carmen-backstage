import { useEffect, useState } from "react";
import QRCodeLib from "qrcode";
import type { QRCodeElement } from "../../../types";
import { evaluateExpression } from "../../../utils/elementFactory";
import { useT } from "../../i18n";

export interface QRCodeContentProps {
  element: QRCodeElement;
  dataRow?: Record<string, any>;
  renderContext?: any;
  previewMode: boolean;
}

export function QRCodeContent({ element, dataRow, renderContext, previewMode }: QRCodeContentProps) {
  const t = useT();
  const [dataUrl, setDataUrl] = useState("");

  const source = element.value || element.dataField || "";
  const value =
    previewMode && (dataRow || renderContext)
      ? evaluateExpression(source, dataRow, renderContext)
      : element.value;
  // A source that evaluates to empty prints nothing in preview (mirrors the PDF).
  const emptyInPreview = previewMode && !!source && !value;

  useEffect(() => {
    const text = emptyInPreview ? "" : String(value || element.value);
    if (!text) {
      setDataUrl("");
      return;
    }
    let stale = false;
    QRCodeLib.toDataURL(text, {
      errorCorrectionLevel: element.errorLevel,
      width: element.size || 80,
      margin: 1,
    })
      .then((url) => {
        if (!stale) setDataUrl(url);
      })
      .catch(() => {
        if (!stale) setDataUrl("");
      });
    return () => {
      stale = true;
    };
  }, [value, emptyInPreview, element.value, element.errorLevel, element.size]);

  return (
    <div className="qrcode-element-content">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt="QR"
          style={{ maxWidth: "100%", maxHeight: "100%", imageRendering: "pixelated" }}
        />
      ) : emptyInPreview ? null : (
        <span style={{ color: "#94a3b8", fontSize: 11 }}>{t.renderer.qrcode}</span>
      )}
    </div>
  );
}
