# Report Designer honest settings — Phase C (B14 per-row subreport) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A subreport element prints a real child report once per parent data row (master-detail by `masterField`/`childField`), in the browser preview, the browser PDF and micro-report's `report-render`.

**Architecture:** The engine gets the child templates and their rows as a typed `Subreports` map, passed to `paginateReport` (or carried in `data.json` under the reserved key `__subreports`). During band layout a subreport element renders the child's bands for the matching child rows into `subParts` (one part per child band, coordinates relative to the element). A new splitter cuts a subreport at part boundaries, reusing Phase A's `splitBand`. After pagination, `flattenSubreports` turns each subreport into plain elements, so the PDF painter and the preview draw them with no new code. micro-report loads each child template once, runs its main source once with the parent's filters, and puts template + rows into `data.json`.

**Tech Stack:** TypeScript engine (DOM-free) + React designer in carmen-backstage; Go service in micro-report; Node CLI `report-render.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-02-report-designer-honest-settings-design.md` — Phase C section and rules 4, 5 under "Rules settled after the builder check".

**Branches:** backstage `fix/report-designer-honest-settings-c` (cut from Phase B's tip `10a8cac8`, already created; it needs Phase A's `splitBand`). micro-report `chore/report-render-honest-settings-c`, cut from `chore/report-render-honest-settings-b` (Task 6 creates it). Never push; never touch `main`/`prod`.

## Global Constraints

- Engine stays pure TS and DOM-free (`src/carmenReportDesigner/engine/`); micro-report runs the same code via `report-render.mjs`.
- After every engine change: `bun run check:report-engine`; goldens updated only on purpose (`--update <name>`), named in the commit.
- The existing `subreport` golden (a subreport with no `reportId`: the built-in placeholder) must stay byte-identical. No other existing golden may change.
- XML dialect: old templates must keep parsing; new element attributes are optional strings with no default (`OPTIONAL_STRING_KEYS`); the "element defaults frozen" check must still pass without `--update-defaults`.
- Per user preference: no new `*.test.ts` / `*_test.go` files. Run `bun run typecheck`, `bun run lint`, `bun run test`, `bun run check:report-engine` (backstage) and `go build ./... && go vet ./... && go test ./...` (micro-report). Manual check = print fixtures through the CLI and look at the PDF.
- Child page header/footer bands are ignored. Depth is 1: a subreport inside a child prints empty.
- Per-row printing needs both `masterField` and `childField`; without them the subreport prints empty and the designer shows an error on the element.
- Cap: 5 000 child rows per subreport element instance after keying; above it the rows are truncated and a last line says how many were not printed (en `${n} more rows not printed`, th `ไม่ได้พิมพ์อีก ${n} แถว`).
- A missing, unavailable or failing child never fails the parent print: that subreport prints empty, and a warning goes to stderr (CLI) or the zap log (micro-report).
- micro-report: at most 5 subreport templates per parent (`maxSubreports = 5`, same as `maxDatasetSources`); extra ones print empty with a warning (decoration must not block a print).
- Old `report-render` invocations (no `__subreports` key) behave exactly as before.
- DEV is GET-only: never save a template on DEV while checking in the browser.

## Decisions this plan makes (author's calls, not in the spec)

1. **A parent row with no matching child rows prints nothing in the box.** The child's header and summary are skipped too, and the element keeps its design height. A header over zero rows reads like missing data; FastReport's default subreport prints nothing when its data is empty.
2. **Child rows come from the child's main source only.** That is the source of its data band (its `role="main"` source, else the data band's `dataSourceId`, else the first source). A child's own dataset sources are not fetched, so its detail bands print empty. This keeps micro-report at one query per subreport, as the spec says.
3. **Subreports print in list prints only.** micro-report's document prints (`designerDocumentPDF`, caller-supplied data) have no filters to run the child with. A subreport there prints empty and logs a warning.
4. **`reportPath` is reused as the display label.** When a report is picked, the designer stores the template name in `reportPath`, so the canvas shows it without a lookup. The engine never reads `reportPath`.
5. **Keys match by string.** The parent value and the child value both go through `String(value)`, the same as detail bands (`reportRenderer.ts` `detailIndex`). A null or undefined key never matches.

## Review Focus

