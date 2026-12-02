# Carmen Report Designer — Text editor dialog + single Text field

**Date:** 2026-12-02 · **Status:** Draft for approval · **Area:** `src/carmenReportDesigner`

## Intent

Editing a Text element's content in the designer is painful for two reasons the user named:

1. **The box is too small.** `TextProperties.tsx:44` is a 2-row `<textarea>` in the narrow property panel.
2. **Field names are hard to remember.** The available names live in the Data tab
   (`DataSourcePanel.tsx`); to bind one you must switch tabs and drag a tag.

The fix, modelled on FastReport's Text Editor (`demo.fast-report.com/net-core/designer`): a popup
with a large text area on the left and a tree of insertable names on the right; clicking a name
inserts it at the cursor.

While doing it, collapse the three overlapping text fields into one (user decision, option "C").

## Why collapse the fields

A Text element (and a table cell) carries `content`, `dataField` and `expression`; display
precedence is `expression > content > dataField` (`engine/reportRenderer.ts:912,926`,
`TextContent.tsx`). The FastReport converter writes converted text into `expression`
(`convert/frx/text.ts:156-162`, `convert/frx/elements.ts:104,305`), so a popup that edited only
`content` would silently do nothing on converted templates. `content` alone already supports every
form the other two express (`utils/formulaEngine.ts:583`): `=formula`, `{field}`, `[Param]`,
and mixed text like `ยอดรวม [Amount] บาท`.

## Goals

- One **Text** field per Text element and per table cell, with a `…` button that opens the editor dialog.
- Dialog: large monospace-ish text area + insert tree (Parameters, Business Unit `BU.*`, every data
  source's fields, the main source's fields). Click inserts at the cursor and keeps focus in the text area.
- Old templates still open, render, and print unchanged.

## Non-goals

- No formula helper: no function list, no syntax checking, no live result preview.
  (Not part of the stated problem; can come later.)
- No change to canvas double-click — it stays inline editing.
- No change to `dataField` on Image / Barcode / QR elements (different meaning, out of scope).
- No database-wide migration (option C2 rejected).

## Anti-goals (would be a failure even if it "works")

- A converted or old template that **prints differently** after being opened and saved.
- Any change to `engine/` behaviour — micro-report runs the same engine via `report-render`; touching
  it forces a re-vendor and a micro-report deploy. The engine's `expression || content || dataField`
  fallback must stay as the reader for templates nobody has re-saved.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Dialog edits whichever field currently renders (`expression` else `content`) | No data change; keeps 3 confusing fields | Not picked |
| B | Dialog shows all 3 fields | Simple; keeps the "which one wins?" confusion | Not picked |
| **C1** | **Normalize on load in the designer → single `content`; engine untouched** | Templates migrate lazily as people save; hidden `content` lost when `expression` also existed (it never rendered) | **Picked by user** |
| C2 | One-shot backend script rewriting every stored template | Clean data at once, but per-environment run, hard to undo, same result as C1 | Rejected |

## Design (decided)

### 1. Normalization on load (designer only)

A pure function `normalizeTextFields(report): Report` applied inside `loadReport`
(`store/designerState.ts:870`) — and therefore to every path that opens a report — over every page,
band and element, including table cells:

| Before | After `content` |
|---|---|
| `expression` non-empty | `expression` (trimmed value kept as is) |
| else `content` non-empty | unchanged |
| else `dataField` non-empty | `dataField` **unchanged** — a bare name like `Amount` prints the literal text "Amount" today (`evaluateFormula` falls through), so wrapping it in `{}` would change print output *(builder-check finding; my call: preserve)* |

Then delete `expression` and `dataField` from Text elements and table cells. Must be idempotent.

Where it runs *(my call)*: in `loadReport` **and** the initial store construction (`lib/store.tsx:11` goes through `loadReport`, so one hook covers both). The viewer uses `loadReport` too — harmless, since the result prints the same. Opening does not dirty the report: `CarmenReportDesigner.tsx:51-64` fires `onChange` only when the report identity changes after mount, so the normalized shape is persisted the next time the user saves for any reason. No forced save.
Types: mark `expression`/`dataField` on `TextElement` and the table-cell type `@deprecated` (kept
optional so old JSON still type-checks and the engine fallback still compiles).

