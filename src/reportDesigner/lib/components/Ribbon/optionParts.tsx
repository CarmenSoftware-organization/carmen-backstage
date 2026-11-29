/**
 * Small presentational pieces shared by ElementOptions: a caption, a select
 * driven by [value, label] pairs, a toggle button and an svg glyph.
 */
import type { ReactNode } from "react";

/** Caption in front of a control. */
export function OptLabel({ children }: { children?: ReactNode }) {
  return <span className="options-label">{children}</span>;
}

export interface OptPickProps {
  value: string;
  choices: [string, string][];
  narrow?: boolean;
  onChange?: (value: string) => void;
}

/** Small select driven by [value, label] pairs. */
export function OptPick({ value, choices, narrow = false, onChange }: OptPickProps) {
  return (
    <select className={`opt-select${narrow ? " narrow" : ""}`} value={value} onChange={(e) => onChange?.(e.target.value)}>
      {choices.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

export interface OptToggleProps {
  on: boolean;
  title: string;
  onClick?: () => void;
  children?: ReactNode;
}

/** Toggle button used for B / I / U, alignment and the like. */
export function OptToggle({ on, title, onClick, children }: OptToggleProps) {
  return (
    <button className={`opt-btn toggle${on ? " active" : ""}`} title={title} onClick={() => onClick?.()}>
      {children}
    </button>
  );
}

/** Plain svg glyph for the text alignment buttons. */
export function OptAlignGlyph({ d }: { d: string }) {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d={d} />
    </svg>
  );
}
