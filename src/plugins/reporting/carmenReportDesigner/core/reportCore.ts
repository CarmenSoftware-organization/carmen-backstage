/**
 * Browser bridge to the pure-TypeScript report engine (src/plugins/reporting/carmenReportDesigner/engine).
 *
 * The engine itself is DOM-free and is the same code report-render runs on the server, so the
 * preview, Export PDF and micro-report's PDF come from one pagination and one PDF writer.
 * What stays here is the browser's part: fetching data (API / database / host sources), the
 * Sarabun fonts and images, and keeping the preview's pagination for Export PDF to reuse.
 */
import type { DataSource, Report } from "../types";
import { getDataSourceData } from "../utils/dataRegistry";
import { getLocale, setCurrentLocale, type Locale } from "../i18n/locale";
import { paginateReport, type RowsBySource } from "../engine/paginate";
import { subreportIds, type Subreports } from "../engine/subreports";
import { withRenderClock } from "../engine/clock";
import { type ReportParams } from "../engine/params";
import { imageSources, renderPdf as renderEnginePdf, type FontSet } from "../engine/pdf";
import { FALLBACK_FAMILY, FONT_FAMILIES, fontFileName, usedFamilies, type FontFamilyDef } from "../engine/fontFamilies";
import { fetchImagesWithinBudget } from "../engine/images";
import type { RenderedReport } from "./types";

/** Base URL (always ending in "/") for the fonts; null until `configureAssets` runs. */
let assetBase: string | null = null;

/**
 * Sets where the fonts (`fonts/<family>/`) are served from. A missing trailing "/" is added. One
 * base per page: the first caller wins and a later different base is ignored.
 */
export function configureAssets(baseUrl: string): void {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  if (assetBase === null) {
    assetBase = base;
  } else if (assetBase !== base) {
    if (process.env.NODE_ENV === "development") {
      console.error(`report-designer: one assetBaseUrl per page; keeping ${assetBase}, ignoring ${base}`);
    }
  }
}

const familyCache = new Map<string, Promise<FontSet>>();

/** Fetches the styles the catalogue lists for one family; a failed load is retryable. */
function loadFamily(def: FontFamilyDef): Promise<FontSet> {
  let p = familyCache.get(def.name);
  if (!p) {
    const base = `${assetBase ?? import.meta.env.BASE_URL}fonts/${def.dir}/`;
    p = Promise.all(
      def.styles.map(async (style) => {
        const file = fontFileName(def, style);
        const res = await fetch(base + file);
        if (!res.ok) throw new Error(`cannot load font ${file}: HTTP ${res.status}`);
        return [style, new Uint8Array(await res.arrayBuffer())] as const;
      }),
    ).then((entries) => Object.fromEntries(entries) as unknown as FontSet);
    familyCache.set(def.name, p);
    p.catch(() => {
      if (familyCache.get(def.name) === p) familyCache.delete(def.name);
    });
  }
  return p;
}

/**
 * Loads Sarabun (a failure rejects) plus each other requested family. A family that fails to load
 * is left out of `families` and prints as Sarabun.
 */
async function loadFonts(families: string[]): Promise<{ fonts: FontSet; families: Record<string, FontSet> }> {
  const wanted = FONT_FAMILIES.filter((f) => f.name === FALLBACK_FAMILY || families.includes(f.name));
  const results = await Promise.all(
    wanted.map(async (def) => {
      try {
        return [def.name, await loadFamily(def)] as const;
      } catch (e) {
        if (def.name === FALLBACK_FAMILY) throw e;
        if (process.env.NODE_ENV === "development") {
          console.error(`report-designer: font family "${def.name}" failed to load; printing it with ${FALLBACK_FAMILY}`, e);
        }
        return null;
      }
    }),
  );
  const out: Record<string, FontSet> = {};
  for (const r of results) if (r) out[r[0]] = r[1];
  return { fonts: out[FALLBACK_FAMILY], families: out };
}

/**
 * Dev hook (development builds only): `localStorage.reportCoreNow` (ISO instant) pins the render
 * clock so a designer PDF can be compared with `report-render --now ...`. Unset = real clock.
 */
