# FastReport → Carmen Report Designer bulk "v2" conversion — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a button on `/report-templates` that creates an Inactive `<name> v2` Carmen Report Designer copy of every FastReport template, then shows a summary and an issue CSV.

**Architecture:** A DOM-free util runs the loop (list, fetch, convert, create) and returns one result per template. A dialog component handles confirm, progress and summary. `ReportTemplateManagement` adds a toolbar button and the dialog. There is no backend change.

**Tech Stack:** React + TS, existing `reportTemplateService`, `convertFrxToXml`, `convertedDuplicatePayload`, `mapWithConcurrency`, `generateCSV`/`downloadCSV`, `sonner`, shadcn `Dialog`.

**Spec:** `docs/superpowers/specs/2026-11-30-fastreport-bulk-convert-v2-design.md`

**Tests:** By the user's standing preference, do not write test files for this plan. Each task ends with `bun run typecheck && bun run lint`. Task 3 ends with a manual browser check.

## Global Constraints
- Copy name = `` `${source.name} v2` `` from the stored EN `name`, never the localized name.
- Copies are created through `convertedDuplicatePayload(source, name, xml)`, which gives `is_active=false`, `is_default=false` and `template_format='carmen_report_designer'`. Originals are never updated.
- Collect ids by paging `reportTemplateService.getAll({ page, perpage: 100, advance: JSON.stringify({ where: { template_format: 'fastreport', deleted_at: null } }) })`. Do not use the page's `paginate` state or filters.
- Concurrency 4.
- Error code `REPORT_TEMPLATE_NAME_ALREADY_EXISTS` (via `getErrorCode`) means outcome `skipped`.
- Button gate: `<Can permission="report_template.create">`.
- No `alert`/`confirm`. Use toast levels per CLAUDE.md. i18n keys go under `pages.reportTemplates.bulkConvert.*` in both `src/i18n/en.ts` and `src/i18n/th.ts`.

## Review Focus
1. **Re-run after a partial run:** every already-made v2 must come back `skipped`, never as a second copy and never as `error`.
2. **Closing the dialog mid-run:** it must not close (ignore `onOpenChange(false)` while running), because a half-finished summary would be lost.
3. **Source whose content is not FastReport XML** (empty, or root ≠ `<Report>`): outcome `failed` with the `FrxConvertError` message. No create call.
4. **Zero FastReport templates:** the confirm step shows a count of 0 and the Convert button is disabled. There is no empty run.
5. **Legacy rows with `template_format` null** are not matched by the server filter. Task 3's manual check compares the confirm count to the list's "FastReport" filter count. If they differ, stop and report. Don't guess.

---

### Task 1: Bulk-convert util

**Files:**
- Create: `src/utils/reportTemplateBulkConvert.ts`

**Interfaces:**
- Produces:
  ```ts
  export type BulkConvertOutcome = 'created' | 'skipped' | 'failed' | 'error';
  export interface BulkConvertResult {
    sourceId: string; sourceName: string; v2Name: string;
    outcome: BulkConvertOutcome;
    newId?: string;                 // created only
    issues: ConversionIssue[];      // created only; [] otherwise
    detail?: string;                // failed / error message
  }
  export function v2NameOf(name: string): string;                  // `${name.trim()} v2`
  export async function listFastReportTemplates(): Promise<{ id: string; name: string }[]>;
  export async function bulkConvertToV2(
    items: { id: string; name: string }[],
    onProgress: (done: number, total: number) => void,
    describeError: (err: unknown) => string,
  ): Promise<BulkConvertResult[]>;                                  // results in input order
  export function issueCsvRows(results: BulkConvertResult[]): Array<{
    template: string; outcome: BulkConvertOutcome; band: string; element: string;
    level: string; message: string; original: string;
  }>;   // one row per issue; a result with no issues still gets one row (empty issue fields) so skipped/failed show up
  ```

- [ ] **Step 1:** Implement `listFastReportTemplates`. Use the paging loop and response unwrapping from `handleBackupAll` (`ReportTemplateManagement.tsx:506-513`), but with the fixed `advance` from Global Constraints.
- [ ] **Step 2:** Implement `bulkConvertToV2` with `mapWithConcurrency(items, 4, …)` (`src/utils/concurrent.ts`). Per item: `getById` (unwrap `res?.data ?? res`), then `convertFrxToXml(source.content, { name: v2Name, dialogXml: source.dialog })`, then `reportTemplateService.create(convertedDuplicatePayload(source, v2Name, xml))` with `newId = (created?.data ?? created)?.id`. Map errors this way: `FrxConvertError` → `failed`, name-exists code → `skipped`, anything else → `error` with `describeError(err)`. Catch inside the per-item fn so one failure never stops the run. Call `onProgress` after each item.
- [ ] **Step 3:** Implement `v2NameOf` and `issueCsvRows`.
- [ ] **Step 4:** Run `bun run typecheck && bun run lint`. Expected: both pass with no new warnings.
- [ ] **Step 5:** Commit `feat(report-templates): bulk FastReport→v2 conversion util`.

