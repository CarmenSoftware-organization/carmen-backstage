# Report Designer — Expression editor (function list)

> 2026-12-03 · gap matrix P1 #4, the expression-editor half (the Validate half shipped in #547)
> Paths are relative to `src/carmenReportDesigner/` unless they start with `src/` or `docs/`.

## Intent
Our team fixes FRX-converted templates by hand and has to write formulas (`=Round({Amount}, 2)`,
`=DateDiff('d', …)`). The text editor dialog offers fields, parameters and BU keys to insert, but no
functions: the 40 functions the engine knows (`Evaluator.FUNCTION_NAMES`, `utils/formulaEngine.ts:445`)
are discoverable only by reading code. Goal: find a function, see what it takes and does, insert it,
and see at once whether the formula still parses.

**Who:** our own team (same as #547). Not customers.

## Goals
- A **Functions** group in `TextEditorDialog`'s insert list, sub-grouped by category: Text, Number,
  Date, Logic, Aggregate (+ System for `PageNumber`, `TotalPages`, `RowIndex`).
- Each entry: signature, one-line description and one example, Thai and English.
- Click → inserts a template like `Round(, 2)` with the caret inside the parentheses (at the first
  argument). The existing filter box also matches function names.
- A **live problem line** under the textarea: syntax error, unknown function, unknown name, unknown
  parameter — same rules and messages as the Check tab.
- A guard that the function catalog and `FUNCTION_NAMES` list the same names (the follow-up from #547).

## Non-goals
- Expression UI for band visible/filter/sort (that is #5).
- Autocomplete in the textarea, syntax highlighting, new functions.
- Field checks in the dialog (the dialog does not know the element's data source scope; the Check tab
  still reports them).

## Anti-goals
- A catalog that drifts from the engine and documents a function that prints `[Unknown function]`.
- Changing what prints.

## Approaches (user picked (ก), 2026-12-03)
- **(ก) ✔ name + signature + one-line description + example, TH/EN** — ~40 entries to write and keep.
- (ข) name + signature only — cheaper, but `RunningTotal`/`DateDiff`/`Count('group')` are guesswork.

## Decided
- **Catalog** `utils/formulaCatalog.ts` (DOM-free, beside the engine): one entry per name in
  `FUNCTION_NAMES` and `FORMULA_IDENTIFIERS` — `{ name (display case, e.g. "DateDiff"), category,
  signature, insert, caretOffset? }`. Descriptions and examples live in the designer i18n
  (`i18n/en.ts`, `i18n/th.ts`) keyed by lower-case name, so translation stays where the rest does.
  Aliases (`IIf`↔`If`, `RunningSum`↔`RunningTotal`) are listed and say so.
- **Guard:** a type-level / lint-visible check is not possible for a runtime list, so the catalog
  module exports `catalogMismatch()` and `check:report-engine` (already run on every engine change)
  fails when it returns anything. *(my call — no new *.test.ts per the user's standing rule)*
- **Live check:** export `validateExpressionText(text, { parameterNames })` from
  `utils/validateReport.ts`, reusing `checkText` with an empty field scope (field checks skipped);
  the dialog runs it debounced ~300 ms and lists at most 3 problems. OK still saves with problems
  (they are often mid-edit; the Check tab keeps them visible).
- **Layout:** the list column keeps its width; a function row shows the signature, hover/focus shows
  description + example in a small panel at the bottom of the list column (no tooltips that hide on
  keyboard use).

## Left to the builder
Exact Thai wording, icons, the debounce, how categories collapse.

## Verification
typecheck · lint · `bun run test` · `bun run check:report-engine` (incl. the catalog guard) ·
browser (Thai UI): filter "round" → Round shown; click inserts `Round(, 2)` with caret after `(`;
type `=Rond(1)` → unknown-function line appears; Ctrl+Enter still saves.
