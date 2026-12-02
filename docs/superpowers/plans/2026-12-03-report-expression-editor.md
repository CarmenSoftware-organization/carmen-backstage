# Report Expression Editor (function list) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a searchable, documented function list and a live problem line to the Report Designer's text editor dialog.

**Architecture:** A DOM-free catalog (`utils/formulaCatalog.ts`) lists every function/identifier the evaluator knows with category, signature and insert template; TH/EN descriptions live in the designer i18n typed against the catalog's name union; a runtime guard in `check:report-engine` keeps the catalog equal to `FUNCTION_NAMES` + `FORMULA_IDENTIFIERS`. `validateReport.ts` exports a single-text checker reused by the dialog.

**Tech Stack:** React 19 + TypeScript, designer in-tree at `src/carmenReportDesigner`, Bun scripts.

**Spec:** `docs/superpowers/specs/2026-12-03-report-expression-editor-design.md`

## Global Constraints
- Paths below are relative to `src/carmenReportDesigner/` unless they start with `scripts/` or `docs/`.
- `utils/` and `engine/` stay ES5-safe and DOM-free (no React, no DOM types, no `Array.prototype.includes`-only-ES2016 features beyond what the file already uses).
- **No new `*.test.ts` files and no TDD steps** (user standing rule). Verification = `bun run typecheck`, `bun run lint`, `bun run test` (existing suites must stay green), `bun run check:report-engine`.
- Thai and English strings both required; Thai UI copy in Thai, identifiers in English.
- Do not change what prints: `formulaEngine.ts` evaluation behaviour is untouched.
- Never `alert`/`window.confirm`.
- Commit per task on branch `feature/report-expression-editor` (already checked out at repo root). Do not push.

## Review Focus
1. Catalog drift — a name in `FUNCTION_NAMES` without a catalog entry (or the reverse) must fail `check:report-engine`, and a catalog name without TH or EN text must fail typecheck.
2. Inserting with a selection in the textarea replaces the selection and lands the caret inside the parentheses, not after them.
3. Filter text matches function names case-insensitively alongside fields/params; empty filter shows every group.
4. Live problem line: no output for plain text with no expression; `=Rond(1)` → unknown function; `=Round(1` → syntax; not embedded → no unknown-parameter noise for `[Param.X]`.
5. Keyboard: the detail panel updates on focus (Tab through list), not only on hover; Ctrl/⌘+Enter still saves; Escape still closes.

---

### Task 1: Catalog, i18n text, single-text checker, drift guard

**Files:**
- Create: `utils/formulaCatalog.ts`
- Modify: `utils/validateReport.ts` (add export at end)
- Modify: `i18n/en.ts`, `i18n/th.ts` (new `fn` block + `props` keys)
- Modify: `scripts/check-report-engine.ts` (repo-root path; add guard block before the final summary)

**Interfaces — Produces:**
```ts
// utils/formulaCatalog.ts
export type FunctionCategory = "text" | "number" | "date" | "logic" | "aggregate" | "system";
export interface CatalogEntry {
  key: CatalogKey;          // lower-case, equals the evaluator's name
  name: string;             // display case: "DateDiff", "PageNumber"
  category: FunctionCategory;
  signature: string;        // "DateDiff(unit, start, end)"
  insert: string;           // text inserted: "DateDiff('d', , )"
  caret: number;            // caret offset inside `insert` after insertion
  aliasOf?: CatalogKey;     // "iif" -> "if", "runningsum" -> "runningtotal"
}
export const FORMULA_CATALOG: readonly CatalogEntry[];
export type CatalogKey = /* union of all 42 lower-case keys, from an `as const` tuple */;
export const CATALOG_CATEGORIES: readonly FunctionCategory[]; // display order: text, number, date, logic, aggregate, system
/** Names in FUNCTION_NAMES/FORMULA_IDENTIFIERS missing from the catalog, and catalog keys the engine does not know. Empty = in sync. */
export function catalogMismatch(): { missing: string[]; extra: string[] };

// utils/validateReport.ts
/** Check one expression text with no field scope (field checks skipped). Same Problem shape, `where: "content"`, no target. */
export function validateExpressionText(text: string, ctx: ValidateContext): Problem[];
```
i18n (both catalogs, typed so a missing key is a type error):
```ts
fn: {
  categories: Record<FunctionCategory, string>;
  groupTitle: string;                 // "Functions" / "ฟังก์ชัน"
  aliasOf: (name: string) => string;  // "Same as If" / "เหมือน If"
  example: string;                    // "Example" / "ตัวอย่าง"
  items: Record<CatalogKey, { desc: string; example: string }>;
};
props.problemsNone?: not needed — the problem line is hidden when there are none.
props.moreProblems: (n: number) => string;   // "+2 more" / "และอีก 2 ข้อ"
```
Check how `i18n/th.ts` is typed against `en.ts` (it likely uses `typeof en` or a shared `Messages` type); make `items` keyed by `CatalogKey` in whichever type is the contract so both catalogs must list every key.