### Task 2: Bulk-convert dialog + i18n

**Files:**
- Create: `src/pages/reportTemplates/BulkConvertDialog.tsx`
- Modify: `src/i18n/en.ts`, `src/i18n/th.ts` (beside the `duplicate:` block, ~`en.ts:3405`)

**Interfaces:**
- Consumes: everything from Task 1.
- Produces: `export function BulkConvertDialog(props: { open: boolean; onOpenChange: (open: boolean) => void; onFinished: () => void }): JSX.Element`

The dialog has three phases in one component. Copy the layout and `Badge` use from `DuplicateTemplateDialog.tsx`.
- [ ] **Step 1: confirm.** On open, call `listFastReportTemplates()` (show a spinner while it runs; on error show a toast via `reportTemplateErrorDetail` and close). Show the copy: "N FastReport templates will get an Inactive “<name> v2” Carmen Report Designer copy. The originals are not changed. Templates that already have a v2 are skipped." Buttons: Cancel and Convert (Convert is disabled when N = 0).
- [ ] **Step 2: running.** Call `bulkConvertToV2(items, setProgress, (e) => reportTemplateErrorDetail(e, t))`. Show "Converting {done}/{total}…". While running, `onOpenChange(false)` is ignored and both buttons are disabled.
- [ ] **Step 3: summary.** Show a count line for created, created-with-warnings (`issues.some(level==='warning')`), skipped, failed and error. Below it, a scrollable table (`max-h-80 overflow-y-auto`) with columns name, outcome `Badge` (created → `success`, skipped → `secondary`, failed/error → `destructive`), warning count, and detail. A created row's name is a `Link` to `/report-templates/${newId}/edit`. Buttons: "Download issues CSV" (`generateCSV(issueCsvRows(results), columns)` → `downloadCSV(csv, 'fastreport-v2-conversion-YYYY-MM-DD.csv')`) and Close. Closing calls `onFinished()`. End the run with one toast: `success` when everything is created or skipped, `warning` when any row is failed or error.
- [ ] **Step 4:** Add EN + TH strings for every label above, plus `button: 'Convert FastReport → v2'` / TH `'แปลง FastReport → v2'`.
- [ ] **Step 5:** Run `bun run typecheck && bun run lint`. Expected: pass.
- [ ] **Step 6:** Commit `feat(report-templates): bulk convert dialog`.

### Task 3: Wire into the list page + manual check

**Files:**
- Modify: `src/pages/ReportTemplateManagement.tsx` (toolbar `actions` ~L533-560, dialogs ~L855)

**Interfaces:**
- Consumes: `BulkConvertDialog` from Task 2.

- [ ] **Step 1:** Add `const [bulkConvertOpen, setBulkConvertOpen] = useState(false)`. Add an outline `size="sm"` button with the `Wand2` icon (`mr-2 h-4 w-4`) inside `<Can permission="report_template.create">`, placed after Import. Render `<BulkConvertDialog open={bulkConvertOpen} onOpenChange={setBulkConvertOpen} onFinished={() => fetchTemplates(paginate)} />` beside the Import dialog.
- [ ] **Step 2:** Run `bun run typecheck && bun run lint`. Expected: pass.
- [ ] **Step 3: Manual check** (`bun run dev:localhost`, `http://localhost:3304/report-templates`):
  - The confirm count equals the list's total with only the Format = FastReport filter on (Review Focus 5).
  - After a run, filter Format = Carmen Report Designer: every new `… v2` row is Inactive, and its original is still Active.
  - Open one v2 in the Designer: it renders, and red elements match the CSV rows for that template.
  - Run again: every row comes back `skipped`, and the total row count does not change (Review Focus 1).
  - Press Esc or click the backdrop mid-run: the dialog stays open (Review Focus 2).
  - Check both TH and EN, and a 390px-wide viewport (summary table scrolls, buttons wrap).
- [ ] **Step 4:** Commit `feat(report-templates): convert all FastReport templates to v2 from the list`.
