# Report Designer — QR link and revision stamp on Carmen-format prints

> 2026-12-03 · converter note "Revision, QR and file name are not printed by Carmen Report Designer" (56/56 FRX on DEV)
> Paths are relative to `src/carmenReportDesigner/` unless they start with `src/`, `docs/` or `micro-report/`.

## Intent
When a FastReport template prints, micro-report adds two things at print time that are not in the template:

- **QR link** (`micro-report/service/template_qr_link.go` `injectQrLink`): on single-document prints (PR, PO,
  GRN, recipe card…) a ~12 mm QR in free space at the top right of the first header band. It holds
  `<FRONTEND_BASE_URL>/qr/<type>/<id>?bu=<bu_code>` (`qrLinkURL`); scanning it opens the record. **People use it
  on real paper** (user, 2026-12-03).
- **Revision stamp** (`template_report_revision.go` `injectReportRevision`): every `Print On [Date]` footer text
  gets `   Rev. 1.2 (23/11/2026)` in gray, so a print can be traced to the template revision that made it.

The Carmen-format path (`micro-report/service/designer_render.go`, `report-render` CLI) does neither. Once a
template is converted to v2, its prints lose the QR and the revision. Goal: converted templates keep both.

File name is **not** a gap: v2 uploads the PDF as `tmpl.Name + ".pdf"` (`designer_render.go:114`).

## Goals
1. **Two render-time parameters**, supplied by the host like `Param.*` / `BU.*` (`engine/params.ts`):
   - `Report.QrLink` — the record link, or empty.
   - `Report.Revision` — the stamp text `Rev. 1.2 (23/11/2026)`, or empty. micro-report builds the string
     (same rules as `injectReportRevision`: `tmpl.Revision()`, `UpdatedAt` in ICT as `02/01/2006`; no date
     part when `UpdatedAt` is empty).
   Text expressions read them as `[Report.QrLink]` / `[Report.Revision]` like other params.
2. **QR element that prints nothing when its value is empty.** Today `qrcode` falls back to
   `https://example.com` (`engine/pdf/index.ts:193-196`); a QR bound to an empty `[Report.QrLink]` must draw
   nothing in the PDF and in preview (designer edit view still shows the placeholder so it can be placed).
3. **Converter bakes both into the converted report** as ordinary editable elements (same approach as the
   BU/filter header in `convert/frx/printHeader.ts`):
   - **QR:** a `qrcode` element named `QrLink`, ~44 report units (FastReport 1/96 in) → convert to px the way
     the rest of the converter does, value `[Report.QrLink]`, error level `L`, placed in free space at the
     top right of the band page one prints first (report title, else page header), searching from the top-right corner down. Port the geometry of
     `injectQrLink`/`freeQrSpot`/`bandInk` but at convert time: there are no print values, so a data-field
     text counts as filling its whole box (Go's rule for a field with no value). If the FRX already has a
     `BarcodeObject Name="QrLink"`, convert that object into the QR element instead of adding one. No free
     spot → no QR element and an `info` issue saying so.
   - **Revision:** every converted text whose source was exactly `Print On [Date]` gets
     `   [Report.Revision]` appended. It cannot be gray inside one text element (no rich text), so the
     converter adds it as a **separate gray text element** right after the date text, same band, same
     top/height/font size, color `revisionColor` from Go. Builder's call how to size it; it must not
     overlap other ink in the footer; **(my call)** no free room right of the date → skip it with an `info` issue rather than move it elsewhere.
   - Drop the "Revision, QR and file name are not printed" info note; replace it with the QR-placement
     note only when no QR was placed.
4. **micro-report passes the values** to `report-render` through the existing `Params` map
   (`service/render/designer_renderer.go`):
   - both list prints (`viewDesignerList`, link from `filters.RecordLink()`) and document prints
     (`viewDesignerDocument` / `designerDocumentPDF`). The document path currently drops the caller's
     `link` (`report_service.go:442`, `:517`): thread it through.
   - `Report.QrLink` = `s.qrLink(buCode, link)` (empty when no link / no frontend origin / bad id — same
     guard as FRX).
   - Then vendor a rebuilt `report-render` (`bun run build:report-render -- --out ../micro-report/report-render`
     + bump `report-render.version`).
5. **Designer:** `Report.QrLink` and `Report.Revision` appear in the expression tree / insert list next to
   BU params, with TH/EN help, and the preview panel can supply sample values (a sample link and
   `Rev. 1.0 (dd/MM/yyyy)` of today) so a designer sees where they land. `formulaCatalog`/validate must
   not flag them as unknown params.

## Non-goals
- Data-dependent QR placement (Go measures a data field by the printed value). Convert-time placement is
  conservative by design.
- Gray text inside a mixed-color line (rich text) — the separate element covers it.
- Changing FRX printing. FRX templates keep their Go injection.
- Re-converting templates on DEV/prod automatically. Already-converted v2 templates get QR/revision only
  after re-conversion or hand-placing the elements; list them in the PR.

## Anti-goals
- A QR that prints `https://example.com` or any non-record link on real paper.
- A QR or stamp that overlaps existing header/footer ink in a converted template.
- A print that fails because a param is missing: an absent `Report.*` param reads as empty.

## Constraints
- Engine stays DOM-free and ES5-safe (micro-report runs it via `report-render`). Run
  `bun run check:report-engine` after engine changes.
- Deploy order: micro-report first (new `report-render`), then backstage (converter). The old engine prints the literal `[Report.QrLink]` / `[Report.Revision]` when a param is absent, so a template converted before micro-report ships would put those literals on paper; the new engine reads absent params as "", so micro-report first is harmless to existing templates. Until micro-report is live, nobody converts or re-converts FRX templates.
- `BU_PARAM_KEYS` is mirrored in `micro-report/service/designer_params.go` — if `Report.*` keys get a similar
  list, keep both in sync.

## Approaches
- **A. Converter bakes elements, micro-report supplies values (chosen, user 2026-12-03).** Visible and
  movable in the designer, hand-made templates can add them, matches the baked BU/filter header. Cost:
  placement is convert-time and conservative; existing v2 copies need re-conversion.
- **B. Engine injects at print time like Go.** Automatic for every template, but duplicates ~380 lines of
  free-space logic in TS, invisible in the designer, and preview ≠ print.
- **C. Only expose the params, designers place elements by hand.** Least code, but 56 templates lose the QR
  until someone edits each one — fails the goal.

## Left to the builder
- Exact px conversion and gap (`qrLinkGap` 3 units) for the QR; how the gray revision element is sized.
- Whether the empty-QR rule is a general "qrcode with empty evaluated value draws nothing" or specific to
  `Report.QrLink` (prefer general; check goldens for a qrcode with an empty value first).
- Sample values in preview: where the host passes them (`previewParameters`) vs. the designer filling defaults.
