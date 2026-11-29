/** Collapsible category with a disclosure arrow. */
import { useContext, useState, type ReactNode } from "react";
import { ForceOpenContext } from "./exprContext";

export interface PropSectionProps {
  title: string;
  defaultOpen?: boolean;
  children?: ReactNode;
}

export function PropSection({ title, defaultOpen = true, children }: PropSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const forceOpen = useContext(ForceOpenContext);
  const shown = open || forceOpen;
  return (
    <div className="prop-section">
      <div className="prop-section-header" onClick={() => setOpen((o) => !o)}>
        <span className="prop-section-arrow">{open ? "▾" : "▸"}</span> {title}
      </div>
      {shown && <div className="prop-section-body">{children}</div>}
    </div>
  );
}
