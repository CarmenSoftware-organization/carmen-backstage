/** What every element painter shares for one render. */
import type { jsPDF } from "jspdf";
import type { Report } from "../../types";
import type { FontBook } from "./fonts";
import type { PdfAssets } from "./index";

export type PdfLocale = "th" | "en";

export interface PreparedImage {
  alias: string;
  format: "PNG" | "JPEG" | "WEBP";
  /** Encoded bytes (a GIF is re-wrapped as an RGBA PNG so its transparency survives). */
  data: Uint8Array;
}

export interface Painter {
  pdf: jsPDF;
  fonts: FontBook;
  assets: PdfAssets;
  report: Report;
  locale: PdfLocale;
  /** Height of the page being painted, in pt (needed to conjugate extra transforms with jsPDF's y flip). */
  pageHeightPt: number;
  /**
   * Decoded images by normalized src for the whole render: a logo drawn in every data band is
   * decoded once (`null` = undecodable, remembered too).
   */
  images: Map<string, PreparedImage | null>;
}
