# Report Designer — expression editor tree + system variables

> 2026-12-03 · follow-up to #548 (expression editor), from the user's FastReport "Edit Expression" screenshot.
> Paths are relative to `src/carmenReportDesigner/` unless they start with `docs/`.

## Intent
The insert list in `TextEditorDialog` (#548) is one long flat list: parameters, BU keys, every source's fields and
42 functions. FastReport's Edit Expression shows the same things as a collapsible tree (Data Sources → table →
fields, System Variables, Parameters, Functions → category → function). The user asked for (1) that tree and
(2) the system variables FastReport has that the engine lacks.

## What the 56 DEV FRX templates use (measured)
`[Date]` 56 · `[Page#]` 48 · `[TotalPages#]` 48 — all three already converted (`convert/frx/text.ts:63-68`).
`[Row#]` 1 (Slow_Moving_Report) — **not converted today**. Page text is always written by the template itself
(`Page [Page#] Of [TotalPages#]` ×46), so `PageN`/`PageNofM` are never used.

## Decided
**1. Tree** (replaces the flat list; same right-hand column, same filter box, help panel and live problem line stay):
- Top-level nodes: **Data** (one child per source → its fields; the main source first, titled as today),
  **Parameters** (embedded only), **Business unit** (embedded only), **System variables**, **Functions** (→ the six
  categories → functions).
- Collapsed on open except Data → main source. Typing in the filter expands every node that has a match and hides
  the rest; clearing it restores the previous open/closed state.
- Nodes are buttons with `aria-expanded`; leaves insert as today (click/Enter); the help panel follows hover/focus
  on function and system-variable leaves.

**2. System variables** (engine):
- New identifiers **`RowNumber`** (1-based row number within the current group; the whole report when there are no
  groups) and **`AbsRowNumber`** (1-based across the whole report). `RowIndex` stays as is (compatibility).
- They join `FORMULA_IDENTIFIERS`, the catalog (#548, `system` category) with TH/EN help, and the Check tab rules.
- Converter: FRX `[Row#]` → `RowNumber`, `[AbsRow#]` → `AbsRowNumber`.
- Tree "System variables" also lists `PageNumber`, `TotalPages`, `RowIndex`, and two *snippets* that insert text
  rather than a variable: **Date** → `=Format(Today(), 'dd/MM/bbbb')` and **Page N of M** →
  `Page [PageNumber] of [TotalPages]`-style text (*my call*: templates write their own page text, so no `PageN` /
  `PageNofM` engine variables whose wording we'd have to choose).
- Not built: `Page#`/`TotalPages#` print-group variants, `CopyName#`, `HierarchyLevel`/`HierarchyRow#` (no copies
  or hierarchy bands in the engine).

## Anti-goals
- Changing what prints for existing templates (goldens unchanged).
- A second list of names: the tree reads the same catalog / sources / host names as today.

## Verification
typecheck · lint · test · check:report-engine (28/0, catalog guard) · probe: RowNumber/AbsRowNumber over a grouped
report; converter probe on Slow_Moving_Report (`[Row#]` converted, warning gone) · browser: tree collapse/expand,
filter expands matches, keyboard Tab/Enter.
