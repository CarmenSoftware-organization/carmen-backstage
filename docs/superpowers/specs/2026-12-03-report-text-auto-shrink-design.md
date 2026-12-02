# Report Designer — Text AutoShrink (shrink font to fit)

> 2026-12-03 · gap matrix P1 #20 (second half; the Total→Count half shipped in #544)
> Paths are relative to `src/carmenReportDesigner/` unless they start with `src/` or `docs/`.

## Intent

FastReport templates being converted to Carmen Report Designer use `AutoShrink="FontSize"`: when a
value is too long for its box, FastReport prints it smaller (down to a minimum) instead of clipping it.
Carmen has no equivalent, so the converter drops it with an info note
(`convert/frx/elements.ts:213`) and those values print wrong: the preview clips a no-wrap value on one
line, while the PDF **ignores `wordWrap`** (`engine/pdf/text.ts` `drawText` always wraps) and spills it over
several lines out of its box. Goal: a converted template prints the
same way FastReport did, and a designer author can turn the same behaviour on by hand.

**Evidence** (DEV snapshot of `reports-backup`, 56 FastReport templates, 2026-12-01): 9 templates,
19 text objects. All 19 are `AutoShrink="FontSize"` with `AutoShrinkMinSize="6"`. 15 are single-line
(`WordWrap="false"`), 4 wrap. 8 sit in a DataBand (value changes per row); the rest are in group
headers/footers, page header, report summary.

## Goals
- Text element property: shrink the font to fit the box, with a minimum size.
- PDF (browser + Node `report-render` CLI) and the designer preview both honour it.
- FRX converter maps `AutoShrink="FontSize"` + `AutoShrinkMinSize` onto it.
- Designer UI to switch it on and set the minimum.

## Non-goals
- `AutoShrink="Width"` (FastReport can shrink the box width instead) — 0 templates use it.
- Table cells, crosstab cells, chart/barcode labels — text elements only.
- Growing the font up to fill a box (only shrink).
- Re-converting already converted templates; they pick it up when converted again.

## Anti-goals
- Changing page layout: a shrunk element keeps its box, so pagination and every existing golden stay byte-identical.
- Shrinking text that already fits (must print at its set size, exactly as today).
- Shrinking below the minimum to force a fit.
- Changing any text element that does not have `autoShrink` on — including the PDF-ignores-`wordWrap` bug for ordinary text, which is a separate change (it would alter existing output).

## Approaches (user picked B, 2026-12-03)

| | Where the size is decided | Trade-off |
|---|---|---|
| A | Layout stage (`engine/reportRenderer.ts` `layoutBandElements`, next to CanGrow), with the estimating `measureTextHeight` | One place, preview and PDF identical; but the estimate counts every Thai character as 1 em, so Thai text would visibly over-shrink |
| **B ✔** | Draw stage: PDF measures with real font metrics (`fonts.width`), preview measures in the DOM | Exact fit per renderer, layout untouched; two implementations, preview and PDF may differ by a fraction of a point |

## Fit rule (both renderers)