function devNow(): string | undefined {
  if (process.env.NODE_ENV !== "development") return undefined;
  try {
    const v = localStorage.getItem("reportCoreNow");
    return v && !Number.isNaN(Date.parse(v)) ? v : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Optional host hooks. `hostData` supplies rows for `type === "host"` sources, and preview rows for
 * `json` sources that embed none (never stored on the source); a rejection propagates like a failing API source.
 */
export interface RenderOpts {
  hostData?: (key: string) => Promise<Record<string, unknown>[]>;
  /** Locale of the calling instance; falls back to the module-global one. */
  locale?: Locale;
  /** Preview-only report parameters (`Param.*`, `BU.*`); never written into the report. */
  parameters?: ReportParams;
  /** Child template of a per-row subreport; null / a throw leaves that subreport empty in the print. */
  loadSubreport?: (id: string) => Promise<Report | null>;
}

/**
 * Rows of one data source, resolved exactly as a render resolves them: inline json, host rows,
 * or API / database through the registry. The Data panel's preview table reads through this too.
 */
export async function loadSourceRows(ds: DataSource, opts: RenderOpts = {}): Promise<Record<string, any>[]> {
  if (ds.type === "json") {
    // Embedded rows win; a row-less source borrows the host's preview rows for it, if any.
    return ds.data?.length ? ds.data : opts.hostData ? ((await opts.hostData(ds.id)) ?? []) : [];
  }
  if (ds.type === "host" || ds.type === "dataset") return (await opts.hostData?.(ds.id)) ?? [];
  return getDataSourceData(ds.id);
}

/** Rows for every data source (see `loadSourceRows`). */
async function loadRows(report: Report, opts: RenderOpts): Promise<RowsBySource> {
  const data: RowsBySource = {};
  await Promise.all(
    report.dataSources.map(async (ds) => {
      data[ds.id] = await loadSourceRows(ds, opts);
    }),
  );
  return data;
}

/**
 * The engine reads labels ("Page 1 of 2", formats) from the module-global locale; render under
 * the calling instance's locale and put the global back, synchronously, so instances with
 * different locales never see each other's.
 */
function underLocale<T>(locale: Locale | undefined, fn: () => T): T {
  const prev = getLocale();
  if (!locale || locale === prev) return fn();
  setCurrentLocale(locale);
  try {
    return fn();
  } finally {
    setCurrentLocale(prev);
  }
}

interface Entry {
  report: Report;
  locale: Locale;
  /** Child templates the pagination used, so Export PDF loads their fonts too. */
  subreports: Subreports;
}

/** The input behind each preview result, so Export PDF reuses the exact same pagination. */
const results = new WeakMap<RenderedReport, Entry>();
/** The preview the user currently sees (see `markLive`). */
let latest: RenderedReport | null = null;

/** Loads every picked child template; a missing or failing one is left out (its subreport prints empty). */
async function loadSubreports(report: Report, opts: RenderOpts): Promise<Subreports> {
  const ids = opts.loadSubreport ? subreportIds(report) : [];
  const out: Record<string, { report: Report; data: RowsBySource }> = {};
  await Promise.all(
    ids.map(async (id) => {
      try {
        const child = await opts.loadSubreport!(id);
        if (child) out[id] = { report: child, data: {} };
      } catch {
        // unavailable child: that subreport prints empty
      }
    }),
  );
  return out;
}

async function paginateNow(report: Report, opts: RenderOpts): Promise<{ rendered: RenderedReport; subreports: Subreports }> {
  const [data, subreports] = await Promise.all([loadRows(report, opts), loadSubreports(report, opts)]);
  const locale = opts.locale ?? getLocale();
  const rendered = underLocale(locale, () => withRenderClock({ now: devNow() }, () => paginateReport(report, data, opts.parameters, subreports)));
  return { rendered, subreports };
}

/** Paginates the report (data from json sources, or API / database / host sources). */
export async function paginate(report: Report, opts: RenderOpts = {}): Promise<RenderedReport> {
  const { rendered, subreports } = await paginateNow(report, opts);
  results.set(rendered, { report, locale: opts.locale ?? getLocale(), subreports });
  return rendered;
}

/** Paginates for one-shot consumers (Excel export); never becomes the live preview. */
export function paginateDetached(report: Report, opts: RenderOpts = {}): Promise<RenderedReport> {
  return paginateNow(report, opts).then((r) => r.rendered);
}

/**
 * Marks `rendered` (a result of `paginate`) as the live preview that Export PDF reuses. The
 * caller does this only once it has accepted the result, so an older, slower pagination that
 * finishes after a newer one can never displace it.
 */
export function markLive(rendered: RenderedReport): void {
  if (results.has(rendered)) latest = rendered;
}

/** Forgets a preview result. Call when the preview is replaced or closed. */
export function releaseSession(rendered: RenderedReport): void {
  results.delete(rendered);
  if (latest === rendered) latest = null;
}

/**
 * Renders the PDF. With the preview's `rendered` (or, when omitted, the live preview of this same
 * `report`) the PDF draws exactly that pagination: same clock, same data. Without a live preview
 * the report is paginated once, here.
 */
export async function renderPdf(report: Report, rendered?: RenderedReport, opts: RenderOpts = {}): Promise<Uint8Array> {
  const target = rendered ?? (latest && results.get(latest)?.report === report ? latest : null);
  const fresh = target ? null : await paginateNow(report, opts);
  const pages = target ?? fresh!.rendered;
  const subreports = (target ? results.get(target)?.subreports : fresh!.subreports) ?? {};
  const locale = (target && results.get(target)?.locale) ?? opts.locale ?? getLocale();
  const wanted = new Set(usedFamilies(report));
  for (const sub of Object.values(subreports)) for (const f of usedFamilies(sub.report)) wanted.add(f);
  const [{ fonts, families }, images] = await Promise.all([loadFonts(Array.from(wanted)), fetchImagesWithinBudget(imageSources(report, pages), browserFetch)]);
  // [Date] / NOW() drawn by the PDF stage read the same clock source as the pagination
  return underLocale(locale, () => withRenderClock({ now: devNow() }, () => renderEnginePdf(report, pages, { fonts, families, images })));
}

/** Browser image fetch: same-origin or CORS-enabled URLs and data: URIs; anything else is skipped. */
async function browserFetch(src: string, maxBytes: number): Promise<Uint8Array | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length > maxBytes ? null : bytes;
  } catch {
    // unreachable / CORS-blocked image: the PDF draws nothing for a missing image
    return null;
  }
}
