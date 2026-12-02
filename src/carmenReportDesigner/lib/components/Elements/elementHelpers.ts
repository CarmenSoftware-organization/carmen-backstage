/** Shared binding/format helpers for ElementRenderer and its content components. */
import type { ReportElement } from "../../../types";

/** "{name}" or "[name]" -> "name". */
export function cleanFieldName(field: string): string {
  return field.trim().replace(/^[{[]\s*/, "").replace(/\s*[}\]]$/, "");
}

/** A string that is nothing but one field reference, e.g. "{name}". */
export const FIELD_REF = /^\{[^{}]+\}$/;

/** What an element is bound to in design mode (null when static). */
export function getBinding(
  el: ReportElement,
): { kind: "expression" | "field"; source: string } | null {
  const loose = el as { expression?: string; dataField?: string; content?: string };

  const expression = loose.expression?.trim();
  if (expression) return { kind: "expression", source: expression };

  const field = loose.dataField?.trim();
  if (field) return { kind: "field", source: cleanFieldName(field) };

  const content = loose.content?.trim();
  if (el.type === "text" && content && FIELD_REF.test(content)) {
    return { kind: "field", source: cleanFieldName(content) };
  }
  // A formula now lives in `content` (expression is folded into it on load).
  if (el.type === "text" && content && content.charAt(0) === "=") {
    return { kind: "expression", source: content };
  }

  const perProp = Object.entries(el.expressions ?? {}).filter(([, v]) => v?.trim());
  if (perProp.length > 0) {
    return {
      kind: "expression",
      source: perProp.map(([k, v]) => `${k}: ${v}`).join("; "),
    };
  }
  return null;
}

/** Turn a raw image value (URL, data URI or bare base64) into an <img> src. */
export function formatImageSrc(src: string): string {
  if (!src) return "";
  const s = src.trim();
  if (/^(data:|https?:\/\/|blob:)/.test(s)) return s;

  // Bare base64: recognise the format from the first characters.
  if (s.startsWith("iVBORw")) return `data:image/png;base64,${s}`;
  if (s.startsWith("/9j/")) return `data:image/jpeg;base64,${s}`;
  if (s.startsWith("R0lGOD")) return `data:image/gif;base64,${s}`;
  if (s.startsWith("PHN2")) return `data:image/svg+xml;base64,${s}`;
  // Long unrecognised base64-looking blob: assume PNG.
  if (/^[A-Za-z0-9+/=]+$/.test(s) && s.length > 50) return `data:image/png;base64,${s}`;
  return s;
}
