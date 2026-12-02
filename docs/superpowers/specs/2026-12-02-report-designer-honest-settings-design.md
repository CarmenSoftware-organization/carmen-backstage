# Report Designer: make every designer setting real in the PDF (B1–B14)

Date: 2026-12-02 · Size: project (3 phases, 3 branches)
Source: `docs/report-designer/fastreport-gap-matrix.md` §1 table B1–B14 (P0 #1)

## Intent

Carmen Report Designer lets users set 14 things that the engine or the PDF writer then
ignores. A user designs a report, sees it right on the canvas, prints, and gets something
different. That breaks trust in the designer more than a missing feature would. The user
chose to make all 14 **work for real**, not hide them.

## Goals / non-goals / anti-goals

- **Goal:** every setting in B1–B14 changes the printed PDF (browser and micro-report
  `report-render`) the same way it changes the canvas.
- **Goal:** each phase merges and ships alone; earlier phases never wait for later ones.
- **Non-goals:** CJK fonts; Microsoft fonts; text watermarks (stored overlay is an image);
  subreport nesting deeper than one level; a subreport's own page header/footer; a
  subreport that runs one query per parent row; splitting arbitrary bands across pages
  (only tables and subreports grow by rows, so only they split).
- **Anti-goals:** changing how existing templates look *without saying so*. Every golden
  that changes is changed on purpose, named in the plan, and the reason is in the commit.
  Breaking pagination of templates that use none of these settings is a failure even if
  B1–B14 work.

## Constraints

- Engine stays pure TS and DOM-free (`src/carmenReportDesigner/engine/`); micro-report runs
  the same code via `report-render.mjs`.
- After every engine change: `bun run check:report-engine`; goldens updated only on purpose.
- Each phase ends with `bun run build:report-render -- --out ../micro-report/report-render`
  and a bump of micro-report's `report-render.version` (on a branch in micro-report too).
- XML dialect: stored XML omits defaults (`xml/defaults.frozen.json`); a new attribute needs a
  default there (`--update-defaults`), and old templates must keep parsing.
- Per user preference: no new `*.test.ts` files; typecheck + lint + existing suite +
  `check:report-engine`; manual check by printing fixtures.
- Fonts must be free to embed and redistribute (OFL or equivalent).

## Finding that shapes the work

Bands never split across pages today: `renderReportPaginated` (`engine/reportRenderer.ts`
~L520–565) moves a band that does not fit to the next page and lets one taller than a page
overflow. So B13 (repeat table header "on every page") has no page to repeat on, and a
per-row subreport with many child rows would overflow. **Row-boundary splitting for table
and subreport elements** is therefore part of Phase A (for tables) and reused in Phase C.

## Approaches considered

**Delivery**
- **One spec, three plans/branches A → B → C (picked).** Each phase is usable on merge;
  costs three `report-render` rebuilds for micro-report.
- One branch for everything: one rebuild, but a huge review and finished fixes wait on the
  riskiest part (subreport).

**B4 fonts**
- Free Thai fonts + Liberation (metric-compatible Arial/Times/Courier) — **picked by user.**
- Free Thai fonts only: smaller, but old templates set to Arial change metrics.
- Keep the Microsoft list: not legal to embed or ship.

**B14 subreport, when it prints**
- Once per report: small, reuses dataset sources as-is.
- **Once per parent data row, master-detail (picked by user)**, fetched once and keyed, like
  the existing detail band (`masterField`/`childField`, `reportRenderer.ts:268-283`).

**B14 subreport, how it is drawn**
- **Flatten the child's bands into the element's box, element grows (picked).** The current
  placeholder code (`reportRenderer.ts:943`) already has this shape.
- Child paginates as a full report: closer to FastReport, ~3× the work, rewrites pagination
  the goldens freeze.

## Phase A — engine/PDF (B1, B2, B5–B13 + table splitting)

| # | Setting | Decision |
|---|---|---|
| B1 | Conditional formats | Engine applies `applyConditionalFormatting` (`reportRenderer.ts:622`) per rendered element with its own data row; overrides land in the rendered element's style (background, color, bold, italic, underline). Condition sees real `pageNumber`/`totalPages` where available. Golden `conditional` changes on purpose. |
| B2 | Multi-column (`pageSettings.columns`, `columnGap`) | Data-row bands (data, detail, group header/footer) flow **down column 1, then column 2** (FastReport's default, DownThenAcross); column width = (content width − gaps) / columns. Title/report header/summary/page header/footer stay full width. Golden `multi-column` changes on purpose. |
| B5 | Text vertical align | PDF honours top/middle/bottom (`pdf/text.ts`). |
| B6 | Underline | PDF draws it, Thai-safe (under the glyph run, not per char). |
| B7 | Text borders | PDF draws per-side borders with style/width/color like shapes. |
| B8 | Rotation | PDF rotates text and elements about the box centre, same as canvas. |
| B9 | Rounded rect radius | PDF draws `roundedRect`. |
| B10 | Line dash/dot | PDF sets a dash pattern from line width. |
| B11 | Image fit | `contain`/`cover`/`fill` computed from intrinsic size; `cover` clips to the box. |
| B12 | QR error level | Use the element's L/M/Q/H (`pdf/barcode.ts:377`), default M. |
| B13 | Table repeat header | Tables split at row boundaries when the band does not fit; with `repeatHeader`, the header row repeats at the top of each continuation. Without it, continuations have rows only. |

Table splitting rule: a band containing a grown table that does not fit splits at the last
whole table row that fits; other elements of the band stay with the first part. A single
row taller than a page is drawn and clipped (as today). Existing goldens whose tables fit
on one page must not change.

## Phase B — overlay and fonts (B3, B4)

**B3 overlay (image watermark).** Stored as `<Overlay enabled src opacity printOnly>`
(`engine/xml/parse.ts:473`, `OVERLAY_ATTRS` L237).
- PDF: draw the image on every page, centred and fit `contain` inside the page margins, at
  `opacity`, **above** content (FastReport overlay semantics).
- Canvas/preview: drawn the same unless `printOnly` (then PDF only).
- UI: new "Overlay / Watermark" section in page settings: enable switch, image (upload/URL
  using the same image path policy as picture elements), opacity slider, print-only switch.
- Remote `src` obeys the CLI's existing image host allow-list and byte limits.

**B4 fonts.** Dropdown becomes: Sarabun, Noto Sans Thai, Noto Serif Thai, Prompt, Kanit,
IBM Plex Sans Thai (licence checked at build time; dropped if not OFL), Liberation Sans,
Liberation Serif, Liberation Mono.
- Files under `public/report-designer/fonts/<family>/` (browser) and the `--fonts DIR` the
  CLI already takes (micro-report image must ship the same dir). Regular/Bold/Italic/
  BoldItalic where the family has them; fallback chain in `pdf/fonts.ts` unchanged.
  Embedded lazily (only styles drawn), as today.
- Liberation has no Thai glyphs: text runs are split by script and Thai runs drawn with
  Sarabun at the same size.
- Legacy names (all 12 old dropdown names, including Arial/Times New Roman/Courier New, and
  any unknown name) map to **Sarabun**, at render time and when a template opens in the
  designer (so a save migrates it). This is what they print as today, so no existing report
  changes look (user's call, 2026-12-02). Liberation is used only when a user picks it.
- Canvas uses the same files via `@font-face` so measurement matches the PDF.

## Phase C — per-row subreport (B14), backstage + micro-report

**Template.** `SubreportElement` keeps `reportId`, `parameters`; adds `masterField` (parent
row field) and `childField` (child row field). Without both, the child prints all its rows
once per parent row (documented; designer warns).

**Engine.** Takes the child report + its rows instead of `getSubreportTemplate()`.
Child rows are indexed by `childField` once; for each parent row the element renders the
child's report header, data rows whose key matches, and summary, flattened into the box;
the element grows; the band splits at child-row boundaries (Phase A mechanism).
Child page header/footer are ignored. A child's own subreports render empty (depth 1).
`getSubreportTemplate()` remains only as the designer placeholder when no report is picked.

**Designer.** Subreport properties: pick a report (designer-format templates only, lazy
picker), master/child field, parameters. Preview loads the child template via the API and
uses the child's inline sample data.

**CLI.** `report-render` gains a way to receive child templates and rows (e.g. repeated
`--subreport <reportId>=<file>`; rows under a reserved key in data.json). Exact shape is the
builder's call; it must stay backwards compatible (old invocations unchanged).

**micro-report.** For each subreport element (cap 5, like `maxDatasetSources`): load the
child template by id, reject self-reference and non-designer formats, run the child's main
source **once** with the parent's filters (same path as `datasetSourceData`,
`service/designer_render.go:219`), pass template + rows to the CLI. Missing/forbidden child
→ the subreport renders empty and a warning is logged; the parent still prints.

## Rules settled after the builder check (author's calls unless marked)

1. **Elements around a splitting table.** The band is laid out again per part, not cut:
   elements above the table stay on the first part; elements below it move to after the
   table's last part (FastReport shift behaviour). Two tables in one band: the band splits at
   the first table that does not fit; the second follows in the continuation.
2. **Multi-column on screen.** Preview/viewer draws engine output (`paginateReport`), so it
   shows columns automatically. The design canvas only draws column guide lines on data bands;
   it does not flow rows.
3. **Columns × pagination.** A column runs from below the page's full-width top bands (page
   header, plus title/report header on page 1) to above the page footer. Columns are ragged
   (no balancing). A split table/subreport continues into the next column before the next
   page. keepTogether and "group header stays with its first row" apply within a column.
4. **Subreport access and filters.** Same as dataset sources today: the child loads through
   `loadAvailable` (BU availability), self-reference is rejected, and rows come from
   `buildRowsForTemplate(child, buCode, parentFilters)`, so a parent filter the child
   does not have behaves exactly as it does for dataset sources. Unavailable/missing child:
   that subreport prints empty, a warning is logged, the parent still prints (unlike dataset
   sources, which fail the report: a decoration should not block a print).
5. **Subreport without keys / size cap.** Per-row printing needs both `masterField` and
   `childField`; without them the subreport prints empty and the designer shows an error on
   the element. Cap: 5 000 child rows per subreport element after keying; above it the rows
   are truncated and the last line says so; `report-render` never hangs on size.
6. **Legacy font mapping (user's call).** Every legacy name → Sarabun (Phase B, B4). An old fonts directory without the new families degrades to Sarabun
   with a warning, never throws.
7. **Conditional formats and page numbers.** Evaluated when the band is expanded, with the
   data row. Only page header/footer bands re-evaluate them in the existing rebuild pass,
   where page numbers are known. Overrides are style only (colour, weight, slant, underline,
   background) and never re-measure the element's height.

## Left to the builder

- Exact CLI argument and data-key shape for subreports (backwards compatible).
- How the rendered element carries conditional overrides (style fields vs a separate map).
- Font file sourcing/versions, subsetting, and how the micro-report Dockerfile copies fonts.
- Dash lengths for dashed/dotted, overlay layer order details inside jsPDF.
- Which new fixtures to add (at least: table split with/without repeat header, rotation,
  overlay, a Liberation + Thai mixed run, subreport per-row) and their goldens.
