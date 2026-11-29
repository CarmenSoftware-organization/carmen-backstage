import { useEffect, useState } from "react";
import QRCodeLib from "qrcode";
import type { QRCodeElement } from "../../../types";
import { evaluateExpression } from "../../../utils/elementFactory";
import { useT } from "../../i18n";

export interface QRCodeContentProps {
  element: QRCodeElement;
  dataRow?: Record<string, any>;
  previewMode: boolean;
}

export function QRCodeContent({ element, dataRow, previewMode }: QRCodeContentProps) {
  const t = useT();
  const [dataUrl, setDataUrl] = useState("");

  const value =
    previewMode && dataRow
      ? evaluateExpression(element.value || element.dataField || "", dataRow)
      : element.value;

  useEffect(() => {
    const text = String(value || element.value);
    if (!text) return;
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
  }, [value, element.value, element.errorLevel, element.size]);

  return (
    <div className="qrcode-element-content">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt="QR"
          style={{ maxWidth: "100%", maxHeight: "100%", imageRendering: "pixelated" }}
        />
      ) : (
        <span style={{ color: "#94a3b8", fontSize: 11 }}>{t.renderer.qrcode}</span>
      )}
    </div>
  );
}
