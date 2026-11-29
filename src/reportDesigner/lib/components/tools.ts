/**
 * Tool list shared by the left toolbox and the ribbon's Insert tab.
 * `shortcut` is the digit key Designer listens for.
 */
import type { ElementType } from '../../types';
import type { IconName } from './icons';

export type ToolType = ElementType | 'select';

export const ELEMENT_TOOLS: { type: ToolType; icon: IconName; shortcut?: string }[] = [
  { type: 'select', icon: 'select', shortcut: '1' },
  { type: 'text', icon: 'text', shortcut: '2' },
  { type: 'rectangle', icon: 'rectangle', shortcut: '3' },
  { type: 'line', icon: 'line', shortcut: '4' },
  { type: 'image', icon: 'image' },
  { type: 'table', icon: 'table', shortcut: '5' },
  { type: 'barcode', icon: 'barcode' },
  { type: 'qrcode', icon: 'qrcode' },
  { type: 'chart', icon: 'chart' },
  { type: 'subreport', icon: 'subreport' },
  { type: 'crosstab', icon: 'crosstab' },
];
