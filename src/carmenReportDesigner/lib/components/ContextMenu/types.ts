import type { BandType } from '../../../types';

/** Where the menu appears and what it was opened on. */
export interface ContextMenuState {
  x: number;
  y: number;
  type: 'element' | 'band' | 'canvas';
  elementId?: string;
  bandId?: string;
  bandType?: BandType;
}
