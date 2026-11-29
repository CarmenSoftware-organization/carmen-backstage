/**
 * Display-unit helpers. Geometry is stored in px at 96 DPI; the rulers and
 * status bar convert to whichever unit the user chose.
 */
import { PX_PER_UNIT, type RulerUnit } from '../store/designerState';

/** Format a px length in the given unit with a sensible number of decimals. */
export function formatLength(px: number, unit: RulerUnit): string {
  const v = px / PX_PER_UNIT[unit];
  if (unit === 'cm') return v.toFixed(2);
  if (unit === 'mm') return v.toFixed(1);
  return String(Math.round(v));
}