Inputs: text, box size minus padding, font, set size `S`, min size `M` (`M = min(M, S)`).
- **No wrap** (`wordWrap: false`): largest size in `[M, S]` at which the widest line (split on `\n`) fits the inner width. **The PDF prints an `autoShrink` no-wrap element without wrapping** (lines split only on `\n`), as FastReport and the preview do — at `M` a line that still does not fit runs past the box edge in the PDF and is clipped in the preview. *(my call — matches FastReport; `drawText` needs a no-wrap option used only for these elements)*
- **Wrap** (`wordWrap: true`): largest size in `[M, S]` at which the wrapped lines (same `wrapLines` the PDF already uses) fit the inner height, using the renderer's line height (`size * 1.15` in PDF), **and** every wrapped line fits the inner width (an unbreakable token wider than the box keeps shrinking). *(my call)*
- Fits at `S` → print at `S` (no change). Doesn't fit at `M` → print at `M`.
- `M` is in the same unit as `font.size` (the converter already copies FRX font sizes into `font.size` unchanged).
- Step: 0.5 pt (search downward or bisect — builder's call). Sizes are in pt as `font.size` is today.
- Underline, vertical/horizontal align, rotation all use the shrunk size.
- `autoSize` (CanGrow) and `autoShrink` both on: grow wins — layout grows the box first (estimate, as today), then the draw stage only shrinks if the grown box (its final laid-out height) still does not fit. 7 of the 19 FRX objects have `CanGrow="true"`.
- Preview and PDF measure differently (DOM vs font metrics). A difference of one wrapped line, and so a visibly different size, is accepted; no shared measuring helper. *(my call — the PDF is what gets printed)*

## Data model (decided)

`TextElement` in `types/index.ts` gains:
```ts
/** Shrink the font (down to autoShrinkMinSize) when the text does not fit the box. */
autoShrink?: boolean;
/** Smallest font size autoShrink may use, in pt. Default 6 (FastReport's AutoShrinkMinSize default in our templates). */
autoShrinkMinSize?: number;
```

**XML dialect — my call, flag on review:** add both to the text element defaults
(`engine/xml/defaults.ts` → `defaultElement("text")`: `autoShrink: false`, `autoShrinkMinSize: 6`) so
they are written as plain attributes, and update `engine/xml/defaults.frozen.json` in the same change
(`bun run check:report-engine` compares it).
**Compatibility trap:** `engine/xml/parse.ts` `readElement` *fails* on an attribute that is not in the
defaults ("Unknown attribute"). A template saved with `autoShrink="true"` by the new backstage will not
parse in a `report-render` built before this change. Therefore **deploy order: rebuild `report-render`
and ship micro-report first, then backstage** (same rule as earlier engine changes: `bun run
build:report-render -- --out ../micro-report/report-render` + bump `report-render.version`).
The template XML is read only by backstage (designer, list, converter) and `report-render` (micro-report); no other consumer needs ordering.
Rejected alternative: leave the keys out of the defaults so the serializer stores them in `<Extra>` JSON
(old parsers keep them as unknown keys, no ordering) — it hides a first-class property in an escape hatch.

## Pieces

1. **PDF** — `engine/pdf/text.ts` `drawText` (and its caller `engine/pdf/index.ts:164`): when the element
   has `autoShrink`, compute the fitted size with `fonts.width` before wrapping/drawing. Keep `drawText`'s
   signature usable by table/crosstab callers (they never shrink). Must stay DOM-free and ES5-safe
   (no `for…of` over strings — backstage compiles for ES5).
2. **Preview** — `lib/components/Elements/TextContent.tsx`, preview mode only: after render, if the content
   overflows (`scrollWidth > clientWidth` for no-wrap, `scrollHeight > clientHeight` for wrap), step the
   CSS font size down to the minimum. Design mode shows the set size (author is editing the box, values are placeholders).
3. **UI** — `lib/components/PropertyPanel/TextProperties.tsx`: a "Shrink to fit" switch next to Word wrap; a
   min-size number input shown when it is on. Thai + English labels in the designer i18n.
4. **Converter** — `convert/frx/elements.ts:213`: `AutoShrink="FontSize"` → `autoShrink: true`,
   `autoShrinkMinSize` = `AutoShrinkMinSize` (default 6 when absent); drop the info note.
   `AutoShrink="Width"` keeps an info note ("not converted").
5. **Golden** — one new fixture pair in `engine/fixtures/` (long Thai + Latin values, wrap and no-wrap,
   one that already fits, one that still overflows at the minimum). Existing 27 goldens must not change
   (layout untouched). Golden captures layout, not drawn font size, so the fitted size itself is checked
   by a probe of `drawText`'s chosen size (or the PDF text ops) — builder's call how.
6. **Docs** — gap matrix: #20 done; remove AutoShrink from the converter issues list.

## Left to the builder
- Search strategy (step vs bisect), exact preview implementation (effect timing, avoiding a visible flash).
- Whether the PDF fit lives in `drawText` behind an option or in a helper the PDF element painter calls.
- i18n key names.

## Verification
typecheck · lint · `bun run test` · `bun run check:report-engine` (27 + new fixture) · rebuild
`report-render` and print a converted AutoShrink template through the CLI · browser preview check (Thai UI)
— the browser and real-print checks are manual.
