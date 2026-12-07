/** Style dropdown + colour swatch for one border edge. */
import type { BorderStyle } from "../../../types";
import { useT } from "../../i18n";

const BORDER_STYLES: BorderStyle[] = ["none", "solid", "dashed", "dotted"];

export interface BorderEditProps {
  /** `borderStyle` instead of `style` (reserved-looking name, mirrors the Vue prop). */
  borderStyle: BorderStyle | undefined;
  color: string | undefined;
  onStyle?: (s: BorderStyle) => void;
  onColor?: (c: string) => void;
}

export function BorderEdit({ borderStyle, color, onStyle, onColor }: BorderEditProps) {
  const t = useT();
  const names: Record<BorderStyle, string> = {
    none: t.props.none,
    solid: t.props.solid,
    dashed: t.props.dashed,
    dotted: t.props.dotted,
  };
  return (
    <div className="border-config">
      <select className="prop-select-sm" value={borderStyle || "none"} onChange={(e) => onStyle?.(e.target.value as BorderStyle)}>
        {BORDER_STYLES.map((s) => (
          <option key={s} value={s}>
            {names[s]}
          </option>
        ))}
      </select>
      <input type="color" className="prop-color-sm" value={color || "#000000"} onChange={(e) => onColor?.(e.target.value)} />
    </div>
  );
}
