/**
 * Bridge to the Rust report-core compiled to WASM.
 *
 * The WASM package is loaded lazily on the first call so the app's startup does not fetch it.
 * Data fetching (`getDataSourceData`) and asset fetching (fonts, images) stay here in JS; the
 * core does pagination and PDF drawing and gives byte-identical PDFs to the `report-render` CLI.
 */
import type { Report } from "../types";
import { getDataSourceData } from "../utils/dataRegistry";
import { getLocale, type Locale } from "../i18n/locale";
import type { RenderedReport } from "./types";

type WasmModule = typeof import("../wasm/report_wasm");

let wasmPromise: Promise<WasmModule> | null = null;

/** Base URL (always ending in "/") for the WASM binary and fonts; null until `configureAssets` runs. */
let assetBase: string | null = null;

/**
 * Sets where the WASM binary (`report_wasm_bg.wasm`) and fonts (`fonts/sarabun/`) are served from.
 * A missing trailing "/" is added. One base per page: the first caller wins and a later different
 * base is logged and ignored, so the WASM and the fonts can never come from different places.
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

function loadWasm(): Promise<WasmModule> {
  if (!wasmPromise) {
    const base = assetBase;
    wasmPromise = import("../wasm/report_wasm").then(async (m) => {
      await (base === null ? m.default() : m.default({ module_or_path: `${base}report_wasm_bg.wasm` }));
      return m;
    });
    // a failed load (offline, deploy in progress) must be retryable
    wasmPromise.catch(() => {
      wasmPromise = null;
    });
  }
  return wasmPromise;
}

/**
 * A Rust panic traps the WASM instance (`RuntimeError: unreachable`, with the panic message on
 * `console.error` through the panic hook). The instance is not reliably usable afterwards, so the
 * cached load promise is dropped (the next call goes through `loadWasm()` again) and the user is
 * told to reload. Note wasm-bindgen's `init` returns the already-created instance, so only a page
 * reload gives a truly fresh one.
 */
function guardTrap<T>(run: () => T): T {
  const fail = (e: unknown): never => {
    if (typeof WebAssembly !== "undefined" && e instanceof WebAssembly.RuntimeError) {
      wasmPromise = null;
      throw new Error(`The report engine crashed (${e.message}); reload the page before trying again.`);
    }
    throw e;
  };
  try {
    const r = run();
    return r instanceof Promise ? (r.catch(fail) as T) : r;
  } catch (e) {
    return fail(e);
  }
}

/** The fonts the CLI registers by default (`--fonts public/fonts/sarabun`): same family, styles and files. */
const FONT_FILES: ReadonlyArray<readonly [style: "normal" | "bold" | "italic" | "bolditalic", file: string]> = [
  ["normal", "Sarabun-Regular.ttf"],
  ["bold", "Sarabun-Bold.ttf"],
  ["italic", "Sarabun-Italic.ttf"],
  ["bolditalic", "Sarabun-BoldItalic.ttf"],
];

/** Same limits as the CLI defaults. */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 64 * 1024 * 1024;

const IMAGE_FETCH_CONCURRENCY = 6;

async function fetchImage(src: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length > MAX_IMAGE_BYTES ? null : bytes;
  } catch {
    // unreachable / CORS-blocked image: the core draws nothing for a missing image
    return null;
  }
}

let fontCache: Promise<Array<[string, Uint8Array]>> | null = null;

function loadFonts(): Promise<Array<[string, Uint8Array]>> {
  if (!fontCache) {
    const base = `${assetBase ?? import.meta.env.BASE_URL}fonts/sarabun/`;
    fontCache = Promise.all(
      FONT_FILES.map(async ([style, file]) => {
        const res = await fetch(base + file);
        if (!res.ok) throw new Error(`cannot load font ${file}: HTTP ${res.status}`);
        return [style, new Uint8Array(await res.arrayBuffer())] as [string, Uint8Array];
      }),
    );
    fontCache.catch(() => {
      fontCache = null;
    });
  }
  return fontCache;
}

/**
 * Dev hook (development builds only in backstage): setting
 * `localStorage.reportCoreNow` (ISO timestamp) and/or `localStorage.reportCoreTz`
 * (IANA zone) pins the render clock/time zone so designer PDFs can be compared
 * byte-for-byte with `report-render --now ... --tz ...`. Unset = real clock.
 */