- [ ] **Step 1: Write `utils/formulaCatalog.ts`.** One entry for each of the 39 names in `Evaluator.FUNCTION_NAMES` (`utils/formulaEngine.ts:445`) plus the 3 in `FORMULA_IDENTIFIERS` (category `system`, `insert` = name with no parentheses, e.g. `PageNumber`). Signatures must match what `call()` actually reads (`utils/formulaEngine.ts:455-600`) — notably: `Format(value, mask)`, `Now(mask?)`, `Substring(text, start, length?)`, `Replace(text, find, with)`, `Date(year, month, day)`, `ToDate(value, mask?)`, `DateDiff(unit, start, end)` with unit `'d' | 'm' | 'y'`, `Round(number, digits)`, `If(condition, then, else)`, `RunningTotal(field, scope?)`, `RunningCount(scope?)`, `Sum|Avg|Min|Max(field, scope?)` where field may be a `'=…'` formula, `Count(field?|scope, scope?)`, scope ∈ `'group' | 'page' | 'report'`. Field-name arguments are quoted strings (`Sum('Amount', 'group')`). `caret` = index right after `(` for functions with arguments, `insert.length` otherwise. `catalogMismatch()` compares lower-case keys against `FORMULA_FUNCTIONS` and `FORMULA_IDENTIFIERS` imported from `./formulaEngine`.
- [ ] **Step 2: Add `validateExpressionText`** at the end of `utils/validateReport.ts`: build `names` as `validateReport` does, `scope = { src: undefined, sources: [] }` (so `fieldKnown` returns true), a fresh `Sink` with `where: "content"`, call `checkText`, return `out`.
- [ ] **Step 3: Add the i18n `fn` block and `props.moreProblems`** in `i18n/en.ts` and `i18n/th.ts`. Descriptions are one line, examples are a real formula using a plausible field (`=Round({Amount}, 2)` → `"1234.57"`-style is optional; show the formula only). Thai descriptions in Thai (e.g. Round: "ปัดเศษทศนิยมตามจำนวนหลัก").
- [ ] **Step 4: Add the guard to `scripts/check-report-engine.ts`** before `console.log(\`${names.length} fixtures…\`)`: import `catalogMismatch` from `../src/carmenReportDesigner/utils/formulaCatalog`; print `PASS formula catalog in sync` or `FAIL formula catalog: missing [..] extra [..]` and `failed++`.
- [ ] **Step 5: Verify.** `bun run typecheck` → clean; `bun run lint` → clean; `bun run check:report-engine` → last line `… 0 failed` and a `PASS formula catalog in sync` line. Temporarily delete one catalog entry, re-run → FAIL line appears; restore.
- [ ] **Step 6: Commit** `feat(report-designer): formula function catalog with TH/EN help and a drift guard`.

### Task 2: Functions group, insert-with-caret, help panel, live problem line in `TextEditorDialog`

**Files:**
- Modify: `lib/components/PropertyPanel/TextEditorDialog.tsx`

**Interfaces — Consumes:** `FORMULA_CATALOG`, `CATALOG_CATEGORIES`, `CatalogEntry` (Task 1); `validateExpressionText`, `Problem` (Task 1 / `utils/validateReport.ts`); `t.fn.*`, `t.props.moreProblems`, `t.check[code](detail)` (existing message functions from #547).

- [ ] **Step 1: Function groups.** After the existing groups, append one group per category in `CATALOG_CATEGORIES` order, titled `${t.fn.groupTitle} · ${t.fn.categories[c]}`, items from `FORMULA_CATALOG`. The existing `InsertItem` gains optional `entry?: CatalogEntry`; function rows show `entry.signature` (mono) as label and filter on `entry.name` and `entry.key`. Existing filter (`filter.trim().toLowerCase()`) applies to all groups unchanged. Keep `key` unique (`fn:${key}`).
- [ ] **Step 2: Insert with caret.** Generalise `insert(token, caret = token.length)`: replace selection with `token`, set caret to `start + caret`. Function rows call `insert(entry.insert, entry.caret)`; existing rows unchanged.
- [ ] **Step 3: Help panel.** Track `active: CatalogEntry | null`, set on `onMouseEnter` and `onFocus` of a function row. Below the scroll list (inside the right column, fixed height ~5 lines, `text-xs`), show for `active`: signature (mono), `t.fn.items[key].desc`, `aliasOf` line when set (`t.fn.aliasOf(display name of target)`), and `t.fn.example: <code>example</code>`. When `active` is null, render nothing (no empty box).
- [ ] **Step 4: Live problem line.** Debounce `draft` by 300 ms (local `useEffect` + `setTimeout`, cleared on change/unmount); compute `validateExpressionText(debounced, { parameterNames: host.embedded ? host.parameterNames ?? [] : undefined })` in a `useMemo`. Under the textarea, when non-empty, render up to 3 messages `t.check[p.code](p.detail)` with errors styled `text-destructive` and warnings `text-muted-foreground`, plus `t.props.moreProblems(n - 3)` when more. Use `role="status"` / `aria-live="polite"` on the container. Reset when the dialog opens (state follows `value`).
- [ ] **Step 5: Verify.** `bun run typecheck`, `bun run lint`, `bun run test` → all green (existing tests that render `TextEditorDialog`, if any, must still pass).
- [ ] **Step 6: Commit** `feat(report-designer): function list, help and live check in the text editor dialog`.

### Task 3: Docs

**Files:**
- Modify: `docs/report-designer/fastreport-gap-matrix.md`

- [ ] **Step 1:** Row "Expression editor (รายการฟังก์ชัน + ตรวจ syntax)" in §2.6 → ✅ with a short Carmen-column pointer `R/lib/components/PropertyPanel/TextEditorDialog.tsx`, `R/utils/formulaCatalog.ts`; P1 roadmap row #4 → **เสร็จ** (Validate #547, function list + live check this PR); recompute the §1 summary counts (✅/🟡/❌) from the tables; update the "ลำดับที่แนะนำตอนนี้" line to start at "UI ของ band + parameter editor".
- [ ] **Step 2: Commit** `docs: gap matrix — expression editor done`.
