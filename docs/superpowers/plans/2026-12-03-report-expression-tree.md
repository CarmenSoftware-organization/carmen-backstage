# Expression Editor Tree + System Variables Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the expression editor's insert list into a collapsible tree and add the `RowNumber` / `AbsRowNumber` system variables (engine, catalog, converter).

**Architecture:** Engine identifiers resolved in `utils/formulaEngine.ts` from values the renderer puts on the data row; catalog/i18n/validator follow `FORMULA_IDENTIFIERS`. The dialog builds a tree model from the same sources it uses today and renders it with expand state.

**Tech Stack:** TypeScript engine (DOM-free, ES5-safe), React designer.

**Spec:** `docs/superpowers/specs/2026-12-03-report-expression-tree-design.md`

## Global Constraints
- Paths relative to `src/carmenReportDesigner/` unless they start with `docs/`.
- `engine/`, `utils/`, `convert/` DOM-free, ES5-safe (match existing style).
- **No new `*.test.ts` files, no TDD steps** (user rule). Verify with `bun run typecheck`, `bun run lint`, `bun run test`, `bun run check:report-engine` (28 fixtures, 0 failed, goldens untouched, `PASS formula catalog in sync`), plus scratchpad probes in `/private/tmp/claude-501/-Users-samutpra-GitHub-carmensoftware-organize-carmen-backstage/9f496fc5-94a9-43b2-a3cd-b48c7668817b/scratchpad/`.
- Existing behaviour of `RowIndex`, `PageNumber`, `TotalPages` unchanged; goldens unchanged.
- TH + EN strings in `i18n/en.ts` / `i18n/th.ts`. Never alert/confirm; don't modify `src/components/ui/`.
- Branch `feature/report-expression-tree` (checked out at repo root). Commit per task, do not push.

## Review Focus
1. `RowNumber` restarts at 1 in each group (innermost group) and equals report-wide numbering when there are no groups; `AbsRowNumber` never restarts; both 1-based; both also correct on rows that continue on a new page.
2. FRX `[Row#]` inside a C# expression (`[Row#].ToString()` in Slow_Moving_Report) converts — the C# translator resolves `[...]` refs through the same resolver.
3. Filter in the tree: a match deep inside (a field of a non-main source, a function in a collapsed category) is shown with its ancestors expanded; clearing the filter restores the user's previous expand state; no-match shows the existing empty message.
4. Tree keyboard use: every node toggle and leaf is reachable with Tab, toggles with Enter/Space, `aria-expanded` correct; Ctrl/⌘+Enter still saves; Escape still closes.
5. The live problem line and Check tab accept `RowNumber`/`AbsRowNumber` (no "unknown name").

---

### Task 1: RowNumber / AbsRowNumber — engine, catalog, i18n, converter

**Files:**
- Modify: `engine/reportRenderer.ts` (where data rows get `__rowIndex`, ~402 and ~419: also attach the 1-based group-relative and absolute numbers, e.g. `__rowNumber`, `__absRowNumber`)
- Modify: `utils/formulaEngine.ts` (Identifier case ~340 and `evalParam`/Parameter case so `RowNumber`/`AbsRowNumber` work as `=RowNumber` and `[RowNumber]`; add `"rownumber", "absrownumber"` to `FORMULA_IDENTIFIERS`)
- Modify: `utils/formulaCatalog.ts` (two `system` entries), `i18n/en.ts`, `i18n/th.ts` (`fn.items`)
- Modify: `convert/frx/text.ts` (`resolveRef`: `Row#` → `{ code: "RowNumber" }`, `AbsRow#` → `{ code: "AbsRowNumber" }`; extend `PLAIN` if needed so `[Row#]` is treated as a plain ref)

- [ ] **Step 1: Semantics.** Read how grouping assigns rows (`groupRows` / group iteration in `reportRenderer.ts`) and set the group-relative number from the innermost group's run. Read Slow_Moving_Report's FRX (`/Users/samutpra/GitHub/carmensoftware-organize/reports-backup/report-templates/dev/Slow_Moving_Report.content.xml` — data, read only) to see where `[Row#]` sits (data band inside groups or not) and note in the report whether our `RowNumber` gives the numbering a reader of that report would expect.
- [ ] **Step 2: Implement** engine + evaluator + catalog + i18n + converter.
- [ ] **Step 3: Verify.** typecheck, lint, test, check:report-engine (catalog guard must pass). Probe: a report with a group on 5 rows (2 groups) printing `=RowNumber`, `=AbsRowNumber`, `[RowNumber]` — print values per row. Converter probe: convert Slow_Moving_Report and show the converted text for the `[Row#]` element and that its "not converted" issue is gone.
- [ ] **Step 4: Commit** `feat(report-engine): RowNumber and AbsRowNumber system variables; FRX Row#/AbsRow#`.

### Task 2: Tree in `TextEditorDialog`

**Files:**
- Modify: `lib/components/PropertyPanel/TextEditorDialog.tsx` (replace the flat `groups` rendering with a tree; you may extract the tree into `lib/components/PropertyPanel/InsertTree.tsx`)
- Modify: `i18n/en.ts`, `i18n/th.ts` (node titles: `treeData` "Data"/"ข้อมูล", `treeSystem` "System variables"/"ตัวแปรระบบ", `snippetDate` "Date (today)"/"วันที่ (วันนี้)", `snippetPageOf` "Page N of M"/"หน้า N จาก M"; reuse existing titles for Parameters, Business unit, Functions, categories)

Tree model: `{ key, title, children?: Node[], leaf?: { label, token, caret?, entry?: CatalogEntry } }`.
- Data → one child per source (main first, titled `t.props.mainData(...)` as today) → field leaves (`{field}` tokens as today).
- Parameters / Business unit nodes only when `host.embedded` (as today).
- System variables → `PageNumber`, `TotalPages`, `RowNumber`, `AbsRowNumber`, `RowIndex` (catalog `system` entries, with help) + snippets: Date → `=Format(Today(), 'dd/MM/bbbb')`; Page N of M → `Page [PageNumber] of [TotalPages]` (EN) / `หน้า [PageNumber] จาก [TotalPages]` (TH, by current designer language).
- Functions → the categories except `system` → function leaves (as #548).

- [ ] **Step 1:** Expand state `Record<key, boolean>`; initial: only Data and the main source open. Filter: compute visible leaves by the existing match rule; while the filter is non-empty, every ancestor of a match renders open and nodes without matches are hidden; the stored expand state is not overwritten, so clearing the filter restores it.
- [ ] **Step 2:** Render nodes as buttons (`aria-expanded`, chevron, indentation), leaves as today's insert buttons (keep `onMouseDown` preventDefault, `insert(token, caret)`, help on hover/focus). Keep the list column width/heights from #548's small-screen fix.
- [ ] **Step 3: Verify** typecheck, lint, test, check:report-engine.
- [ ] **Step 4: Commit** `feat(report-designer): expression editor insert list as a collapsible tree`.

### Task 3: Docs
**Files:** `docs/report-designer/fastreport-gap-matrix.md`
- [ ] **Step 1:** §2.3 "System variables" row: add RowNumber/AbsRowNumber (Row#/AbsRow# converted); keep 🟡 (CopyName#, Hierarchy*, print-group Page# not built). §2.6 Expression editor row: note the tree. Recount §1 if any icon changes (rule: icon at the start of the Carmen column of every §2.1–2.8 row). Thai.
- [ ] **Step 2: Commit** `docs: gap matrix — expression tree, RowNumber/AbsRowNumber`.
