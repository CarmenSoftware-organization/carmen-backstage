# Report Designer Honest Settings — Phase A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make B1, B2 and B5–B13 change the printed PDF and the preview the way they change the canvas, including tables that split across pages.

**Architecture:** PDF-only settings (B5–B12) are fixed in `engine/pdf/*`. Settings that change layout (B1 conditional formats, B2 columns, B13 table split + repeat header) are fixed in the paginator `engine/reportRenderer.ts`. It writes its results onto the rendered element copies and band positions, so the PDF writer and the HTML preview (`lib/components/Canvas/PreviewPage.tsx`, `PreviewBand.tsx`) both pick them up.

**Tech Stack:** TypeScript, jsPDF, `qrcode`, Bun scripts (`check:report-engine`, `build:report-render`), React preview.

**Spec:** `docs/superpowers/specs/2026-12-02-report-designer-honest-settings-design.md` (Phase A section plus "Rules settled after the builder check" items 1, 2, 3 and 7)

## Global Constraints

- The engine stays pure TS and DOM-free (`src/carmenReportDesigner/engine/`), because micro-report runs the same code.
- After every engine change run `bun run check:report-engine`. A golden is updated only on purpose: name it in the commit message and give the reason.
- Templates that use none of B1/B2/B13-split must paginate exactly as before. Every golden not named in a task stays byte-identical.
- No new `*.test.ts` files (user preference). Gates are `bun run typecheck`, `bun run lint`, `bun run test` (existing suite) and `bun run check:report-engine`. Visual checks come from rendering fixtures to PDF with the CLI and reading the PDF.
- Render command used below as **RENDER(name)**: `bun src/carmenReportDesigner/cli/report-render.ts src/carmenReportDesigner/engine/fixtures/<name>.report.json src/carmenReportDesigner/engine/fixtures/<name>.data.json -o <scratchpad>/<name>.pdf --fonts public/report-designer/fonts/sarabun` (use `{}` in a scratch file when the fixture has no data file).
- A new fixture is `<name>.report.json` + optional `<name>.data.json`, and its golden is created with the update path that `scripts/check-report-engine.ts` provides (read its header; if no `--update` exists for goldens, add one that writes `golden/<name>.json` for named fixtures only).
- Default for QR error level stays `"M"`. Multi-column flow is DownThenAcross. Columns are ragged.
- Commit after every task. Work on branch `fix/report-designer-honest-settings` in this repo. In micro-report, use branch `chore/report-render-honest-settings-a` (never commit on its `main`).

## Review Focus

1. **Existing goldens unchanged.** Every fixture that does not use the setting a task touches must still match its golden. The check run after each task proves this. A diff in an unrelated golden is a bug, never a golden update.
2. **Table taller than a whole page.** A table with more rows than fit on one empty page must split across N pages, not loop forever or lose rows. The `table-split` fixture needs enough rows for at least 3 pages.
3. **Rotation with non-zero x/y inside a band of a later page.** Rotation must turn about the element's own centre on the page, not the page origin. The `pdf-settings` fixture puts a rotated element in a data band that lands on page 2.
4. **Conditional format whose condition throws or references a missing field.** The element must render with its base style and the page must not fail. The `conditional` fixture gets one broken condition.
5. **Multi-column with a page header/footer and a summary.** Full-width bands stay full width. Data rows restart in column 0 on each new page. The summary goes below the tallest column. The `multi-column` fixture gets a page footer and a summary band if it lacks them.

---

### Task 1: PDF text: vertical align, underline, borders (B5, B6, B7)

**Files:**
- Modify: `src/carmenReportDesigner/engine/pdf/text.ts` (`TextStyle`, `TextBox`, `drawText`)
- Modify: `src/carmenReportDesigner/engine/pdf/index.ts:124-139` (`case "text"`)
- Create: `src/carmenReportDesigner/engine/fixtures/pdf-settings.report.json` (+ `.data.json`) and its golden

**Interfaces:**
- Produces:
  - `TextStyle` gains `underline?: boolean`.
  - `TextBox` gains `v?: "top" | "middle" | "bottom"`.
  - `drawText` computes the first baseline from `v`, the line count and `pad[1]`/`pad[3]`, and ignores `baseline` when `v` is set.
  - New `drawBorders(pdf: jsPDF, b: BoxPx, borders: Borders | undefined): void` in `pdf/shapes.ts`, reused by Task 2.

