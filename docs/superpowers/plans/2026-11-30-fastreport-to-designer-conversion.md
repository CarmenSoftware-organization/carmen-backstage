# FastReport → Carmen Report Designer Conversion Implementation Plan (phase 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duplicating a FastReport template can produce a Carmen Report Designer copy whose layout, data sources and full print header (incl. micro-report's injected BU/filter block) are converted, with every unconverted item listed; header/footer bands can print one-row sources such as `DocHeader`.

**Architecture:** (1) Engine: expose every non-main, non-dataset source's first row as `RenderContext.sources[name]` and resolve `Src.path` fields against it. (2) A pure, DOM-free converter `convertFrx()` under `src/carmenReportDesigner/convert/frx/` producing a `Report` + `ConversionIssue[]`, serialized by `serializeReportXml`. (3) The phase-1 Duplicate dialog gains a "Convert" checkbox and an issue summary. (4) Re-vendor `report-render` into micro-report.

**Tech Stack:** TypeScript (ES5 target, DOM-free engine), React, Bun scripts.

**Spec:** `docs/superpowers/specs/2026-11-30-fastreport-to-designer-conversion-design.md` · depends on phase 1 `docs/superpowers/plans/2026-11-30-report-template-duplicate.md` (must be done first).

## Global Constraints

- **Skip test-writing steps** (user preference): no new `*.test.ts(x)`; verify with `bun run typecheck`, `bun run lint`, `bun run check:report-engine`, existing `bun run test`, and the manual browser checks listed.
- Engine + converter code: DOM-free (no `DOMParser`, `document`, `window`), ES5-safe — no `for…of` over strings/Sets/Maps/typed arrays, no spread of iterables other than arrays.
- `bun run check:report-engine` (frozen goldens) must stay green after the engine change — existing output must not move.
- Units: FRX positions are px @96dpi → copy as is; FRX page size/margins are mm → `Math.round(mm * 96 / 25.4)`.
- All fonts → family `Sarabun`; keep size, bold, italic.
- Source names are kept exactly; `ADMIN_Bu` is not emitted as a source (mapped to the `BU.` layer).
- Copy is created Inactive, non-default (phase 1 rules) with `template_format: "carmen_report_designer"`.
- UI strings via `t()` with EN + TH keys under `pages.reportTemplates.duplicate.convert*`.

## Review Focus

1. A row field and a source share a name prefix (row has `DocHeader` key, or field `DocHeader.X` exists in the row) — row value wins (Task 1 manual check via the golden + one ad-hoc render).
2. A one-row source is empty (`data: []`) — `{DocHeader.X}` prints empty, not the literal `[DocHeader.X]` placeholder.
3. FRX without a `PageHeaderBand` — the baked BU/filter block creates a `pageHeader` band rather than being dropped.
4. Dialog XML empty or unparsable — filter block is skipped and an info issue is recorded; conversion still succeeds.
5. Malformed FRX (not `<Report>` root) — `convertFrx` throws `FrxConvertError`; the dialog shows it and creates nothing.

---

### Task 1: Engine — one-row sources in every band

