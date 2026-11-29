/** On/off slider. */
export interface PropSwitchProps {
  checked: boolean;
  onChange?: (v: boolean) => void;
}

export function PropSwitch({ checked, onChange }: PropSwitchProps) {
  return (
    <label className="prop-switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange?.(e.target.checked)} />
      <span className="switch-slider" />
    </label>
  );
}