- [ ] **Step 1: Vertical align.**
  - Block height = lines × `size × LINE_HEIGHT`.
  - top: baseline = `y + pad[1] + size × 0.8`.
  - middle: centre the block in the box, so a single line keeps the old `y + h/2 + size/3` within 1px.
  - bottom: last baseline at `y + h − pad[3] − size × 0.2`.
  - Pass `el.verticalAlign` from `index.ts`, defaulting to `"middle"` so old output is unchanged.
- [ ] **Step 2: Underline.**
  - Per drawn line, draw one stroke from `x` to `x + w`.
  - Position: `baseline + size × 0.1`, thickness `max(0.5, size / 16)`, in the text colour.
  - Use the measured width of the trimmed line, so it is Thai-safe and covers the whole run.
- [ ] **Step 3: Borders.**
  - `drawBorders` draws each present edge of `Borders` with its own width and colour.
  - The edge's `style` maps to the dash pattern from Task 2's `dashFor`. Until Task 2 lands, solid only; Task 2 wires the dash.
  - Call it after the text is drawn.
- [ ] **Step 4: Fixture `pdf-settings`.**
  - One page header plus a data band with 3 rows. Text elements:
    - vertical align top, middle and bottom, each 60px tall;
    - an underlined Thai text ("ทดสอบขีดเส้นใต้");
    - a text with 4 borders of different colours.
  - Create its golden.
- [ ] **Step 5: Verify.**
  - Run `bun run check:report-engine`. Expected: all pass, `pdf-settings` new, no other golden changed.
  - Run RENDER(pdf-settings) and read the PDF. The three texts sit top/middle/bottom, the underline spans the Thai text, and the 4 borders show.
- [ ] **Step 6: Commit** `fix(report-engine): PDF honours text vertical align, underline and borders (B5–B7)`

### Task 2: PDF shapes, image fit, QR level, rotation (B8–B12)

**Files:**
- Modify: `src/carmenReportDesigner/engine/pdf/shapes.ts` (`drawRect` radius, `drawLine` dash, add `dashFor`)
- Modify: `src/carmenReportDesigner/engine/pdf/index.ts:106-165` (`drawElement`)
- Modify: `src/carmenReportDesigner/engine/pdf/image.ts:332` (`drawImage`)
- Modify: `src/carmenReportDesigner/engine/pdf/barcode.ts:373-377` (`drawQr`)
- Modify: fixture `pdf-settings` (add elements)

**Interfaces:**
- Consumes: `drawBorders` from Task 1.
- Produces:
  - `dashFor(style: BorderStyle | undefined, width: number): number[] | null`, which returns null for solid.
  - `drawRect(pdf, b, fill, stroke, radius = 0)`.
  - `drawLine(pdf, a, b, color, width, dash: number[] | null = null)`.
  - `drawQr(p, value, b, level: "L"|"M"|"Q"|"H" = "M")`.

- [ ] **Step 1: B9.** Use `pdf.roundedRect` when `radius > 0`, clamping radius to `min(w, h) / 2`. Pass `el.borderRadius` for rectangles.
- [ ] **Step 2: B10.**
  - `dashFor`: dashed → `[3w, 2w]`, dotted → `[w, w]` with a round cap, solid/undefined → null.
  - Set it with `pdf.setLineDashPattern` and reset to `[]` after the stroke.
  - The line element passes `el.style`. `drawBorders` and rectangle `borders` use it too.
- [ ] **Step 3: B11.**
  - In `drawImage`, compute the drawn box from the intrinsic size the prepared image already has.
  - `fill` = the box as today.
  - `contain` = scale `min`, centred.
  - `cover` = scale `max`, centred, clipped to the box (jsPDF `saveGraphicsState` + `rect(...).clip().discardPath()` … `restoreGraphicsState`).
  - Undefined counts as `fill`, so old output is unchanged.
- [ ] **Step 4: B12.** Pass `el.errorLevel` into `QRCode.create(value, { errorCorrectionLevel: level })`.
- [ ] **Step 5: B8.**
  - In `drawElement`, when `num0(el.rotation) !== 0`, wrap the switch in a transform that rotates by `-rotation` degrees about the box centre in PDF space.
  - Use `pushBoxTransform` (`shapes.ts:214`) if its contract fits. Otherwise add `pushRotation(pdf, pageHeightPt, cx, cy, deg): () => void` beside it.
  - Restore after drawing. Remove the comment at `index.ts:107`.
