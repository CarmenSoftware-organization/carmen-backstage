---
title: "Duplicating a report template creates an Inactive, non-default copy under a new name, built from the full fetched template"
author: Thammanoon
date: 2026-11-30
branch: feature/report-template-duplicate
cost: { minutes: 3, tokens: 30881 }
id: l-a970f287
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/plans/2026-11-30-report-template-duplicate.md
  - docs/superpowers/specs/2026-11-30-report-template-duplicate-design.md
  - src/pages/reportTemplates/DuplicateTemplateDialog.tsx
  - docs/superpowers/specs/2026-11-30-fastreport-to-designer-conversion-design.md
---

## Decided
2026-11-30, user approved: a Duplicate action (list row menu + Edit page, view mode only) opens a dialog with Name (EN) prefilled "<name> (Copy)", then creates a full copy (dialog, content incl. page header, export XML, data source, BU scope, calculation methods, signatures) and opens its Edit page.
- The copy is created with is_active=false (an active copy would appear in inventory's report menu right away) and is_default=false (one default form per report group, enforced by a partial unique index).
- No change_type is sent, so the copy's first version reads "create", not "import"; revision restarts at 1.0.
- template_format is derived from the content, not copied: stored values can be wrong (Vendor List Report v2 is stored as fastreport but holds designer XML).
2026-11-30, user decisions:
- Migrate every FastReport template, one at a time: Duplicate a FastReport template with "Convert to Carmen Report Designer" (on by default) → an Inactive designer copy; a person finishes it in the designer. No bulk CLI (it would leave 42 half-finished templates at once, and Import overwrites on same name).
- The print header micro-report injects into FastReport prints at print time (hotel/company/branch block top-left, Dialog filter block top-right, Calculation Method) is baked into the converted copy as normal elements bound to [BU.*] / [Param.*] — visible and editable in the designer. Rejected: having micro-report inject a header into designer prints too (invisible in the designer, needs a micro-report deploy, double header on existing designer templates).
- Header/footer bands can read one-row sources: the engine exposes every non-main, non-dataset source's first row as RenderContext.sources, so {DocHeader.DocNo} and DocHeader.Sig1Image work in page header/footer. Chosen over flagging all DocHeader refs (24 of 42 copies would stay incomplete) and over moving them into the data band (changes every layout).
- Anything the converter can't translate (C# ternaries, [p_FDate]-style FRX params, DataBand Filter, StartNewPage) stays visible in red and is listed in the dialog — never dropped silently.

## Tried and ruled out
- Backup download + Import: Import matches by name, so a same-name entry becomes an overwrite of the original instead of a new template.
- A backend clone endpoint: unnecessary, the existing create endpoint is enough.
- Sum({Field}) and '' string escapes in converted formulas: the formula engine needs Sum('Field','scope') and backslash escapes; the other forms evaluate to 0 / fail.
- Sizing the BU block before deciding which header content moves: content that then moved narrowed the block to 120px and names clipped.

## Watch out
- Template names are unique (name + deleted_at). A same-name create fails with REPORT_TEMPLATE_NAME_ALREADY_EXISTS, which the dialog shows under the name field.
- The list endpoint does not return content, so the dialog must fetch the template with getById before building the payload.
- On the Edit page, copy the saved record, never the in-progress form data.

In the code: spec docs/superpowers/specs/2026-11-30-report-template-duplicate-design.md, plan docs/superpowers/plans/2026-11-30-report-template-duplicate.md; payload whitelist shared with the Import dialog's payloadOf; permission report_template.create.
- The engine change ships to micro-report only via a re-vendored report-render build (bun run build:report-render + REPORT_RENDER_SHA256). Until micro-report deploys, preview shows DocHeader fields but micro-report prints show them as literals.
- 2026-11-30 the local backend stored template_format=fastreport on create although the frontend sent carmen_report_designer (verified by capturing the POST). A converted copy then opens without the designer tab — check the backend create path before trusting a converted copy.
- The FRX corpus used for checks is ../reports-backup/report-templates/dev/*.content.xml (42 files; Vendor List Report is not in it).

In the code: src/carmenReportDesigner/convert/frx/ (xmlReader, text, bands, elements, printHeader, convertFrx); engine/reportRenderer.ts oneRowSources/withSources; utils/formulaEngine.ts Field case; src/pages/reportTemplates/DuplicateTemplateDialog.tsx; spec docs/superpowers/specs/2026-11-30-fastreport-to-designer-conversion-design.md; micro-report branch feature/report-render-one-row-sources.
