/**
 * @file LengthInput.tsx
 * @description Text field for px-based lengths. The user types and reads the
 * value in the display unit chosen for the rulers (cm / mm / px); the stored
 * value is always px.
 */
import { useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react";
import { PX_PER_UNIT } from "../../../store/designerState";
import { formatLength } from "../../../utils/units";
import { useDesignerStore } from "../../store";

/** Accepts half-typed decimals such as "", "-", "1." or ".5" (dot or comma). */
const PARTIAL_NUMBER = /^-?\d*[.,]?\d*$/;

export interface LengthInputProps {
  /** Length in px (storage unit). */
  value: number;
  /** Default `prop-input-sm`. */
  className?: string;
  /** Receives the new length in px. */
  onChange?: (px: number) => void;
}

export function LengthInput({ value, className = "prop-input-sm", onChange }: LengthInputProps) {
  const rulerUnit = useDesignerStore((s) => s.rulerUnit);
  // While focused we show exactly what was typed; otherwise the formatted prop.
  const [typed, setTyped] = useState<string | null>(null);
  const shown = typed ?? formatLength(value, rulerUnit);

  const onType = (e: ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    if (!PARTIAL_NUMBER.test(text)) return; // controlled input: rejected character is dropped
    setTyped(text);
    const parsed = parseFloat(text.replace(",", "."));
    if (Number.isFinite(parsed)) {
      onChange?.(Math.round(parsed * PX_PER_UNIT[rulerUnit] * 100) / 100);
    }
  };

  const onFocus = (e: FocusEvent<HTMLInputElement>) => {
    setTyped(formatLength(value, rulerUnit));
    e.target.select();
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className}
      value={shown}
      onFocus={onFocus}
      onBlur={() => setTyped(null)}
      onChange={onType}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