- [ ] **Step 6: Fixture.** Add to `pdf-settings`:
  - a rounded rect (radius 12);
  - dashed and dotted lines;
  - three images (contain, cover, fill) using a non-square data-URI PNG;
  - QR codes at L and H;
  - a text rotated 30° and a rectangle rotated 90°, inside the data band, with enough rows that one rotated element lands on page 2 (Review Focus 3).
  - Update its golden; only `pdf-settings` may change.
- [ ] **Step 7: Verify.**
  - `bun run check:report-engine` passes.
  - Read the RENDER(pdf-settings) PDF and confirm each setting is visible.
  - The L and H QR codes have different module counts.
- [ ] **Step 8: Commit** `fix(report-engine): PDF honours radius, line dash, image fit, QR level and rotation (B8–B12)`

### Task 3: Conditional formats applied by the engine (B1)

**Files:**
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts` (`applyConditionalFormatting` ~L620, and the per-band element layout that builds element copies, `layoutBandElements` ~L892)
- Modify: fixture `conditional` (add one broken condition) and its golden (deliberate)

**Interfaces:**
- Produces:
  - `applyConditionalFormatting(element, dataRow, ctx?: RenderContext): ReportElement`. It returns a **copy** with overrides written onto the element's own fields: `backgroundColor`, `font.color`, `font.bold`, `font.italic`, `font.underline`.
  - It no longer returns CSS. Delete the CSS shape and fix any callers (`trail callers applyConditionalFormatting`).

- [ ] **Step 1:** Change the function as above.
  - The condition is evaluated with the band's `renderContext`.
  - A throwing condition is skipped (Review Focus 4).
  - Later formats override earlier ones.
  - Height is never re-measured (spec rule 7).
- [ ] **Step 2:** Call it for every element when a band's element copies are built with a data row.
  - In the page header/footer rebuild pass (`makePageHeaderBand`/`makePageFooterBand`), call it again so `pageNumber` and `totalPages` conditions see real values.
- [ ] **Step 3:** Fixture `conditional`: add one element whose condition references a missing field and one whose condition is a syntax error.
- [ ] **Step 4: Verify.**
  - `bun run check:report-engine` shows only `conditional` differs. Inspect the diff: overrides appear only on rows whose condition holds.
  - Update that golden only.
  - RENDER(conditional) shows coloured rows.
  - Run `bun run dev:localhost`, open the designer preview of the fixture XML, and confirm the same colours show in the HTML preview without preview code changes. If they do not, make `ElementRenderer` read the overridden fields.
- [ ] **Step 5: Commit** `fix(report-engine): apply conditional formats in engine output (B1) — golden conditional updated: rows now carry their overrides`

### Task 4: Tables split across pages, repeat header (B13)

**Files:**
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts`:
  - the paginate loop ~L520-565 (`paginateBands`);
  - table growth in `layoutBandElements` ~L900-940.
- Modify: `src/carmenReportDesigner/core/types.ts` and the mirror `RenderedBand` in `reportRenderer.ts`, adding `continuation?: { elementId: string; part: number }`.
- Create: fixture `table-split` (+ data) and golden

**Interfaces:**
- Produces:
  - `splitBand(band: ExpandedBand, room: number): [ExpandedBand, ExpandedBand] | null`. It returns null when nothing splittable fits, and Task 5 and Phase C reuse it.
  - A splittable element is an element of type `table` today; Phase C adds `subreport`.
  - The second part carries `continuation`.

