# Report Designer Property Panel — schema-driven grid

Date: 2026-12-09 · Repo: `carmen-backstage-plugin-reporting` (submodule at `src/plugins/reporting`), code under
`carmenReportDesigner/lib/components/PropertyPanel/`.

## Intent

The user works mostly on templates **converted from FastReport (FRX)** and finds the Property Panel hard to use, with
data "missing". An audit (2026-12-09) found **no round-trip loss**: unknown keys survive save/load through `<Extra>`.
What is missing is *visibility*: the converter and engine use properties the panel has no control for, so the user
cannot see or change them. The cause is structural — every element type's panel is hand-written JSX
(`TextProperties.tsx`, `LineProperties.tsx`, …), so each new model property needs a hand edit and some were never added.

The fix: describe the simple properties of each element type in a **property schema** and render them with one
generic renderer, so (a) every FRX-relevant property is shown, (b) multi-select, units, tooltips and search come from
the schema instead of per-file code, and (c) a test catches a model property that has no schema entry.

## Goals

1. Every property the engine reads or the FRX converter writes is visible and editable (list in *Gaps* below).
2. Multi-select edits the properties the selected elements share; differing values show as mixed (`—`).
3. Every numeric input shows its unit; lengths follow the ruler unit, others say `px`, `pt`, `°`, `%`.
4. Every row has a tooltip (one-line help) in EN and TH.
5. Usable at the 300px panel width: no editor narrower than ~140px.
6. Band rows show only the properties that apply to that band type.
7. Data sources can be edited after they are added.
8. Search / A-Z work from schema data, not a DOM pass.

## Non-goals

- No change to the report model, XML format, engine or converter. Panel only (plus i18n strings and CSS).
- No redesign of the canvas, ribbon, layer panel or Validate panel.
- No editor for `Report.parameters`, `Report.styles`, `Report.variables` (see *Calls made*).
- No move to the app's shadcn primitives: the designer keeps its own `.rd-root` CSS and `--c-*` variables.

## Anti-goals

- Any template that opened and printed before must open, save and print byte-identically unless the user edits it.
- Editing one field must never rewrite another (today: changing a border style resets its width to 1 and colour to
  black, `TextProperties.tsx:36`, `CellProperties.tsx:51`).
- Undo granularity must not get worse (one undo step per edit burst, as `editElement` does now).

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Patch the hand-written panels: add the missing rows, fix widths/units/tooltips | Lowest risk, fastest; multi-select stays special-cased and the next model property can go missing again |
| **B (picked)** | **Schema for simple properties + generic renderer; keep bespoke editors for complex ones** | ~2× A; removes the cause, gives multi-select/units/tooltips/search for free |
| C | Raw "Advanced" key/value tab | Cheapest visibility; does nothing for usability; user must know key names |

User picked **B** on 2026-12-09.

## Design

### Schema

`PropertyPanel/schema/` — one file per element type plus `common.ts` (base element) and `band.ts`.

```ts
interface PropDef<T> {
  key: string;                 // dotted path into the element: "lineWidth", "font.size", "padding.top"
  label: keyof Strings;        // i18n key
  help: keyof Strings;         // i18n tooltip key
  section: SectionId;          // "basic" | "layout" | "appearance" | "text" | "data" | "behavior" | type section
  editor: EditorKind;          // "text" | "number" | "length" | "color" | "switch" | "select" | "segmented"
                               //  | "font" | "borders" | "padding" | "field"
  unit?: "ruler" | "px" | "pt" | "deg" | "pct";
  options?: { value: string; label: keyof Strings }[];
  bind?: boolean;              // ƒ expression button (uses existing PropRow/ExprContext)
  showIf?: (el: T) => boolean; // e.g. autoShrinkMinSize only when autoShrink
  default?: unknown;           // value shown when absent; writing the default writes `undefined` back
                               // so untouched templates stay byte-identical
  min?: number; max?: number; step?: number;
}
```

### Renderer

`SchemaSection` renders the defs of one section through `PropRow` (kept: it already owns the ƒ binding).
Editors are small components keyed by `EditorKind`; `LengthInput`, `PropSwitch`, `Segmented`, `BorderEdit` are reused.

### Bespoke editors kept (bugs fixed, not rewritten)

Chart series, table + cell (`TableProperties`/`CellProperties`/`TableEditor`), conditional formats, band conditions
(`BandConditions`), detail band binding, subreport, data sources. They render as sections after the schema sections.

### Gaps closed (from the audit)

| Element | Property | Editor |
|---|---|---|
| all | `printOn` (band types) | multi-select checklist |
| text | `autoSize` | switch |
| text, cell | border **width** per edge | `borders` editor gains width; style change keeps width & colour |
| rectangle | `borders` per edge (overrides borderColor/borderWidth) | `borders` editor, with a note that it overrides |
| line | `lineWidth` | number, `px` |
| barcode | `dataField` | field picker |
| barcode | `format` — show the stored value even if outside the list (e.g. `QR`) | select |
| qrcode | `dataField`, `size` | field picker, number |
| data source | edit name / url / method / query after creation | inline edit form in `DataSourcePanel` |

### Borders editor (text, cell, rectangle, conditional formats)

