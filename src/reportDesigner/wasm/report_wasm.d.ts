/* tslint:disable */
 

/**
 * One input, paginated once: keeps the `RenderInput` and its `RenderedReport` so the preview
 * pages, the image list and the PDF all come from the very same pagination (same `now`, same
 * data). Call `free()` when done.
 */
export class RenderSession {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Image sources the PDF will draw, as a JSON array of strings (see the free `imageSources`).
     */
    imageSources(): string;
    constructor(input_json: string);
    /**
     * The `RenderedReport` as JSON.
     */
    pagesJson(): string;
    renderPdf(assets: WasmAssets): Uint8Array;
}

/**
 * Font and image bytes handed to the renderer.
 */
export class WasmAssets {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `style`: "normal" | "bold" | "italic" | "bolditalic".
     */
    addFont(family: string, style: string, bytes: Uint8Array | number[]): void;
    /**
     * `src` must be a value returned by `imageSources`.
     */
    addImage(src: string, bytes: Uint8Array | number[]): void;
    constructor();
}

/**
 * Image sources the PDF stage will draw (sorted, deduplicated, normalized): a JSON array of
 * strings. Fetch exactly these and register each with `WasmAssets.addImage` under the same key.
 *
 * `rendered_json` is accepted for API symmetry with `renderPdf` but not read: the rendered
 * report carries state that does not survive JSON (row references used by running
 * aggregates), so the core re-paginates `input_json`, which is deterministic.
 */
export function imageSources(input_json: string, _rendered_json: string): string;

/**
 * Paginates the report; returns the `RenderedReport` as JSON.
 */
export function paginate(input_json: string): string;

/**
 * Renders the PDF. See `imageSources` for why `rendered_json` is not read.
 */
export function renderPdf(input_json: string, _rendered_json: string, assets: WasmAssets): Uint8Array;

/**
 * Runs once when the module is instantiated: a Rust panic is reported on `console.error` with its
 * message and location instead of an opaque `RuntimeError: unreachable`. The instance is not
 * reliably usable after a panic (the trap skips destructors); the JS bridge says so.
 */
export function start(): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_rendersession_free: (a: number, b: number) => void;
    readonly __wbg_wasmassets_free: (a: number, b: number) => void;
    readonly imageSources: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly paginate: (a: number, b: number) => [number, number, number, number];
    readonly renderPdf: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly rendersession_imageSources: (a: number) => [number, number, number, number];
    readonly rendersession_new: (a: number, b: number) => [number, number, number];
    readonly rendersession_pagesJson: (a: number) => [number, number, number, number];
    readonly rendersession_renderPdf: (a: number, b: number) => [number, number, number, number];
    readonly start: () => void;
    readonly wasmassets_addFont: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly wasmassets_addImage: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasmassets_new: () => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
