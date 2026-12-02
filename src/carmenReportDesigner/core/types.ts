/** Shapes of the paginated output of the report engine (`paginateReport` in ../engine/paginate). */
import type { ReportElement, RenderContext, PageSettings } from "../types";

export interface RenderedBand {
  bandId: string;
  bandType: string;
  height: number;
  backgroundColor: string;
  elements: ReportElement[];
  dataRow?: Record<string, any>;
  renderContext: RenderContext;
  dataIndex?: number;
  groupKey?: string;
  isGroupBoundary?: boolean;
  /** If true, this band starts a new page */
  pageBreakBefore?: boolean;
  /** If true, this band ends with a new page */
  pageBreakAfter?: boolean;
  /** If true, this group header repeats on every page */
  repeatOnEveryPage?: boolean;
  /** If true, this band should stay on the same page as the next band */
  keepTogether?: boolean;
  /** Column index for multi-column layout (0-based) */
  columnIndex?: number;
  /** Offset inside the content area (px). Set only when the page has more than one column. */
  x?: number;
  y?: number;
  /** Set on the second and later parts of a band that was split across pages (element = the one that continues). */
  continuation?: { elementId: string; part: number };
}

export interface RenderedPage {
  bands: RenderedBand[];
  pageNumber: number;
  totalContentHeight: number;
  /** Paper of the design page this output page came from (pages can differ). */
  pageSettings?: PageSettings;
}

export interface RenderedReport {
  pages: RenderedPage[];
  totalPages: number;
}