Per edge: style select (`none` = edge absent), width (`px`), colour. An absent edge shows style `none` with width and
colour disabled. The first style pick writes `{ style, width: 1, color: "#000000" }` (today's default in
`ElementProperties.tsx` conditional formats). After that, changing any one of the three writes only that path.
Nothing is written on focus/blur; an edge is written only when the user changes a value — so untouched templates
stay byte-identical. Choosing `none` deletes the edge.

### Multi-select

When `selectedElementIds.length > 1`: show the sections whose defs exist on **every** selected type (common + shared
type defs). A value equal across all elements shows normally; otherwise the editor shows mixed (`—` / indeterminate
switch). An edit writes to all selected elements in **one** history entry — new store action
`updateElements(ids, writes)` (one `set`, one `growBands` call). Bespoke sections are hidden in multi-select.

**Writes are path-based, merged per element** (builder-check call): every editor emits `{ path, value }`
(`"font.size"`, `"borders.top.width"`), and the store applies each path to *each* element's own object. Editors never
send a whole sub-object built from the first element, so editing `font.size` on three elements keeps each one's own
family/bold/colour. Single-select uses the same path write (via `updateElements([id], …)`), so PR 1 builds the write path
once. Composite editors (`font`, `borders`, `padding`) compute mixed state **per sub-field**.

### Bands

Bands are **not** moved into the schema (builder-check call): their rows live in `PropertyPanel.tsx` and
`BandConditions.tsx`, write through `editBand` (its own 1-second burst undo), and are few. PR 2 adds one map
`BAND_PROP_APPLIES: Record<string, BandType[]>` that both files consult to hide rows that do not apply:
`groupExpression` → group header only; `dataSourceId`, filter, sort → data band; `printOnBottom` → report footer;
`keepGroupTogether` → group header (as today). Band rows get the same units, tooltips and widths as element rows.
No `Coverage` check for bands.

### Layout & CSS

- Label column `--prop-name-col` 44% → 38% with `min-width: 96px`; long labels wrap to two lines, no ellipsis.
- Below 280px panel width, rows stack (label above editor).
- `.prop-input-sm` cap removed; numeric editors fill the value column with the unit as a suffix inside the box.
- Tooltips: native `title` on the label plus `aria-describedby` (no new library).
- Section open/closed state persisted per section id in the designer store (survives selection changes).

### Search / A-Z

Filtered from schema defs (label + help text, both languages' current locale) rather than `propGridFilter.ts`'s DOM
pass. Bespoke sections keep the DOM filter until migrated; `propGridFilter.ts` stays for them only.

### Coverage check (compile time, not a test)

Each type's schema is typed so that **every top-level key of the element interface must be accounted for**:

```ts
type Coverage<T> = { [K in keyof Required<T>]: PropDef<T>[] | NotInPanel };
// NotInPanel = { notInPanel: string }  — the reason
```

Adding a property to `LineElement` without a schema entry or a `notInPanel` reason fails `bun run typecheck`.
All **10** element types get a schema file. Simple keys of the bespoke types are schema defs rendered before the
bespoke section (chart `backgroundColor`; table `repeatHeader`, `dataField`; subreport `masterField`, `childField`).
`notInPanel` entries: `id`, `type`, `zOrder` (canvas arrange), `expressions` (ƒ buttons), render-only
`boundRow`/`boundContext`/`subParts`, deprecated `dataField`/`expression` on text, and keys owned by a bespoke editor
(`chartData`, `tableData`, `conditionalFormats`, subreport `reportId`/`reportPath`/`parameters`). Static check, so it runs in the existing gates; no
new test files (the user's standing rule is no new `*.test.ts` unless asked).

## Delivery — 3 PRs, each in the plugin repo first, then the submodule pointer in the host

1. **Schema + renderer + FRX gaps** — schema/renderer, schema files for all 10 element types (simple panels replaced; bespoke sections kept), close every row in
   *Gaps* except data sources, border-width fix, compile-time coverage check.
2. **Usability** — multi-select + `updateElements`, band `appliesTo`, layout/CSS, units, tooltips (EN+TH),
   persisted section state, schema-based search.
3. **Data sources + chart data** — edit existing sources; chart fixed data shows an inline error for a non-numeric
   entry instead of silently becoming 0.

Each PR: `bun run typecheck`, `bun run lint`, `bun run check:report-engine` (must stay green: panel-only change),
manual browser check on DEV with one converted FRX template (open → edit a migrated field → save → reopen →
print preview unchanged).

## Calls made (not asked)

- **No `Report.parameters` editor.** The engine takes parameter values from the host (`Param.*` from the template's
  Dialog XML, `BU.*`); `Report.parameters` is written as `[]` by the converter and nothing reads it for printing.
  An editor would create values that do nothing. The existing host parameter chip list in the Data tab stays.
- **No `styles` / `variables` editors** — always empty from the converter, unused by the engine.
- `zOrder` stays canvas-only (arrange commands), listed in `NOT_IN_PANEL`.
- i18n strings live in the designer's own `carmenReportDesigner/i18n`, not the plugin's `i18n/en.ts`/`th.ts`.

## Left to the builder

- Exact section grouping per type, editor component internals, file split inside `schema/`.
- How `default` is chosen per def (read from `engine/xml/defaults.ts` where one exists).