**Files:**
- Modify: `src/carmenReportDesigner/types/index.ts:282-290` (`RenderContext`)
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts` (every `RenderContext` literal: `makeContext` ~L289, furniture ~L454, and any other `allData:` context literal — find with `trail grep "allData:"`)
- Modify: `src/carmenReportDesigner/utils/formulaEngine.ts:297-303` (`Field` case)

**Interfaces:**
- Produces: `RenderContext.sources?: Record<string, Record<string, any>>`; `oneRowSources(report: Report, mainSourceId: string | undefined): Record<string, Record<string, any>>` exported from `reportRenderer.ts` — every source with `type !== "dataset"` and `id !== mainSourceId`, keyed by `name`, value `data?.[0] ?? {}`.

- [ ] **Step 1:** Add the field and helper; compute once per render (main id = data band's `dataSourceId || dataSources[0]?.id`, as L764 does) and spread `sources` into every context literal. Omit the key entirely when the map is empty (keeps goldens byte-identical).
- [ ] **Step 2:** `Field` resolution order: row → (if `allData` array) context path → **new:** if `path` is `"<name>.<rest>"` and `ctx.sources?.[name]` exists, `getNestedProperty(ctx.sources[name], rest)`, returning `""` when that is `undefined` (Review Focus 2). Image `dataField` needs no change — `resolveImageSrc` already uses `evaluateExpression` (`engine/pdf/image.ts:55`).
- [ ] **Step 3:** `bun run typecheck && bun run lint && bun run check:report-engine && bun run test` → all clean / green, goldens unchanged.
- [ ] **Step 4:** Commit `feat(report-engine): header and footer bands read one-row sources`.

### Task 2: DOM-free FRX reader

**Files:**
- Create: `src/carmenReportDesigner/convert/frx/xmlReader.ts`

**Interfaces:**
- Produces: `interface XNode { tag: string; attrs: Record<string, string>; children: XNode[] }`, `readXml(xml: string): XNode` (root element; skips `<?xml…?>`, comments, whitespace text; decodes `&quot; &amp; &lt; &gt; &apos; &#N; &#xN;` in attribute values; ignores text content), `class FrxConvertError extends Error`. Throws `FrxConvertError` on unbalanced tags.

- [ ] **Step 1:** Implement with an index-based scanner (no regex over the whole document per element; ES5-safe loops).
- [ ] **Step 2:** Smoke check in Node: `bun -e "import {readXml} from './src/carmenReportDesigner/convert/frx/xmlReader.ts'; import fs from 'fs'; for (const f of fs.readdirSync('../reports-backup/report-templates/dev').filter(f=>f.endsWith('.content.xml'))) readXml(fs.readFileSync('../reports-backup/report-templates/dev/'+f,'utf8')); console.log('ok')"` → prints `ok` (all 42 parse).
- [ ] **Step 3:** `bun run typecheck && bun run lint` → clean. Commit `feat(frx-convert): DOM-free FastReport XML reader`.

### Task 3: Converter core — page, bands, elements, sources, text

**Files:**
- Create: `src/carmenReportDesigner/convert/frx/convertFrx.ts`, `src/carmenReportDesigner/convert/frx/text.ts`, `src/carmenReportDesigner/convert/frx/index.ts`

**Interfaces:**
- Consumes: `readXml`, `FrxConvertError` (Task 2); `defaultElement` (`engine/xml/defaults.ts:38`), `normalizeReport`, `serializeReportXml` (`engine/xml`).
- Produces:
  - `type ConversionIssue = { level: "warning" | "info"; band?: string; element?: string; message: string; original?: string }`
  - `convertFrx(frxXml: string, opts: { name: string; dialogXml?: string }): { report: Report; issues: ConversionIssue[]; elementCount: number }` — throws `FrxConvertError` when root tag ≠ `Report`.
  - `convertFrxToXml(...)`: same args, returns `{ xml: string; issues; elementCount }` via `serializeReportXml(normalizeReport(report))`.
  - `convertText(text: string, format: FrxFormat | null, sources: string[]): { content?: string; expression?: string; converted: boolean }` in `text.ts`.

- [ ] **Step 1: `text.ts`** — rules, in order (spec "Text content"):
  - no `[` → `content` as is;
  - `[ADMIN_Bu.Name]` → `[BU.Name]`, `[Page#]` → `PageNumber`, `[TotalPages#]` → `TotalPages`, `[Date]` → `Format(Now(), 'dd/MM/yyyy')`;
  - `[Src.Field]` where `Src` is the main source → `{Field}`; other known source → `{Src.Field}`; `ADMIN_Bu.X` other than Name/BuLogo → not converted;
  - whole text is a single ref → `expression` `={…}` (or `=Format({…}, '#,##0.00')` for `Format="Number"`, `'dd/MM/yyyy'` for `Format="Date"`);
  - literal + refs only (no `? : ( ) == != + &&`) → `=Concat('lit', {A}, 'lit')` (escape `'` as `''`);
  - anything else → `converted: false` (caller keeps original as `content`, font color `#cc0000`, warning issue with `original`).
