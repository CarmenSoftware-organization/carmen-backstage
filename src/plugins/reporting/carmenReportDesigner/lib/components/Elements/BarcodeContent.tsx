import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import type { BarcodeElement } from "../../../types";
import { evaluateExpression } from "../../../utils/elementFactory";

export interface BarcodeContentProps {
  element: BarcodeElement;
  dataRow?: Record<string, any>;
  previewMode: boolean;
}

export function BarcodeContent({ element, dataRow, previewMode }: BarcodeContentProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  const value =
    previewMode && dataRow
      ? evaluateExpression(element.value || element.dataField || "", dataRow)
      : element.value;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !element.value) return;
    const text = String(value || element.value);
    try {
      JsBarcode(svg, text, {
        // JsBarcode has no "QR" format.
        format: element.format === "QR" ? "CODE128" : element.format,
        width: 2,
        height: 50,
        displayValue: element.showText,
        fontSize: 10,
        margin: 2,
      });
    } catch {
      // The chosen symbology can't encode this value: retry as CODE128.
      try {
        JsBarcode(svg, text, {
          format: "CODE128",
          width: 2,
          height: 50,
          displayValue: element.showText,
          margin: 2,
        });
      } catch {
        /* nothing encodable */
      }
    }
  }, [element.value, element.format, element.showText, value]);

  return (
    <div className="barcode-element-content">
      <svg ref={svgRef} />
    </div>
  );
}
