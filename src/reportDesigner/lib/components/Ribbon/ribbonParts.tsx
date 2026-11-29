/** Presentational building blocks of the ribbon (Group, BigButton, SmallButton, Stack). */
import type { ReactNode } from "react";
import { Icon, type IconName } from "../icons";

export interface RibbonGroupProps {
  label: string;
  className?: string;
  children?: ReactNode;
}

/** Captioned group of commands. */
export function RibbonGroup({ label, className, children }: RibbonGroupProps) {
  return (
    <div className={`ribbon-group${className ? ` ${className}` : ""}`} role="group" aria-label={label}>
      <div className="ribbon-group-body">{children}</div>
      <div className="ribbon-group-label">{label}</div>
    </div>
  );
}

export interface RibbonCmdProps {
  icon: IconName;
  label: string;
  title?: string;
  disabled?: boolean;
  /** `undefined` (not false) so aria-pressed is omitted on non-toggle buttons. */
  active?: boolean;
  onClick?: () => void;
}

/** Large command: icon above a (max two line) label. */
export function RibbonBigButton({ icon, label, title, disabled = false, active, onClick }: RibbonCmdProps) {
  return (
    <button
      type="button"
      className={`ribbon-big${active ? " active" : ""}`}
      title={title ?? label}
      disabled={disabled}
      aria-pressed={active}
      onClick={() => onClick?.()}
    >
      <Icon name={icon} size={24} strokeWidth={1.5} />
      <span>{label}</span>
    </button>
  );
}

export interface RibbonSmallButtonProps extends RibbonCmdProps {
  iconOnly?: boolean;
}

/** Compact command; with `iconOnly` the label moves to the tooltip. */
export function RibbonSmallButton({
  icon,
  label,
  title,
  disabled = false,
  active,
  iconOnly = false,
  onClick,
}: RibbonSmallButtonProps) {
  return (
    <button
      type="button"
      className={`ribbon-small${iconOnly ? " icon-only" : ""}${active ? " active" : ""}`}
      title={title ?? label}
      aria-label={iconOnly ? label : undefined}
      disabled={disabled}
      aria-pressed={active}
      onClick={() => onClick?.()}
    >
      <Icon name={icon} size={16} />
      {iconOnly ? null : <span>{label}</span>}
    </button>
  );
}

/** Vertical stack of small commands. */
export function RibbonStack({ children }: { children?: ReactNode }) {
  return <div className="ribbon-stack">{children}</div>;
}