- [ ] **Step 2: `convertFrx.ts`** — mapping table in the spec's "Converter" section verbatim: page (mm→px, orientation from width > height), bands (`DataHeaderBand` nested in `DataBand` and `ColumnHeaderBand` → `groupHeader repeatOnEveryPage=true` ordered before `data`; `<Sort Expression>` → `sortExpressions` with `[Src.F]` → `F`), `TextObject`/`PictureObject`/`LineObject`/`ShapeObject` per the table, `Border.Lines` (`All`/`Left, Top…`) → `borders`, `Fill.Color` names via a small map (`Silver`→`#c0c0c0`, `Gainsboro`→`#dcdcdc`, `White`, `Black`, else hex/`#RRGGBB` passthrough, unknown → issue), `TableDataSource` → `DataSource type="json"` with `DataType` map (`System.String`→string, `System.Int*|Decimal|Double`→number, `System.DateTime`→date, `System.Boolean`→boolean), DataBand's source `role="main"`; `Total` → the element whose text references `[TotalName]` gets `=Count({…})`/`=Sum({…})` from `TotalType` (default Sum; `Expression` with C# → warning). Unknown FRX element tags → info issue "not converted: <Tag>". Ids: `<frxName>` lower-camel, de-duplicated; zOrder = document order.
- [ ] **Step 3:** Always add one info issue: "Revision, QR and file name are not printed by Carmen Report Designer".
- [ ] **Step 4:** Smoke: `bun -e` script over all 42 backups calling `convertFrxToXml` and then `parseReportXml` on the output; print per-file `elementCount` and warning count → no throw, every output re-parses.
- [ ] **Step 5:** `bun run typecheck && bun run lint` → clean. Commit `feat(frx-convert): convert FastReport layout to CarmenReport`.

### Task 4: Baked print header (BU block + filter block)

**Files:**
- Create: `src/carmenReportDesigner/convert/frx/printHeader.ts`
- Modify: `src/carmenReportDesigner/convert/frx/convertFrx.ts` (call it after bands are built)

**Interfaces:**
- Consumes: Task 3's report under construction, `opts.dialogXml`, `readXml`.
- Produces: `bakePrintHeader(report: Report, opts: { dialogXml?: string; declaresCalculationMethod: boolean }, issues: ConversionIssue[]): void`.

- [ ] **Step 1:** BU block, values copied from micro-report `service/template_filter_inject.go` constants: top `2`, line height `14`, gap `1`, max width `420`, min width `120`, title gap `10`; lines `[BU.HotelName]` (Sarabun 9 bold), `[BU.CompanyName]` (8 bold), `=Concat('Branch No: ', [BU.BranchNo])` (8); width = min(420, leftmost header text on rows 2–47 minus 10), ≥ 120; shift header elements overlapping that box down by the block's height and grow the band. Create a `pageHeader` band if the FRX had none (Review Focus 3).
- [ ] **Step 2:** Filter block top-right (right-aligned, 8pt, width 260, x = page content width − 260): one line per Dialog `<Label Text=…/><Lookup|Date|… Name=…/>` pair → `=Concat('<Label>: ', [Param.<Name>])`; consecutive `XFrom`/`XTo` → one line `=Concat('<Label>: ', [Param.XFrom], ' – ', [Param.XTo])`; plus `Calculation Method: ` line when `declaresCalculationMethod` (main source has a `CalculationMethod` column). Empty/bad dialog → info issue, skip (Review Focus 4).
- [ ] **Step 3:** Re-run the Task 3 smoke script → still no throw. Compare Vendor List Report output by eye with v2's header (`0ee32b54…`): title, BU block, filter block, column header present.
- [ ] **Step 4:** `bun run typecheck && bun run lint` → clean. Commit `feat(frx-convert): bake the injected print header`.

### Task 5: Duplicate dialog — convert option and issue summary

**Files:**
- Modify: `src/pages/reportTemplates/DuplicateTemplateDialog.tsx` (from phase 1)
- Modify: `src/utils/reportTemplatePayload.ts` (phase 1) — add `convertedDuplicatePayload`
- Modify: `src/i18n/en.ts`, `src/i18n/th.ts`

**Interfaces:**
- Consumes: `convertFrxToXml`, `FrxConvertError`, `ConversionIssue` (Task 3); `templateFormat()`; phase-1 `duplicatePayload(source, name)`.
- Produces: `convertedDuplicatePayload(source: ReportTemplate, name: string, xml: string): Partial<ReportTemplate>` = `duplicatePayload(...)` with `content: xml`, `template_format: 'carmen_report_designer'`.

- [ ] **Step 1:** i18n (EN / TH): `duplicate.convertLabel` "Convert to Carmen Report Designer" / "แปลงเป็น Carmen Report Designer"; `duplicate.convertSummary` "{{count}} elements converted, {{warnings}} need fixing" / "แปลงแล้ว {{count}} ชิ้น ต้องแก้เอง {{warnings}} จุด"; `duplicate.convertFailed` "This FastReport file could not be converted: {{detail}}" / "แปลงไฟล์ FastReport นี้ไม่ได้: {{detail}}"; `duplicate.convertAnyway` "Create copy" / "สร้างสำเนา".
- [ ] **Step 2:** When `templateFormat(source) === 'fastreport'`, show a checkbox (checked by default). Submit with it checked = two stages: (a) `getById` + `convertFrxToXml(source.content, { name, dialogXml: source.dialog })` → show summary + scrollable issue list (`max-h-64 overflow-y-auto`; each row: level badge, band/element, message, original in `font-mono text-[11px]`); (b) "Create copy" → `create(convertedDuplicatePayload(...))` → navigate as phase 1. `FrxConvertError` → inline error, nothing created (Review Focus 5). Unchecked = phase-1 behaviour unchanged.
- [ ] **Step 3:** `bun run typecheck && bun run lint && bun run test` → clean / green.
- [ ] **Step 4:** Manual on `http://localhost:3304` (both TH and EN, plus 390px): duplicate **Vendor List Report** with convert → designer opens, preview header shows title + BU block + filter block + column header; duplicate **Stock In Document** → preview shows DocHeader fields in the page header and signature images (needs Task 1); duplicate a report with GroupHeader (e.g. **Store Requisition Detail Report**) → group bands present; unchecked convert still copies as FastReport.
- [ ] **Step 5:** Commit `feat(report-templates): convert FastReport when duplicating`.

### Task 6: Ship the engine to micro-report

**Files:**
- Modify (sibling repo, branch `feature/report-render-one-row-sources` — create it there explicitly, never commit on `main`): `../micro-report/report-render/*`, `../micro-report/report-render.version`

- [ ] **Step 1:** In backstage: `bun run build:report-render -- --out ../micro-report/report-render` → succeeds.
- [ ] **Step 2:** In micro-report: set `REPORT_RENDER_SOURCE=carmen-backstage@<backstage HEAD short sha>` and `REPORT_RENDER_SHA256=$(shasum -a 256 report-render/report-render.mjs | cut -d' ' -f1)`; `go build ./...` → clean.
- [ ] **Step 3:** Commit in micro-report `chore(report-render): one-row sources in header and footer bands`. Do not push or open PRs without the user's go-ahead; note in the hand-off that micro-report deploy is blocked by billing and converted documents print DocHeader fields only after it deploys.

---

**Order:** phase 1 plan (Tasks 1–3) → this plan Tasks 1–6. Tasks 2–4 don't depend on Task 1; Task 5's document check does.
