/**
 * Report parameters: named string values (`Param.DateFrom`, `BU.HotelName`, ...) that text
 * expressions read as `[Name]`.
 *
 * `withRenderParams` pins them for one synchronous call (like `withRenderClock`), so a render is
 * reproducible and the pure engine needs no extra argument threading. Outside it the set is empty
 * and render contexts carry no `parameters` at all, which keeps output unchanged.
 */
export type ReportParams = Readonly<Record<string, string>>;

/** Prefix of user-entered Dialog parameters. */
export const PARAM_PREFIX = "Param.";

/** Business-unit keys the host may supply, in display order. Keep in sync with `buKeys` in micro-report service/designer_params.go. */
export const BU_PARAM_KEYS: readonly string[] = [
  "BU.Code",
  "BU.Name",
  "BU.HotelName",
  "BU.HotelAddress",
  "BU.HotelTel",
  "BU.HotelEmail",
  "BU.CompanyName",
  "BU.CompanyAddress",
  "BU.CompanyTel",
  "BU.CompanyEmail",
  "BU.TaxNo",
  "BU.BranchNo",
  "BU.Logo",
];

/** Host-supplied print facts: a QR link and a revision stamp. An absent key reads as "" (the formula engine's param fallback), never as the literal `[Report.QrLink]`; defaulting it into the render context would change golden output. Keep in sync with micro-report. */
export const REPORT_QR_LINK = "Report.QrLink";
export const REPORT_REVISION = "Report.Revision";
export const REPORT_PARAM_KEYS: readonly string[] = [REPORT_QR_LINK, REPORT_REVISION];

const EMPTY: ReportParams = Object.freeze({});
let current: ReportParams = EMPTY;

export function withRenderParams<T>(params: ReportParams, fn: () => T): T {
  const prev = current;
  current = params;
  try {
    return fn();
  } finally {
    current = prev;
  }
}

export function currentRenderParams(): ReportParams {
  return current;
}