function devOverride(key: string, valid: (v: string) => boolean): string | undefined {
  // Backstage: debug-only code stays out of production (CLAUDE.md rule 7).
  if (process.env.NODE_ENV !== "development") return undefined;
  let v: string | null = null;
  try {
    v = localStorage.getItem(key);
  } catch {
    return undefined;
  }
  if (!v) return undefined;
  if (!valid(v)) {
    console.warn(`report-core: ignoring invalid localStorage.${key} = ${JSON.stringify(v)}`);
    return undefined;
  }
  if (!warnedOverride) {
    warnedOverride = true;
    console.warn("report-core: dev override active (localStorage.reportCoreNow / reportCoreTz); output is not using the real clock/time zone.");
  }
  return v;
}
let warnedOverride = false;

const validNow = (v: string) => !Number.isNaN(Date.parse(v));
const validTz = (v: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: v });
    return true;
  } catch {
    return false;
  }
};

/**
 * The browser's own zone for the render, or "UTC" when it is not one the core's tz database
 * accepts (Chrome can report `Etc/Unknown`, or an id Intl knows but IANA does not).
 */
function browserTimeZone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return tz && tz !== "Etc/Unknown" && validTz(tz) ? tz : "UTC";
}

/** Optional host hooks. `hostData` supplies rows for `type === "host"` sources; a rejection propagates like a failing API source. */
export interface RenderOpts {
  hostData?: (key: string) => Promise<Record<string, unknown>[]>;
  /** Locale of the calling instance; falls back to the module-global one. */
  locale?: Locale;
}

/** Everything the core needs, as the WASM `RenderInput` JSON. */
async function buildInput(report: Report, opts: RenderOpts = {}): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const ds of report.dataSources) {
    if (ds.type === "json") data[ds.id] = ds.data || [];
    else if (ds.type === "host") data[ds.id] = (await opts.hostData?.(ds.id)) ?? [];
    else data[ds.id] = await getDataSourceData(ds.id);
  }
  return JSON.stringify({
    report,
    data,
    parameters: {},
    now: devOverride("reportCoreNow", validNow) ?? new Date().toISOString(),
    timeZone: devOverride("reportCoreTz", validTz) ?? browserTimeZone(),
    locale: opts.locale ?? getLocale(),
  });
}

type Rows = Record<string, any>[];

/**
 * `session.pagesJson()` writes each distinct row list once (`shared`) and the bands refer to
 * them by index (`allDataIdx` / `groupDataIdx` / `pageDataIdx`), which keeps the JSON linear in
 * the data size. Re-link into the plain `RenderedReport` shape, with the lists shared by
 * reference between bands.
 */
function parsePages(json: string): RenderedReport {
  const { shared, pages, totalPages } = JSON.parse(json) as {
    shared: Rows[];
    pages: any[];
    totalPages: number;
  };
  for (const page of pages) {
    for (const band of page.bands) {
      const ctx = band.renderContext;
      ctx.allData = shared[ctx.allDataIdx];
      delete ctx.allDataIdx;
      if (ctx.groupDataIdx !== undefined) {
        ctx.groupData = shared[ctx.groupDataIdx];
        delete ctx.groupDataIdx;
      }
      if (ctx.pageDataIdx !== undefined) {
        ctx.pageData = shared[ctx.pageDataIdx];
        delete ctx.pageDataIdx;
      }
    }
  }
  return { pages, totalPages } as RenderedReport;
}

interface Entry {
  session: InstanceType<WasmModule["RenderSession"]>;
  report: Report;
  /** Exports currently reading the session; it is freed only once they are done. */
  pins: number;
  /** The preview let go of the session while an export still pinned it. */
  released: boolean;
}

/** The session behind each preview result, so the PDF reuses the exact same input and pagination. */
const sessions = new WeakMap<RenderedReport, Entry>();
/** The preview the user currently sees (see `markLive`). */
let latest: RenderedReport | null = null;

/** Paginates the report (data from json sources, or API / database sources through the registry). */
export async function paginate(report: Report, opts: RenderOpts = {}): Promise<RenderedReport> {
  const [wasm, input] = await Promise.all([loadWasm(), buildInput(report, opts)]);
  const session = guardTrap(() => new wasm.RenderSession(input));
  try {
    const rendered = guardTrap(() => parsePages(session.pagesJson()));
    sessions.set(rendered, { session, report, pins: 0, released: false });
    return rendered;
  } catch (e) {
    try {
      session.free();
    } catch {
      // after a trap free() can throw too; keep the original error
    }
    throw e;
  }
}

