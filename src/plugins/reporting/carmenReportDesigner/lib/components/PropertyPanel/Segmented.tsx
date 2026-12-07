/** Segmented button group. */
export interface SegmentedProps<V extends string> {
  options: { value: V; label: string }[];
  value: V | undefined;
  onPick?: (v: V) => void;
}

export function Segmented<V extends string>({ options, value, onPick }: SegmentedProps<V>) {
  return (
    <div className="prop-toggle-group">
      {options.map((o) => (
        <button key={o.value} className={`toggle-btn ${value === o.value ? "active" : ""}`} onClick={() => onPick?.(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
