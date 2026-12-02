# Report Designer honest settings — Phase B (B3 overlay, B4 fonts) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The font a user picks and the overlay/watermark a user sets both print in the PDF (browser and micro-report `report-render`) the way the canvas shows them.

**Architecture:** One DOM-free font catalogue (`engine/fontFamilies.ts`) is shared by the PDF writer, the CLI, the browser bridge and the designer. `FontBook` holds several families and falls back **per glyph** to Sarabun, so Liberation (no Thai) and Noto Thai (little Latin) both print every character. The overlay is drawn by `paintPage` after the bands, through the image path that picture elements already use.

**Tech Stack:** TypeScript, jsPDF, React (designer), Bun scripts, Node CLI (`report-render.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-02-report-designer-honest-settings-design.md` (Phase B section + rule 6)

**Branch:** `fix/report-designer-honest-settings-b`, stacked on Phase A (`fix/report-designer-honest-settings`, PR #535, not merged). Phase A changed `pdf/text.ts` and `paintPage`, both of which this phase edits, so branching from `main` would produce conflicts. Open the PR only after #535 merges, rebased onto `main`. Never delete the Phase A branch while this one targets it.

## Global Constraints

- Engine stays pure TS and DOM-free (`src/carmenReportDesigner/engine/`); micro-report runs the same code via `report-render.mjs`.
- After every engine change: `bun run check:report-engine`; goldens updated only on purpose (`--update <name>`), named in the commit.
- **No new `*.test.ts` files** (user preference). Run typecheck + lint + the existing suite + `check:report-engine`; skip any "write a failing test" step. Verification is by rendering fixtures with the CLI and inspecting the PDF.
- Fonts must be free to embed and redistribute (OFL or equivalent). Each family directory ships its licence file.
- Dropdown, in this order: Sarabun, Noto Sans Thai, Noto Serif Thai, Prompt, Kanit, IBM Plex Sans Thai, Liberation Sans, Liberation Serif, Liberation Mono.
- Legacy names (Microsoft YaHei, SimSun, SimHei, KaiTi, FangSong, Arial, Times New Roman, Courier New, Verdana, Georgia, Tahoma, Impact, and **any unknown name**) map to **Sarabun**, at render time and when a template opens in the designer. Liberation is used only when a user picks it.
- An old fonts directory without the new families degrades to Sarabun with a warning and never throws.
- The XML dialect does not change: the frozen default `font.family = "Microsoft YaHei"` stays (changing it would reparse every stored template). No new XML attributes. `OVERLAY_ATTRS` already exists.
- Overlay: drawn on every page, centred, fit `contain` inside the page margins, at `opacity`, **above** content. Canvas/preview draw it too unless `printOnly`. Remote `src` obeys the CLI's image host allow-list and byte limits.
- Text pagination does not depend on fonts (`measureTextHeight` ignores the family), so **no existing golden may change** in this phase.
- Downloading font files needs the user's explicit OK (filename, source, size) before Task 1 runs.

## Review Focus

1. **An old template set to Arial / Microsoft YaHei** must print byte-for-byte the same text layout as today (Sarabun). Task 2 Step 4 renders `fonts` with a legacy-family element and compares widths to Sarabun.
2. **Thai inside a Liberation Sans text, and Latin/digits inside a Noto Sans Thai text** must print every character (no blank or `.notdef` boxes), with Thai tone marks still stacked. Task 2 Step 4 checks this on the `fonts` fixture.
3. **micro-report's current env** (`REPORT_RENDER_FONTS=./report-render/fonts/sarabun`) must keep working and now find the sibling families. Task 3 Step 3 runs the CLI with `--fonts <root>/sarabun`.
4. **An overlay whose image cannot load** (empty `src`, host not allow-listed, over the byte limit, SVG) must print the report without the overlay and only warn. Task 5 Step 4.
5. **`opacity` missing, NaN, or outside 0..1** must clamp into 0..1, not throw or paint at full strength. Task 5 Step 3 (`overlayOpacity`).

---

### Task 1: Font catalogue, legacy mapping, font files

**Files:**
- Create: `src/carmenReportDesigner/engine/fontFamilies.ts`
- Create: `public/report-designer/fonts/<dir>/…` for the 8 new families (TTF + licence)

**Interfaces:**
- Produces (all exported from `engine/fontFamilies.ts`, DOM-free):
  - `FALLBACK_FAMILY = "Sarabun"` (move it here from `pdf/fonts.ts`; `pdf/fonts.ts` re-exports it)
  - `interface FontFamilyDef { name: string; dir: string; prefix: string; styles: Array<"regular"|"bold"|"italic"|"boldItalic">; }`
  - `FONT_FAMILIES: readonly FontFamilyDef[]` in the dropdown order above
  - `canonicalFamily(name: string | undefined): string` returns a catalogue `name`; any other input → `"Sarabun"`. Matching ignores case and surrounding spaces.
  - `fontFileName(def: FontFamilyDef, style): string` → `${prefix}-${Regular|Bold|Italic|BoldItalic}.ttf`
  - `usedFamilies(report: Report): string[]`: canonical families referenced by any `font.family` anywhere in `report.elements` (text, table cells, crosstab …) and `report.styles`. Sorted by catalogue order, always includes `"Sarabun"`.
  - `migrateFontFamilies(report: Report): Report`: returns a copy in which every `font.family` string is replaced by `canonicalFamily(...)`. A deep walk over `elements` and `styles` that rewrites any object at key `font` that has a string `family`.

Catalogue values (dir / prefix / styles):

| name | dir | prefix | styles | source |
|---|---|---|---|---|
| Sarabun | sarabun | Sarabun | all 4 | already in repo |
| Noto Sans Thai | noto-sans-thai | NotoSansThai | regular, bold | notofonts/thai release, `fonts/NotoSansThai/hinted/ttf/` |
| Noto Serif Thai | noto-serif-thai | NotoSerifThai | regular, bold | same release, `NotoSerifThai` |
| Prompt | prompt | Prompt | all 4 | google/fonts `ofl/prompt/` |
| Kanit | kanit | Kanit | all 4 | google/fonts `ofl/kanit/` |
| IBM Plex Sans Thai | ibm-plex-sans-thai | IBMPlexSansThai | regular, bold | google/fonts `ofl/ibmplexsansthai/` |
| Liberation Sans | liberation-sans | LiberationSans | all 4 | liberationfonts release `liberation-fonts-ttf-2.1.5` |
| Liberation Serif | liberation-serif | LiberationSerif | all 4 | same |
| Liberation Mono | liberation-mono | LiberationMono | all 4 | same |

Use **static** TTFs only (jsPDF cannot pick a weight out of a variable font). If a family's licence is not OFL 1.1 or its static files are not available, drop it from `FONT_FAMILIES` and ledger a ruling. That is the spec's rule for IBM Plex Sans Thai, applied to every family.

- [ ] **Step 1:** Get the user's OK for the downloads (list: files, source URLs, total size). Download each archive into its own empty scratch directory, copy only the `.ttf` files listed above plus the licence (`OFL.txt` or `LICENSE`) into `public/report-designer/fonts/<dir>/`.
- [ ] **Step 2:** Check every file is a TrueType font with a (3,1) format-4 cmap and a `glyf` table:
  Run: `for f in public/report-designer/fonts/*/*.ttf; do printf '%s ' "$f"; head -c 4 "$f" | xxd -p; done`
  Expected: every line ends `00010000` (TrueType outlines; `4f54544f` = CFF, which jsPDF cannot embed: drop that file).
- [ ] **Step 3:** Write `engine/fontFamilies.ts` with the interfaces above. Change `pdf/fonts.ts` to import `FALLBACK_FAMILY` from it.
- [ ] **Step 4:** `bun run typecheck && bun run lint && bun run check:report-engine`. Expected: green, 0 goldens changed.
- [ ] **Step 5:** Commit `feat(report-engine): font catalogue with legacy names mapped to Sarabun (B4)` with the font files.

### Task 2: PDF writer: several families, per-glyph fallback

**Files:**
- Modify: `src/carmenReportDesigner/engine/pdf/fonts.ts` (FontBook)
- Modify: `src/carmenReportDesigner/engine/pdf/text.ts` (`showText`, `drawText` measure)
- Modify: `src/carmenReportDesigner/engine/pdf/thai.ts` (add `has(cp)`)
- Modify: `src/carmenReportDesigner/engine/pdf/index.ts` (`PdfAssets.families`)
- Create: `src/carmenReportDesigner/engine/fixtures/fonts.report.json`, `fonts.data.json`, `golden/fonts.json`

**Interfaces:**
- Consumes: Task 1's `canonicalFamily`, `FALLBACK_FAMILY`.
- Produces:
  - `PdfAssets.families?: Record<string, FontSet>` keyed by canonical family name (additive; `fonts` stays the required Sarabun set).
  - `ResolvedFont { family: string; style: StyleName; bold: boolean; italic: boolean }`
  - `FontBook.resolve(family, bold, italic)`: canonicalises the name; a family absent from `families` (or with no regular bytes) resolves to Sarabun. Style chain unchanged. Registered with jsPDF under the canonical family name, so a Sarabun-only report still writes a font named `Sarabun`.
  - `FontBook.runs(font: ResolvedFont, text: string): Array<{ font: ResolvedFont; text: string }>`: splits `text` into maximal runs; a code point the resolved family has no glyph for (`GlyphBoxes.has(cp) === false`) goes to Sarabun with the same bold/italic. Whitespace and zero-width Thai marks stay with the run they follow.
  - `FontBook.width(font, text, size)` becomes run-aware (sum over `runs`); the cache key includes the family.
  - `GlyphBoxes.has(cp: number): boolean` (`glyphOf(cp) !== 0`).

- [ ] **Step 1:** Implement the FontBook changes and `GlyphBoxes.has`. `showText` in `text.ts` draws run by run: `fonts.use(run.font, size)`, Thai mark stacking with that run's `glyphBoxes`, x advanced by `fonts.width(run.font, run.text, size)`. Underline still spans the whole line width.
- [ ] **Step 2:** Add fixture `fonts`: one text element per catalogue family, each with content `"Hello 123 สวัสดี ผู้ใหญ่ ก้าว"`; one element with family `"Arial"`, one with `"Not A Font"`; one Liberation Sans element bold+italic. Write its golden: `bun run check:report-engine --update fonts`.
- [ ] **Step 3:** `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`. Expected: green; only `golden/fonts.json` is new; no other golden changed.
- [ ] **Step 4:** Manual PDF check (needs Task 3's CLI; if Task 3 is not in yet, a scratch Bun script under the scratchpad that calls `paginateReport` + `renderPdf` with `families` loaded from `public/report-designer/fonts` is fine). Render `fonts` to a PDF and:
  - `strings out.pdf | grep -o '/BaseFont /[A-Za-z+_-]*' | sort -u`: expect one entry per family drawn plus Sarabun; **no** entry named Arial or `Not A Font`.
  - `qlmanage -t -s 1600 -o <scratch> out.pdf` and look at the PNG: every line shows its Latin, digits and Thai; Thai tone marks on ผู้ใหญ่ / ก้าว sit above the vowel; the Arial and "Not A Font" lines look identical to the Sarabun line.
- [ ] **Step 5:** Commit `feat(report-engine): print the picked font family, fall back per glyph to Sarabun (B4)`.

### Task 3: Font loading: CLI, browser, report-render build

**Files:**
- Modify: `src/carmenReportDesigner/cli/report-render.ts` (`fontsDir`, `loadFonts`)
- Modify: `src/carmenReportDesigner/core/reportCore.ts` (`loadFonts`)
- Modify: `scripts/build-report-render.ts` (copy the whole `fonts/` tree)

**Interfaces:**
- Consumes: Task 1 `FONT_FAMILIES`, `fontFileName`, `usedFamilies`; Task 2 `PdfAssets.families`.
- Produces:
  - CLI `--fonts DIR`: DIR is a **fonts root** when `DIR/sarabun/Sarabun-Regular.ttf` exists. Otherwise, when `DIR/Sarabun-Regular.ttf` exists (today's layout, and micro-report's current env), Sarabun is read from DIR and the other families from `DIR/..`. Default search (no `--fonts`): `fonts/` next to the script, then `public/report-designer/fonts` under the cwd. The usage text and the "not found" error describe the new layout.
  - CLI loads only `usedFamilies(report)`. A used family whose files are missing prints `warning: font family "<name>" not found in <dir>; printing it with Sarabun` once on stderr and is left out of `families`. Missing Sarabun still fails as today.
  - Browser `loadFonts(families: string[]): Promise<{ fonts: FontSet; families: Record<string, FontSet> }>`: per-family promise cache (a failed family is retried next time and prints as Sarabun now, with a dev-only `console.error`); fetches only the styles the catalogue lists for that family.
- [ ] **Step 1:** Implement the CLI and browser changes; `build-report-render.ts` copies `public/report-designer/fonts` → `<out>/fonts` recursively.
- [ ] **Step 2:** `bun run build:report-render -- --out <scratch>/rr` and check `<scratch>/rr/fonts/` holds all 9 directories.
- [ ] **Step 3:** Run the built CLI three ways on fixture `fonts` and compare the `/BaseFont` lists from Task 2 Step 4:
  - `--fonts <scratch>/rr/fonts`: all families present.
  - `--fonts <scratch>/rr/fonts/sarabun` (micro-report's current env): same list.
  - `--fonts <dir with only sarabun/>`: exit 0, only Sarabun embedded, one warning line per missing family.
- [ ] **Step 4:** `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`. Expected: green, no golden changed.
- [ ] **Step 5:** Commit `feat(report-render): load the report's font families; old fonts dir falls back to Sarabun (B4)`.

### Task 4: Designer: font dropdown, migration, canvas fonts

**Files:**
- Modify: `lib/components/PropertyPanel/TextProperties.tsx`, `lib/components/PropertyPanel/CellProperties.tsx`, `lib/components/Ribbon/ElementOptions.tsx` (drop the local `FONT_FAMILIES` arrays)
- Modify: `store/designerState.ts` (`loadReport`, `addElement`)
- Modify: `utils/elementFactory.ts` (`fontToCSS`)
- Create: `lib/fontFaces.ts`; call it from `lib/CarmenReportDesigner.tsx` and `lib/CarmenReportViewer.tsx` next to `configureAssets`

(paths relative to `src/carmenReportDesigner/`)

**Interfaces:**
- Consumes: Task 1 `FONT_FAMILIES`, `canonicalFamily`, `migrateFontFamilies`, `fontFileName`.
- Produces:
  - All three dropdowns list `FONT_FAMILIES.map(f => f.name)`; the selected value is `canonicalFamily(font.family)`, so a legacy family shows as Sarabun.
  - `loadReport` runs `migrateFontFamilies` on the incoming report (a save after opening writes `Sarabun`). `addElement` canonicalises the new element's fonts, so new elements save as Sarabun, not the factory's `Microsoft YaHei`. The factory default and `defaults.frozen.json` stay unchanged.
  - `fontToCSS(font).fontFamily` = `"<canonical>", "Sarabun", sans-serif`, so the browser also falls back per glyph to Sarabun, as the PDF does.
  - `ensureFontFaces(assetBaseUrl: string): void`: once per page, appends one `<style data-rd-fonts>` holding an `@font-face` for every catalogue family × listed style (`font-weight: 700` for bold, `font-style: italic`), `src: url(<base>fonts/<dir>/<file>)`, `font-display: swap`. The browser downloads a face only when text uses it.
- [ ] **Step 1:** Implement the above.
- [ ] **Step 2:** `bun run typecheck && bun run lint && bun run test`. Expected: green (fix any existing test that asserted the old list, without adding new test files).
- [ ] **Step 3:** Browser check (`bun run dev:dev`, Report Template → designer): open a template whose text uses Arial. Its dropdown shows Sarabun. Pick Kanit and the canvas text changes to Kanit. Pick Liberation Sans and type Thai: the Thai shows in Sarabun. Export PDF matches the canvas. In DevTools Network, only the font files actually used are fetched.
- [ ] **Step 4:** Commit `feat(report-designer): free font list, legacy fonts open as Sarabun, canvas uses the PDF's fonts (B4)`.

### Task 5: Overlay in the PDF

**Files:**
- Modify: `src/carmenReportDesigner/engine/pdf/index.ts` (`imageSources`, `paintPage`, `renderPdf`)
- Modify: `src/carmenReportDesigner/engine/pdf/image.ts` (share the prepare/cache path)
- Create: fixture `overlay.report.json` / `overlay.data.json` / `golden/overlay.json` (a PNG data-URI overlay at opacity 0.25, 3 pages of rows)

**Interfaces:**
- Produces:
  - `overlayOpacity(o: OverlaySettings | undefined): number`: a finite number clamped to 0..1; missing or NaN → 0.3 (the designer's default).
  - `activeOverlaySrc(report: Report): string | null`: `normalizeImageSrc(overlay.src)` when `overlay?.enabled === true` and the src is a non-empty string, else null.
  - `imageSources()` puts `activeOverlaySrc(report)` **first** (it prints on every page) and still de-duplicates.
  - `drawImageSrc(p: Painter, src: string, b: BoxPx, fit: "fill" | "contain" | "cover"): void` in `image.ts`: the body of today's `drawImage` after src resolution; `drawImage` calls it.
  - `paintPage` (also for the empty-report `null` page) draws the overlay **after** all bands: box = the page's content box (paper minus margins), fit `contain`, wrapped in a fill-opacity `GState` of `overlayOpacity` (restore afterwards; reuse the graphics-state pattern in `shapes.ts withAlpha`). An image missing from `assets.images` draws nothing.
- [ ] **Step 1:** Implement. `printOnly` is ignored by the PDF (the PDF always prints the overlay).
- [ ] **Step 2:** Add the `overlay` fixture and `bun run check:report-engine --update overlay`. Expected: only `golden/overlay.json` new; `images` golden unchanged (overlay is not part of pagination).
- [ ] **Step 3:** Render `overlay` with the CLI. The thumbnail (`qlmanage`) shows the image centred inside the margins, faint, on top of the text. Pages 2–3 have it too: `strings out.pdf | grep -c '/Im'` shows one image XObject reused, and every page's content stream draws it (`grep -c ' Do'` ≥ page count). Set opacity to `"abc"` in a scratch copy: renders, opacity 0.3.
- [ ] **Step 4:** Failure inputs, each must exit 0, print the report without an overlay and at most a warning: `src: ""`; `src: "https://not-allowed.example/x.png"` without `--allow-image-host`; an SVG data URI; `enabled: false` with a valid src.
- [ ] **Step 5:** `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`. Commit `feat(report-engine): print the overlay/watermark on every page (B3)`.

### Task 6: Overlay in the designer

**Files (relative to `src/carmenReportDesigner/`):**
- Modify: `store/designerState.ts` (new action)
- Modify: `lib/components/PropertyPanel/PropertyPanel.tsx` (page view: new section after Paper Presets)
- Create: `lib/components/Canvas/OverlayImage.tsx`; render it in `Canvas.tsx` (design page) and `PreviewPage.tsx`
- Modify: `i18n/en.ts`, `i18n/th.ts`

**Interfaces:**
- Consumes: Task 5 `overlayOpacity`, `activeOverlaySrc`, `normalizeImageSrc`.
- Produces:
  - Store `updateOverlay(patch: Partial<OverlaySettings>): void`: merges into `report.overlay` (default `{ enabled: false, src: "", opacity: 0.3, printOnly: false }` when absent), pushes history like `updatePageSettings`.
  - Section "Overlay / Watermark" (th: "ลายน้ำ / ภาพซ้อน"): enable switch (`PropSwitch`), image URL text input (same input and placeholder as `ImageProperties`), opacity slider `0..1` step `0.05` showing the percent, print-only switch with the hint "Show in PDF only" / "แสดงเฉพาะใน PDF". The fields under the switch are disabled while it is off.
  - `<OverlayImage overlay pageSettings />`: absolutely positioned `<img>` over the content box, `object-fit: contain`, `opacity`, `pointer-events: none`, above bands; renders nothing when `activeOverlaySrc` is null or `printOnly` is true. The design canvas draws it on every design page; the preview on every output page.
- [ ] **Step 1:** Implement.
- [ ] **Step 2:** `bun run typecheck && bun run lint && bun run test`.
- [ ] **Step 3:** Browser check: set an overlay image URL at 30% and see it on the canvas and on every preview page. Turn on print-only and it disappears from both while Export PDF still shows it. Turn it off and it disappears everywhere. Clicks still select elements underneath. Undo reverts the overlay change. Save, reopen, and the settings survive (XML round-trip).
- [ ] **Step 4:** Commit `feat(report-designer): overlay/watermark settings with canvas and preview (B3)`.

### Task 7: Ship to micro-report

**Files (in `../micro-report`, branch `chore/report-render-honest-settings-b` cut from `chore/report-render-honest-settings-a`; name the branch explicitly to the subagent):**
- Modify: `report-render/` (rebuilt, now with `fonts/<9 families>/`), `report-render.version`, `.env.example` (comment: `REPORT_RENDER_FONTS` may now be `fonts/` or `fonts/sarabun`)

- [ ] **Step 1:** In backstage: `bun run build:report-render -- --out ../micro-report/report-render`.
- [ ] **Step 2:** Update `REPORT_RENDER_SOURCE` (backstage HEAD sha) and `REPORT_RENDER_SHA256` (from `report-render.sha256`) in `report-render.version`. Run `sh deploy/install-report-render.sh <scratch>/opt report-render` with `REPORT_RENDER_VERSION_FILE=report-render.version`. Expected: sha check passes and `<scratch>/opt/fonts/` has all 9 directories.
- [ ] **Step 3:** Commit in micro-report `chore(report-render): rebuild with font families + overlay (honest settings B)`.

## Spec coverage check

- B3 PDF on every page, contain, opacity, above content → Task 5. Canvas/preview + printOnly + UI section + same src policy → Task 6. Allow-list/byte limits → Task 5 (overlay goes through `imageSources`, so the existing CLI fetch policy applies).
- B4 dropdown list, files in `public/…/fonts/<family>/` and CLI `--fonts`, styles where available, lazy embedding → Tasks 1–3. Per-script Thai fallback for Liberation → Task 2 (generalised to per-glyph, which also covers Noto Thai's missing Latin). Legacy → Sarabun at render and at open → Tasks 1, 2, 4. Canvas `@font-face` → Task 4. Rule 6 (old dir degrades with a warning) → Task 3. micro-report image ships the same dir → Task 7 (the Dockerfile already copies `report-render/` whole).