/**
 * Paginates for one-shot consumers (Excel export). Never registers as the live preview, so it
 * cannot displace the preview's session that Export PDF reuses; the session is freed immediately.
 */
export async function paginateDetached(report: Report, opts: RenderOpts = {}): Promise<RenderedReport> {
  const [wasm, input] = await Promise.all([loadWasm(), buildInput(report, opts)]);
  const session = guardTrap(() => new wasm.RenderSession(input));
  try {
    return guardTrap(() => parsePages(session.pagesJson()));
  } finally {
    try {
      session.free();
    } catch {
      // after a trap free() can throw; do not mask the original error
    }
  }
}

/**
 * Marks `rendered` (a result of `paginate`) as the live preview that Export PDF reuses. The
 * caller does this only once it has accepted the result, so an older, slower pagination that
 * finishes after a newer one can never displace it.
 */
export function markLive(rendered: RenderedReport): void {
  if (sessions.has(rendered)) latest = rendered;
}

/** Frees the WASM session held for a preview result. Call when the preview is replaced or closed. */
export function releaseSession(rendered: RenderedReport): void {
  const entry = sessions.get(rendered);
  if (!entry) return;
  sessions.delete(rendered);
  if (latest === rendered) latest = null;
  entry.released = true;
  // an export in flight still needs it: the last export to finish frees it
  if (entry.pins === 0) entry.session.free();
}

/**
 * Renders the PDF. With the preview's `rendered` (or, when omitted, the live preview of this same
 * `report`) the PDF comes from that preview's exact input and pagination: same clock, same data.
 * Without a live preview the input is built and paginated once, here.
 */
export async function renderPdf(report: Report, rendered?: RenderedReport, opts: RenderOpts = {}): Promise<Uint8Array> {
  const wasm = await loadWasm();
  const fonts = await loadFonts();
  const target = rendered ?? (latest && sessions.get(latest)?.report === report ? latest : null);
  const reuse = target ? sessions.get(target) : undefined;
  // pin in the same tick as the lookup: the preview may release the session at any later await
  if (reuse) reuse.pins++;
  let own: InstanceType<WasmModule["RenderSession"]> | undefined;
  let assets: InstanceType<WasmModule["WasmAssets"]> | undefined;
  try {
    if (!reuse) {
      const input = await buildInput(report, opts);
      own = guardTrap(() => new wasm.RenderSession(input));
    }
    const session = reuse ? reuse.session : own!;
    assets = new wasm.WasmAssets();
    for (const [style, bytes] of fonts) assets.addFont("Sarabun", style, bytes);

    // Exactly the list the core will draw, under the keys the core looks them up by. Fetches run
    // up to IMAGE_FETCH_CONCURRENCY ahead, but each result is consumed strictly in list order and
    // accepted / skipped against the byte budget at once (bytes are dropped right away), which is
    // exactly the decision sequence of the CLI's sequential loop. Memory held: the accepted bytes
    // (<= MAX_TOTAL_IMAGE_BYTES) plus at most IMAGE_FETCH_CONCURRENCY images in flight.
    const sources: string[] = JSON.parse(session.imageSources());
    const pending = new Map<number, Promise<Uint8Array | null>>();
    const start = (i: number) => {
      if (i < sources.length) pending.set(i, fetchImage(sources[i]));
    };
    for (let i = 0; i < IMAGE_FETCH_CONCURRENCY; i++) start(i);
    let total = 0;
    for (let i = 0; i < sources.length; i++) {
      const bytes = await pending.get(i)!;
      pending.delete(i);
      start(i + IMAGE_FETCH_CONCURRENCY);
      if (!bytes || total + bytes.length > MAX_TOTAL_IMAGE_BYTES) continue;
      total += bytes.length;
      assets!.addImage(sources[i], bytes);
    }
    return guardTrap(() => session.renderPdf(assets!));
  } finally {
    assets?.free();
    own?.free();
    if (reuse && --reuse.pins === 0 && reuse.released) reuse.session.free();
  }
}