- [ ] **Step 1: Split rule (spec Phase A + rule 1).**
  - When a band does not fit in the remaining room and holds a grown table:
    - find the last whole table row that fits;
    - part 1 = elements above the table, plus the table truncated to those rows;
    - part 2 = the remaining rows (with the header row first when `repeatHeader` is true), then the elements that were below the table, shifted up.
  - The loop places part 1, starts a new page (or column, Task 5), and handles part 2 recursively, so any number of pages works (Review Focus 2).
  - If even the first row (plus header) does not fit on an **empty** page, place it and let it clip (today's behaviour).
  - Two tables in one band: split at the first one that does not fit.
- [ ] **Step 2:** Bands without a grown table keep the current path exactly.
  - The guard is "band has a table whose rows were grown from data AND the band does not fit".
- [ ] **Step 3: Fixture `table-split`.** It has two data-bound tables:
  - one with `repeatHeader: true`, 120 rows;
  - one with `repeatHeader: false`, 40 rows;
  - a text element below the first table.
  - Create its golden.
- [ ] **Step 4: Verify.**
  - `bun run check:report-engine` passes. Only `table-split` is new, and `table` and `formats` are unchanged (their tables fit).
  - Read the RENDER(table-split) PDF: the first table spans at least 3 pages with its header on each, the second has no repeated header, the text below appears after the last row, and no row is lost (count rows).
- [ ] **Step 5: Commit** `feat(report-engine): split data tables across pages, honour repeatHeader (B13)`

### Task 5: Multi-column layout (B2)

**Files:**
- Modify: `src/carmenReportDesigner/engine/reportRenderer.ts` (`paginateBands`)
- Modify: `src/carmenReportDesigner/core/types.ts` and the `RenderedBand` mirror: add `x?: number; y?: number`. These are offsets inside the content area, set only when `columns > 1`; `columnIndex` already exists.
- Modify: `src/carmenReportDesigner/engine/pdf/index.ts` `paintPage`. Use `rb.x`/`rb.y` when present; otherwise stack as today.
- Modify: `src/carmenReportDesigner/lib/components/Canvas/PreviewPage.tsx` and `PreviewBand.tsx`. Absolutely position bands that carry `x`/`y`, with band width = column width.
- Modify: design canvas data band rendering (`lib/components/Canvas/BandRenderer.tsx`). Draw dashed column guide lines when `pageSettings.columns > 1`.
- Modify: fixture `multi-column` (add page footer + summary if missing) and its golden (deliberate)

**Interfaces:**
- Consumes: `splitBand` from Task 4. A split part continues in the next column before the next page.

- [ ] **Step 1: Layout (spec rule 3).**
  - Column width = `(contentWidth − gap × (columns − 1)) / columns`.
  - Data-row band types (data, detail, groupHeader, groupFooter) are placed in the current column at `y = columnY`. When one does not fit, move to the next column, which starts at the top of the column area. After the last column, start a new page.
  - The column area top is the y right after the page's full-width bands at the top. Full-width types are title, reportHeader, pageHeader, reportFooter/summary and pageFooter. Group headers and footers are data-row bands and flow in columns.
  - A full-width band that follows columns is placed below the tallest column.
  - keepTogether applies within a column.
- [ ] **Step 2:** `columns <= 1` takes the existing code path untouched (all other goldens identical).
- [ ] **Step 3:** PDF and preview honour `x`/`y`. The design canvas shows the guides.
- [ ] **Step 4: Verify.**
  - `bun run check:report-engine`: only `multi-column` differs. Inspect that rows alternate columns down-then-across and that the footer and summary are full width. Update that golden.
  - RENDER(multi-column) looks right.
  - In the browser preview (`bun run dev:localhost`), the fixture shows 2 columns.
- [ ] **Step 5: Commit** `feat(report-engine): lay out data bands in columns (B2) — golden multi-column updated: rows now flow in 2 columns`

### Task 6: Ship to micro-report, update the gap matrix

**Files:**
- Modify: `docs/report-designer/fastreport-gap-matrix.md`. Mark B1, B2 and B5–B13 fixed with this branch, and set the Text and Table rows' status to match.
- Modify (micro-report, branch `chore/report-render-honest-settings-a`): `report-render/` and `report-render.version`.

- [ ] **Step 1:** Run `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`. Expected: all pass.
- [ ] **Step 2:** Run `bun run build:report-render -- --out ../micro-report/report-render`.
  - Set `REPORT_RENDER_SOURCE=carmen-backstage@<HEAD short sha>` and `REPORT_RENDER_SHA256=<sha256 of report-render.mjs>` in `../micro-report/report-render.version`.
  - Commit in micro-report on the named branch: `chore(report-render): honour designer settings B1, B2, B5–B13`.
- [ ] **Step 3:** Update the gap matrix doc, then commit in backstage: `docs(report-designer): B1, B2, B5–B13 fixed`.
