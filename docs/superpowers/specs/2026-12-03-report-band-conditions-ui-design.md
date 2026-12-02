# Report Designer — band conditions UI (filter / sort / print-if / keep-together)

> 2026-12-03 · gap matrix P1 #5, band half. Paths are relative to `src/carmenReportDesigner/` unless they start with `docs/`.

## Intent
The FRX converter writes `filterExpression`, `sortExpressions`, `printIf` and `keepTogether` onto bands
(engine reads them: `engine/reportRenderer.ts:134` sort/filter, `:278` printIf, `:844/:936` keepTogether),
but the designer has no field for any of them. Our team fixing converted templates cannot see or change
them. Goal: see and edit all four in the band's property section.

**Who:** our own team (as #547/#548).

## Scope (user, 2026-12-03)
- **In:** band UI for the four properties.
- **Out:** parameter editor — parameters come from the template's Dialog XML, which backstage already
  edits (Dialog layout editor); a second editor would fork the same data (user decision).
- Out: new engine behaviour, new band properties, CanShrink/PrintOnBottom (#15).

## Anti-goals
- Changing what prints for templates that don't touch these fields.
- An editor that writes a format the engine reads differently (sort strings must stay `field`, `-field`,
  `=formula`, `-=formula`).

## Approach (one sensible way)
Extend the existing "current band" section in `lib/components/PropertyPanel/PropertyPanel.tsx`. The
alternative — a separate band dialog — was not considered further: every other band property lives in this
section, and the Check tab (#547) already lists problems in these fields.

## Decided
- **Which bands:** `printIf` and `keepTogether` on every band. `filterExpression` and `sortExpressions` only on `data` bands (correction 2026-12-03: the engine sorts/filters only the first data band; `:1450` is a subreport's child data band, not a detail band — the original text said
  `data` and `detail` bands — the only bands the engine sorts/filters (`reportRenderer.ts:319, 1105, 1170`)).
- **Print if** (`printIf`) and **Filter** (`filterExpression`): single-line text input plus a button that opens
  `TextEditorDialog` (#548: function list, help, live check). Empty → property removed (`undefined`).
- **Sort**: a list of rows, each = text input (field name, or `=formula`) + ascending/descending toggle +
  move up / move down / remove; "Add sort" appends an empty row. Stored as the engine's strings: descending
  prefixes `-`. A `datalist` offers the band source's field names. Order = priority (first dominates), as
  the engine does. Empty rows are dropped on write; an empty list removes the property.
- **Keep together**: a switch, like the existing page-break switches.
- **Picking a band without elements** *(my call)*: today the section follows the band of the selected element,
  so a band with no elements can't be edited. Rows in the band list become clickable to pick the current band
  (panel-local state); selecting an element still switches to its band.
- TH/EN labels in the designer i18n. Every edit goes through `updateBand` (undoable, marks dirty).

## Left to the builder
Exact layout of a sort row, icons, wording.

## Verification
typecheck · lint · `bun run test` · `bun run check:report-engine` (unchanged) · browser (Thai UI): open an
FRX-converted template with `sortExpressions` → rows shown with correct direction; edit filter via dialog →
preview reflects it; toggle keep-together → saved; pick an empty band from the list → its section shows.
