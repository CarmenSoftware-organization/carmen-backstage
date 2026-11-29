/** Bold / italic / underline buttons. */
import type { FontConfig } from "../../../types";

export interface StyleButtonsProps {
  font?: Partial<FontConfig>;
  onToggle?: (key: "bold" | "italic" | "underline") => void;
}

export function StyleButtons({ font, onToggle }: StyleButtonsProps) {
  return (
    <div className="prop-btn-row">
      <button className={`prop-style-btn ${font?.bold ? "active" : ""}`} onClick={() => onToggle?.("bold")}>
        <strong>B</strong>
      </button>
      <button className={`prop-style-btn ${font?.italic ? "active" : ""}`} onClick={() => onToggle?.("italic")}>
        <em>I</em>
      </button>
      <button className={`prop-style-btn ${font?.underline ? "active" : ""}`} onClick={() => onToggle?.("underline")}>
        <u>U</u>
      </button>
    </div>
  );
}