### 2. Writers that must stop producing the old fields

- FastReport converter: `convert/frx/elements.ts:104` — when `r.expression` is set, `content = r.expression`
  (the `r.content` it used to keep never rendered, because `expression` won). `elements.ts:305`
  (`addPlainText`, the baked print header — a text element) writes `content` instead of `expression`.
  The "translated to …" warning text is unchanged.
- Canvas drop creating a text element: `Canvas.tsx:188` stops setting `dataField` (it already sets `content`).
  `Canvas.tsx:176` is the **image** drop — leave it alone.
- CSV/export reader `useFileActions.ts:182` already reads `content` first — keep.
- Table cell factory `utils/elementFactory.ts:76` stops seeding `dataField`.

### 3. Property panels

- `TextProperties.tsx`: replace Content / Data field / Expression rows with one **Text** row:
  the existing small textarea plus a `…` icon button that opens the dialog.
- `CellProperties.tsx`: same for table cells. Any other code that *writes* `dataField`/`expression` on a
  table cell (search `TableEditor.tsx`) switches to `content`. Readers that use the
  `expression || content || dataField` fallback (`TableEditor.tsx:530`, `engine/pdf/table.ts:45`,
  `TableContent.tsx`, renderer) stay as they are.
- Preview-only name heuristic (`TextContent.tsx:38`, `TableContent.tsx:133`) picks number formatting from
  `content || dataField`. After normalization `content` may hold a formula like `=Sum(Amount)` and start
  matching. The engine/PDF has no such heuristic, so print is unaffected *(my call)*: skip the heuristic
  when `content` starts with `=`, so the preview looks the same as before.

### 4. The dialog (`TextEditorDialog.tsx`, new, under `PropertyPanel/`)

- Host app `Dialog` from `components/ui/dialog` (same as `DataPreviewDialog.tsx`; it is portalled
  outside `.rd-root`, so style it with app Tailwind tokens, not designer CSS vars).
- Layout: text area (left, fills) + insert tree (right, ~240px, scrolls). Stacks vertically on narrow screens.
- Tree groups and what a click inserts (same tokens the Data tab drags today):
  - Parameters → `[Param.<name>]` (use the existing `PARAM_PREFIX`), only when `host.embedded`
  - Business Unit → `[BU.<key>]` from `BU_PARAM_KEYS`, only when `host.embedded`
  - Main source and each data source → `{<field>}`
- Insert tree mirrors the Data tab exactly (same grouping, main source shown once, same tokens) — no
  source-qualified names; the dialog is a faster way to reach what the Data tab already offers *(my call)*.
- Click semantics *(my call)*: replace the current selection if any, else insert at the caret; no added
  spaces; caret lands after the token. `{field}` and `[param]` are valid both in plain text and inside
  `=formulas` (the formula lexer reads `{…}` as FIELD and `[…]` as PARAMETER, `formulaEngine.ts:107-112`),
  so one token works everywhere.
- A filter box above the tree (matches field names case-insensitively) — the "can't remember the
  name" problem is also a "can't find it in a long list" problem.
- Footer: Cancel / OK. OK writes `content` once (one undo step). Cancel / Esc discards. Ctrl/⌘+Enter = OK.
- Strings in `i18n/en.ts` and `i18n/th.ts`. `useT()` works inside the portal — React context crosses
  portals, and `DataPreviewDialog.tsx` already does this.

## Constraints

- Designer must stay self-contained under `src/carmenReportDesigner`; `engine/` stays DOM-free and unchanged.
- XML template format needs no change (`engine/xml/defaults.ts` treats both keys as optional strings).
- No new libraries.
- Per user preference: no new test files unless asked; run `bun run typecheck`, `bun run lint`,
  `bun run check:report-engine` (should be untouched — it proves the engine didn't move).

## Left to the builder

- Exact dialog size, icons, and the `…` button's look (follow existing designer/property-panel style).
- Where `normalizeTextFields` lives (`utils/` beside `elementFactory.ts` is a reasonable home).
