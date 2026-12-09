# Report Property Panel Schema — PR 3 (data sources + chart data) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Existing data sources can be edited after they are added, and a non-numeric entry in a chart's fixed data shows an inline error instead of silently becoming 0.

**Architecture:** `DataSourcePanel` gains an inline edit form per source that writes one `updateDataSource(id, changes)` with only the changed keys, then re-discovers fields for api/database sources the same way adding does. `ChartProperties` validates the fixed-data CSV before committing and keeps the typed text with an error under the row.

**Tech Stack:** React 19 + TypeScript (ES5 target), Zustand 5 designer store, designer-local i18n, `.rd-root` CSS.

**Spec:** `docs/superpowers/specs/2026-12-09-report-property-panel-schema-design.md` (Gaps table row "data source"; Delivery item 3)

## Global Constraints

- Code lives in the plugin submodule `src/plugins/reporting`, branch **`feature/property-panel-schema-pr3`** created from `feature/property-panel-schema-pr2` (head `8410112`). Never commit to `main`, PR 1 or PR 2 branches. Paths below are relative to `carmenReportDesigner/lib/components/PropertyPanel/` unless they start with `carmenReportDesigner/`.
- No new `*.test.ts(x)` files (user rule). Verification = `bun run typecheck`, eslint on changed files, `bun run check:report-engine`, browser checks.
- No change to `types/`, `engine/`, `convert/` or the XML format.
- Untouched templates must save byte-identically: opening and closing an edit form without changing anything writes nothing.
- Editing one field never rewrites another: an edit writes only the keys whose value changed.
- One edit-form Save = one undo step.
- ES5: no `for…of` over strings/Sets/Maps, no Set spread.
- New strings in both `carmenReportDesigner/i18n/en.ts` and `th.ts`.

## Review Focus

1. **Rename a source bound to the data band** — the band keeps its binding (bands bind by `dataSourceId`, not name) and printing is unchanged. Task 1 browser step.
2. **Change an API URL while the backend is unreachable** — the URL is saved; existing `fields` and `data` stay as they were (never cleared on a failed discovery). Task 1 code + review.
3. **Open Edit, change nothing, Save (or Cancel)** — nothing is written, no undo step. Task 1 browser step.
4. **Chart fixed data `"10, abc, 30"`** — shows an error naming `abc`, the stored series data is unchanged, the typed text stays in the box. Task 2 browser step.
5. **Chart fixed data with blanks or thousands separators** (`"1,000"` is split by the CSV, `" 5 , "` trailing comma) — empty entries are ignored, not reported and not stored as 0. Task 2 code + review.

---

### Task 1: Edit existing data sources

**Files:**
- Modify: `DataSourcePanel.tsx` (`renderSource` ~193-230: Edit button + inline form; reuse `fillFromBackend` ~85-100)
- Modify: `carmenReportDesigner/i18n/en.ts`, `th.ts` (`props.edit`, `props.save`, `props.cancel` if missing; `props.dsNameRequired`)
- Modify (only if needed for one undo step): `carmenReportDesigner/store/designerState.ts` `updateDataSource` — must push exactly one history entry per call.

**Interfaces:**
- Consumes: store `updateDataSource(id: string, updates: Partial<DataSource>)`; `discoverFields` via the existing `fillFromBackend(id, req)`.
- Produces: nothing other tasks use.

Editable keys per `DataSource.type`:

| type | editable |
|---|---|
| `json` | `name` |
| `api` | `name`, `url`, `method` |
| `database` | `name`, `connectionString`, `query` |
| `host`, `dataset` | none — no Edit button (name and fields come from the host / the dataset template) |

Rules:
- One source in edit at a time; the form replaces the source's header/details while open; Save and Cancel buttons; Enter in a single-line field saves, Escape cancels.
- Save with an empty name: show `props.dsNameRequired` under the field, do not save.
- Save writes `updateDataSource(id, diff)` with only changed keys; empty diff → close without writing.
- If `url`/`method` (api) or `connectionString`/`query` (database) changed, call `fillFromBackend(id, req)` after the write. `fillFromBackend` already keeps fields when discovery fails or returns no fields — keep it that way.
- The main source (`role: "main"`) is editable like any other of its type.

- [ ] **Step 1:** Implement the Edit button, inline form and Save/Cancel per the rules.
- [ ] **Step 2:** Confirm `updateDataSource` pushes one history entry per call (read `store/designerState.ts:799`); if it pushes none, add one push in the panel's Save path, not in the store.
- [ ] **Step 3:** typecheck + eslint clean.
- [ ] **Step 4:** Commit: `feat(designer): edit data sources after adding them`.
- [ ] **Step 5 (controller, browser):** Review Focus 1 and 3.

### Task 2: Chart fixed data — inline error instead of silent 0

**Files:**
- Modify: `ChartProperties.tsx` (`CsvInput` ~19-24, fixed-data row ~83-86)
- Modify: i18n `props.chartNotANumber(values: string)` EN "Not a number: {values}" / TH "ไม่ใช่ตัวเลข: {values}"

**Interfaces:**
- Produces: `export function parseNumberList(text: string): { values: number[]; bad: string[] }` in `ChartProperties.tsx` (or a sibling `chartData.ts`) — splits with the existing `splitCsv`, trims, drops empty entries, `Number(entry)`; finite → `values`, otherwise the trimmed entry → `bad`.

Rules:
- Commit on blur only when `bad.length === 0`; then write `values`.
- When `bad.length > 0`: write nothing, keep the typed text in the input (do not reset via `key`), show `chartNotANumber(bad.join(", "))` under the row in the error colour, `aria-invalid="true"` on the input.
- The error clears when the user edits the text to a valid list and blurs, or when the element selection changes.
- Categories CSV is unchanged (strings are valid).

- [ ] **Step 1:** Implement `parseNumberList`.
- [ ] **Step 2:** Verify from host root: `bun -e` importing `parseNumberList` and printing `JSON.stringify(parseNumberList("10, abc, 30"))`, `JSON.stringify(parseNumberList(" 5 , "))`, `JSON.stringify(parseNumberList("1.5,-2"))` → `{"values":[10,30],"bad":["abc"]}`, `{"values":[5],"bad":[]}`, `{"values":[1.5,-2],"bad":[]}`.
- [ ] **Step 3:** Wire the fixed-data row per the rules.
- [ ] **Step 4:** typecheck + eslint + `bun run check:report-engine`.
- [ ] **Step 5:** Commit: `feat(designer): chart fixed data reports non-numbers instead of storing 0`.
- [ ] **Step 6 (controller, browser):** Review Focus 4.

### Task 3: Verify, push, PR (controller)

- [ ] On DEV with an FRX-converted template: Review Focus 1, 3, 4; open designer, click through the Data tab without editing, Save & close → page bar "No changes".
- [ ] Push `feature/property-panel-schema-pr3`, open the plugin PR based on `feature/property-panel-schema-pr2` (stacked on #3), bump the submodule pointer on host branch `feature/report-property-panel-schema` and push to PR #585.