1. A numeric parent key against a string child key (`12` vs `"12"`) should match. The `subreport-rows` fixture uses a numeric `orderId` in the parent and a string one in the child (Task 1).
2. A long child list in a band with `keepTogether`, or in a multi-column report, should continue in the next column or page and never overflow. The `subreport-rows` fixture has one parent with enough children to cross a page (Task 2).
3. Templates that use the placeholder subreport (no `reportId`) should not change. The `subreport` golden is checked unchanged in every engine task (Tasks 1 and 2).
4. A child that is itself, or that contains a subreport pointing back at the parent, should print without looping. The depth guard prints the inner one empty (Task 1), and micro-report rejects the self-reference (Task 6).
5. An old `report-render` call with a template that has subreports but no `__subreports` should print with those boxes empty and one warning per missing id (Task 3, manual CLI run).

---

### Task 1: Engine renders a child report per parent row

**Files:**
- Create: `src/carmenReportDesigner/engine/subreports.ts`
- Modify: `src/carmenReportDesigner/types/index.ts` (`SubreportElement` ~L231)
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts` (subreport branch in `layoutBandElements` ~L1265; `renderReport` and `renderDesignPage` ~L1026–1054)
- Modify: `src/carmenReportDesigner/engine/paginate.ts`
- Modify: `src/carmenReportDesigner/i18n/en.ts`, `i18n/th.ts` (beside `pageOf`)
- Create: `src/carmenReportDesigner/engine/fixtures/subreport-rows.report.json`, `subreport-rows.data.json`, `golden/subreport-rows.json`

**Interfaces:**
- Produces, in `engine/subreports.ts`:
  - `export interface SubreportSource { report: Report; data?: RowsBySource }`
  - `export type Subreports = Readonly<Record<string, SubreportSource>>` (keyed by `reportId`)
  - `export const SUBREPORTS_KEY = "__subreports"`
  - `export function takeSubreports(data: Record<string, unknown>, warn?: (msg: string) => void): { rows: RowsBySource; subreports: Subreports }` removes `__subreports` from a data object. Each entry is `{ report: Report | string; data?: RowsBySource }`. A string report goes through `parseReportContent`. A bad entry is dropped with `warn(\`subreport "${id}" skipped: ${reason}\`)`.
  - `export function withSubreports<T>(subs: Subreports, fn: () => T): T` and `export function currentSubreports(): Subreports`, shaped like `withRenderParams` in `engine/params.ts`. The scope also owns a per-render cache of child-row indexes keyed by `${reportId}\u0000${childField}`.
  - `export function subreportIds(report: Report): string[]`: distinct non-empty `reportId`s of subreport elements, in order of first appearance.
- Produces on `SubreportElement`: `masterField?: string; childField?: string;` and the render-only `subParts?: { height: number; elements: ReportElement[] }[]`, which the engine sets and never serializes.
- Produces: `paginateReport(report, data?, params?, subreports?)`. When `subreports` is omitted, it calls `takeSubreports(data)` itself, so `check:report-engine` and old callers need no change.
- Produces: `export function flattenSubreports(elements: ReportElement[]): ReportElement[]` in `reportRenderer.ts`.

- [ ] **Step 1: Build the fixture**

The parent `subreport-rows.report.json` has a data band over source `orders` with rows `{orderId: 1}`, `{orderId: 2}`, `{orderId: 3}` (numbers). The band holds a text `{orderId}` and a subreport element `sr` with `reportId: "child-1"`, `masterField: "orderId"`, `childField: "orderId"`, `parameters: {"Who": "{orderId}"}`.

`subreport-rows.data.json` holds `orders` plus `__subreports["child-1"]`:
- `report`: a child Report JSON with a pageHeader band (text "MUST NOT PRINT"), a reportHeader band (text "Lines of [Who]"), a data band over source `lines` (texts `{item}`, `{qty}`), and a reportFooter band (text `Sum([qty])` or the engine's aggregate syntax used in the `groups` fixture).
- `data`: `lines` rows. orderId `"1"` gets 3 rows, `"2"` gets 0 rows, `"3"` gets 2 rows. Child keys are strings on purpose.

- [ ] **Step 2: Run the checker and confirm the new fixture fails**

Run: `bun run check:report-engine`
Expected: every existing fixture passes; `subreport-rows` fails (no golden yet).

- [ ] **Step 3: Implement `engine/subreports.ts` and wire `paginateReport`**

`paginateReport` takes `subreports ?? takeSubreports(data).subreports` and replaces source rows from the remaining `rows` exactly as today. It then runs `renderReportPaginated` inside both `withRenderParams` and `withSubreports`.

- [ ] **Step 4: Render the parts in `layoutBandElements`**

Keep the current placeholder branch unchanged when the element has no `reportId`; this is what keeps the `subreport` golden byte-identical. With a `reportId`:
- Not in `currentSubreports()`, at depth ≥ 1, missing `masterField` or `childField`, a parent key that is null or undefined, or no matching rows: set `subParts = []` and keep the design height. Push no embedded elements.
- Otherwise, the child main source is picked as in Decision 2. Index its rows by `String(row[childField])` once per scope (the cache). The matched rows are sorted and filtered by the child data band's own `sortExpressions` and `filterExpression`.
- Render a copy of the child with its main source data set to the matched rows (first 5 000) and its `pageHeader`/`pageFooter` bands removed. Run the existing `expandBands(child, …, 1)` + `layoutBandElements` pair at depth + 1, with params `{ ...currentRenderParams(), ...evaluatedElementParameters }` as today.
- Each resulting band becomes one part: `{ height: Math.max(band.height, layout.height), elements: layout.elements }`, with element coordinates left relative to the part.
- When rows were cut, append one part holding a text element with the i18n `subreportMoreRows(n)` string.
- Element height = sum of part heights, when that sum is > 0.

- [ ] **Step 5: Implement `flattenSubreports` and call it**

For every subreport element with `subParts`, emit its parts' elements in place of the element itself:
- `x += el.x`, `y += el.y + offsetOfPart`
- `id = \`${el.id}_sub_${partIndex}_${child.id}\``

Drop the subreport element itself. Elements without `subParts`, including the placeholder and its embedded children, pass through unchanged.

Call it on every band of every page in `renderDesignPage` (after `paginateBands`, before `computeVariables`) and on the bands `renderReport` returns. Afterwards `grep -n "subParts" src/carmenReportDesigner/engine/pdf` must find nothing: the painter never sees parts.

- [ ] **Step 6: Write the golden and check every fixture**

Run: `bun run check:report-engine --update subreport-rows && bun run check:report-engine`
Expected: `26 fixtures, 0 failed`. `git diff --stat src/carmenReportDesigner/engine/fixtures/golden` shows only the new `subreport-rows.json`.

Then inspect the golden. Order 1 shows "Lines of 1", 3 item lines and the footer. Order 2's box has no child elements. Order 3 has 2 item lines. No page has "MUST NOT PRINT".

- [ ] **Step 7: Static checks and commit**

Run: `bun run typecheck && bun run lint && bun run test`
Expected: all pass.

```bash
git add src/carmenReportDesigner/engine src/carmenReportDesigner/types/index.ts src/carmenReportDesigner/i18n
git commit -m "feat(report-engine): subreport prints the child report once per parent row (B14)"
```

### Task 2: Subreports split across pages at child-band boundaries

**Files:**
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts` (`SPLITTERS`, `hasSplittable`, `splitBand` ~L440–550)
- Modify: `src/carmenReportDesigner/engine/fixtures/subreport-rows.data.json`, `golden/subreport-rows.json`

**Interfaces:**
- Consumes: `subParts` from Task 1, and `ElementSplitter` / `splitBand` from Phase A.
- Produces: `const splitSubreport: ElementSplitter`, registered as `SPLITTERS.subreport`.

- [ ] **Step 1: Make one parent cross a page**

Give orderId `"3"` 80 child rows in `subreport-rows.data.json`, so its box must continue on page 2. Run `bun run check:report-engine`. Expected: `subreport-rows` FAILs (the golden predates the change), and all others pass.

- [ ] **Step 2: Implement `splitSubreport` and limit splitting to real parts**

Cut after the last whole part that fits in `room`, keeping at least one part in the head (no fit → `null`). Head and tail are clones holding their part slices, each with `height` = sum of its parts.

`hasSplittable` and the `splitBand` candidate filter count a subreport only when it has a non-empty `subParts`. A placeholder subreport therefore never makes a band splittable, and the `subreport` golden stays unchanged.

The child's report header is not repeated on continuations (the spec repeats only table headers).

- [ ] **Step 3: Regenerate and verify**

Run: `bun run check:report-engine --update subreport-rows && bun run check:report-engine`
Expected: `26 fixtures, 0 failed`. Only `golden/subreport-rows.json` changed.

In the golden, order 3's item lines continue at the top of page 2 after the page header. No element bottom on any page is below `height - marginBottom`.

Then render it to PDF and look at both pages:
`bun run src/carmenReportDesigner/cli/report-render.ts src/carmenReportDesigner/engine/fixtures/subreport-rows.report.json src/carmenReportDesigner/engine/fixtures/subreport-rows.data.json -o <scratch>/subreport-rows.pdf --fonts public/report-designer/fonts`
This works only once Task 3 has landed. Until then, the golden inspection is the check, and Task 3 Step 4 repeats the PDF look.

- [ ] **Step 4: Static checks and commit**

Run: `bun run typecheck && bun run lint && bun run test`

```bash
git add src/carmenReportDesigner/engine
git commit -m "feat(report-engine): subreports continue on the next page at child-row boundaries (B14)"
```

### Task 3: `report-render` accepts child templates in `data.json`

**Files:**
- Modify: `src/carmenReportDesigner/cli/report-render.ts` (`run` ~L228–306, `USAGE` ~L42)

**Interfaces:**
- Consumes: `takeSubreports`, `subreportIds`, `Subreports` (Task 1); `usedFamilies` (`engine/fontFamilies.ts`).
- Produces the CLI contract for micro-report: `data.json` may hold `"__subreports": { "<reportId>": { "report": "<CarmenReport XML or legacy JSON, as a string>", "data": { "<childSourceId>": [rows] } } }`. Every other key must still be an array of rows.

- [ ] **Step 1: Relax data validation and take the subreports out**

Run `takeSubreports` on the parsed data before the "every value is an array" check. Warnings go to stderr as `warning: <msg>\n`. Pass the result's `rows` and `subreports` to `paginateReport(report, rows, params, subreports)`.

- [ ] **Step 2: Warn for every subreport that was not provided**

For each id in `subreportIds(report)` that is not a key of `subreports`, print `warning: subreport "<id>" not provided; it prints empty\n`.

- [ ] **Step 3: Load fonts for child reports too**

`loadFonts(..., unique([...usedFamilies(report), ...children.flatMap(usedFamilies)]))`. Add one line to `USAGE` about the `__subreports` key.

- [ ] **Step 4: Manual runs**

1. The Task 2 PDF command → exit 0, no warnings, 2+ pages. Look at the PDF: order 2 has an empty box; order 3 continues on page 2.
2. A copy of the data without `__subreports` → exit 0, one warning `subreport "child-1" not provided; it prints empty`, and the boxes are empty.
3. `__subreports["child-1"].report` set to `"<CarmenReport"` (broken) → exit 0, the warning `subreport "child-1" skipped: …` and then the not-provided warning.
4. `basic` fixture, rendered as before Phase C → exit 0, no new output.

- [ ] **Step 5: Static checks and commit**

Run: `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`

```bash
git add src/carmenReportDesigner/cli/report-render.ts
git commit -m "feat(report-render): child templates and rows under __subreports in data.json (B14)"
```

### Task 4: Designer subreport properties and canvas

**Files:**
- Modify: `src/carmenReportDesigner/engine/xml/defaults.ts` (`OPTIONAL_STRING_KEYS`)
- Modify: `src/carmenReportDesigner/lib/host.tsx`, `lib/CarmenReportDesigner.tsx` (new host props)
- Create: `src/carmenReportDesigner/lib/components/PropertyPanel/SubreportProperties.tsx`
- Modify: `lib/components/PropertyPanel/ElementProperties.tsx` (register `subreport: SubreportProperties`)
- Modify: `lib/components/Elements/SubreportContent.tsx`
- Modify: `i18n/en.ts`, `i18n/th.ts`

**Interfaces:**
- Consumes: `masterField` / `childField` on `SubreportElement` (Task 1).
- Produces new `CarmenReportDesignerProps`, carried on `HostConfig`:
  - `loadSubreportOptions?: () => Promise<{ id: string; name: string }[]>`: designer-format templates the user may pick. The host excludes the template being edited.
  - `loadSubreport?: (id: string) => Promise<Report | null>`: the child template, parsed; `null` when it cannot be loaded.

- [ ] **Step 1: XML keys**

Add `"masterField", "childField"` to `OPTIONAL_STRING_KEYS`. Run `bun run check:report-engine`. Expected: 26 fixtures, 0 failed, and the "element defaults frozen" case still passes (no `--update-defaults`).

- [ ] **Step 2: Host props**

Thread both props through `CarmenReportDesigner` → `HostConfig`, the same way as `datasetOptions`. The standalone/dev playground leaves them undefined.

- [ ] **Step 3: `SubreportProperties`**

Rows use `PropRow`/`PropSection`, styled like `DetailBandBinding`:
- **Report:** a `<select>`. Options load once, on first render of the panel, through `loadSubreportOptions`; show a loading option meanwhile and a "could not load" option on failure. Picking sets `reportId` and `reportPath` = the option name; "none" clears both and both fields.
- **Master field:** fields of the parent's main source; same rule as `DetailBandBinding.masterSrc`.
- **Child field:** fields of the picked child's main source (Decision 2). The child is loaded with `loadSubreport(reportId)` when `reportId` changes.
- **Parameters:** Name / Expression rows with add and remove, writing `parameters`.
- **Error row** (`role="alert"`, the panel's existing error style) when `reportId` is set and either field is empty. Text: en "Pick both a master field and a child field, or this subreport prints nothing." th "เลือกทั้งฟิลด์หลักและฟิลด์ย่อย ไม่เช่นนั้นรายงานย่อยนี้จะไม่พิมพ์อะไรเลย".

Without `loadSubreportOptions` (standalone), the Report row shows the current `reportPath || reportId` read-only, with the hint "Available when opened from Backstage" / "ใช้ได้เมื่อเปิดจาก Backstage".

- [ ] **Step 4: Canvas**

In `SubreportContent`, when `reportId` is set but a field is missing, the box shows the error text above in the error colour instead of the label. Otherwise it shows `t.renderer.subreport(reportPath || reportId)` as today.

Replace the ribbon hint `subreportHint` text with en "Pick the report and master/child fields in the Properties panel" / th "เลือกรายงานและฟิลด์หลัก/ย่อยได้ที่แผงคุณสมบัติ".

- [ ] **Step 5: Static checks and commit**

Run: `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`

```bash
git add src/carmenReportDesigner
git commit -m "feat(report-designer): subreport properties — report, master/child field, parameters (B14)"
```

### Task 5: Preview and browser PDF load the child templates; backstage supplies them

**Files:**
- Modify: `src/carmenReportDesigner/core/reportCore.ts` (`RenderOpts`, `paginateNow` ~L161, `Entry`, font loading in `renderPdf` ~L203)
- Modify: `lib/components/Canvas/Canvas.tsx`, `lib/components/Ribbon/useFileActions.ts` (pass `loadSubreport` from `useHost()`)
- Modify: `src/pages/ReportTemplateEdit.tsx` (beside `loadDatasetOptions` ~L414), `src/pages/reportTemplates/CarmenReportDesignerOverlay.tsx`

**Interfaces:**
- Consumes: `Subreports`, `subreportIds` (Task 1); host props (Task 4); `templateFormat` (`src/utils/designerReport.ts`); `parseReportContent`; `reportTemplateService.getAll/getById`.
- Produces: `RenderOpts.loadSubreport?: (id: string) => Promise<Report | null>`.

- [ ] **Step 1: `reportCore`**

`paginateNow` loads every id in `subreportIds(report)` in parallel through `opts.loadSubreport`. A null result or a throw leaves that id out, and the preview prints it empty. The result is `Subreports` with `data: {}`, so the child's inline sample data is used. Pass it as the 4th argument of `paginateReport`.

Store the children on `Entry`, so `renderPdf` loads fonts for `usedFamilies(report)` ∪ each child's.

- [ ] **Step 2: Callers**

`Canvas.tsx` (preview) and `useFileActions.ts` (Export PDF/Excel) pass `loadSubreport: host.loadSubreport`. Keep the hook dependencies correct, as Canvas already does for `resolveHostData` with a ref.

- [ ] **Step 3: Backstage host**

In `ReportTemplateEdit.tsx`, add `loadSubreportOptions`, a copy of `loadDatasetOptions` with these changes:
- no `template_type` filter
- keep only items where `templateFormat(it) === 'carmen_report_designer'`
- still exclude `it.id === id` and keep `templateAvailableForBu`
- same paging and cap
- toast key `pages.reportTemplates.designer.subreportOptionsFailed`, in en and th

Before relying on the filter, check with a GET (DEV is GET-only, or swagger) that list items carry `template_format` or `content`. If they carry neither, do not filter, and ledger a ruling: micro-report rejects non-designer children anyway.

Add `loadSubreport = async (rid) => { try { const tpl = await reportTemplateService.getById(rid); return parseReportContent(<content field of the GET response>); } catch { return null; } }`, with the response unwrapped the way the page already does for `getById`.

Pass both through `CarmenReportDesignerOverlay` to `CarmenReportDesigner`, for designer templates only.

- [ ] **Step 4: Static checks and commit**

Run: `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`

```bash
git add src/carmenReportDesigner src/pages
git commit -m "feat(report-designer): preview and Export PDF print the picked subreport (B14)"
```

Step 3 of the browser check (pick a child, set fields, preview) is done by the controller after Task 6, on localhost, without saving.

### Task 6: micro-report fetches each child once and passes it to `report-render`

**Files (micro-report, branch `chore/report-render-honest-settings-c` cut from `chore/report-render-honest-settings-b`):**
- Modify: `service/designer_template.go` (beside `designerSources`)
- Modify: `service/designer_render.go` (beside `addDatasetSourceRows` ~L249; call site in `viewDesignerList` ~L170; log-only note in `designerDocumentPDF` ~L268)

**Interfaces:**
- Consumes: `loadAvailable`, `buildRowsForTemplate`, `builtRows`, `designerListData`, `model.ReportTemplate.IsDesigner()`, `ResolvedSourceName()`.
- Consumes: the CLI contract from Task 3 (`data["__subreports"][reportId] = {"report": <content string>, "data": <map from designerListData>}`).
- Produces:
  - `func subreportRefs(content string) ([]string, error)`: distinct non-empty `reportId`s of subreport elements, in order. For XML, any `<Subreport>` start element; for legacy JSON, `elements` values with `"type": "subreport"`. Parse errors wrap `ErrDesignerTemplateInvalid`, like `designerSources`.
  - `const maxSubreports = 5`
  - `func (s *ReportService) addSubreportData(ctx context.Context, tmpl *model.ReportTemplate, buCode string, filters model.ReportFilters, data map[string]any)`. It never returns an error: every failure is a `s.logger.Warn("subreport skipped", zap.String("template_id", …), zap.String("subreport_id", …), zap.String("reason", …))`.

- [ ] **Step 1: Create the branch**

`git -C ../micro-report switch chore/report-render-honest-settings-b && git -C ../micro-report switch -c chore/report-render-honest-settings-c`

- [ ] **Step 2: Implement `subreportRefs` and `addSubreportData`**

For each ref, in order (only the first `maxSubreports`; warn `"more than 5 subreports"` for each extra one):
- skip with a warning if: self-reference (`id == tmpl.ID`); `loadAvailable` error (unavailable or not found); `!ref.IsDesigner()`; `buildRowsForTemplate` error; or `designerListData(ref.Content, ref.ResolvedSourceName(), builtRows(built))` error
- otherwise set `subs[id] = map[string]any{"report": <ref.Content with UTF-8 BOM trimmed>, "data": childData}`

Set `data["__subreports"] = subs` only when `subs` is non-empty, so old payloads stay byte-identical.

- [ ] **Step 3: Call sites**

Call it in `viewDesignerList` right after `addDatasetSourceRows`. In `designerDocumentPDF`, when `subreportRefs` is non-empty, log one warning ("subreports print empty in document prints", Decision 3) and pass nothing.

- [ ] **Step 4: Checks and commit**

Run (in micro-report): `go build ./... && go vet ./... && go test ./...`
Expected: all pass.

```bash
git -C ../micro-report add service/designer_template.go service/designer_render.go
git -C ../micro-report commit -m "feat(designer): fetch subreport templates and rows once per print (B14)"
```

### Task 7: Rebuild `report-render` into micro-report

Run after the final whole-branch review and its fixes, so the bundle contains them. This is the same procedure as Phase B Task 7.

- [ ] **Step 1:** Make sure the backstage tree is clean. Run `bun run build:report-render -- --out ../micro-report/report-render` from backstage.
- [ ] **Step 2:** Update `report-render.version`: `REPORT_RENDER_SOURCE=carmen-backstage@<short sha of backstage HEAD>` and `REPORT_RENDER_SHA256` = the value in `report-render/report-render.sha256`.
- [ ] **Step 3:** Verify the install. Run `REPORT_RENDER_VERSION_FILE=report-render.version sh deploy/install-report-render.sh <scratch>/opt report-render` (sha OK). Then render `subreport-rows` with `<scratch>/opt/report-render … --fonts <scratch>/opt/fonts/sarabun`: exit 0, no warnings.
- [ ] **Step 4:** Commit in micro-report on `chore/report-render-honest-settings-c`: `chore(report-render): rebuild with per-row subreports (honest settings C)`.
