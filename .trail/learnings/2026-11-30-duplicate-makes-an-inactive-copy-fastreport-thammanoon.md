---
title: Duplicate makes an Inactive copy; FastReport sources can be converted to Carmen Report Designer with the print header baked in
author: Thammanoon
date: 2026-11-30
branch: feature/report-template-duplicate
cost: { minutes: 1, tokens: 1540 }
id: l-b7646123
scope: repo
status: active
replaces: l-a970f287
src: agent
touches:
  - src/utils/reportTemplatePayload.ts
  - src/pages/reportTemplates/DuplicateTemplateDialog.tsx
  - docs/superpowers/specs/2026-11-30-report-template-duplicate-design.md
---

## Decided
2026-11-30, user decisions:
- Duplicate (list row menu + Edit page, view mode) builds a full copy from the fetched template (the list endpoint sends no content): is_active=false, is_default=false, is_standard = form→true / list→false, no change_type (first version reads "create"). Template names are unique (name+deleted_at) → REPORT_TEMPLATE_NAME_ALREADY_EXISTS shown under the name field. Seed the dialog with the EN name, never the localized one.
- FastReport templates migrate one at a time: Duplicate with "Convert to Carmen Report Designer" (on by default) → an Inactive designer copy a person finishes in the designer. No bulk CLI.
- The header micro-report injects into FastReport prints (hotel/company/branch block, Dialog filter block, Calculation Method) is baked into the copy as [BU.*] / [Param.*] elements, so the designer shows what prints.
- Header/footer bands read the first row of any non-main source (RenderContext.sources), so {DocHeader.X} prints there.
- What can't be converted (C# expressions, [p_*] params, DataBand Filter, StartNewPage) stays red and is listed — never dropped silently.

## Tried and ruled out
- Backup + Import to copy: Import matches by name and would overwrite the original.
- Having micro-report inject a header into designer prints: invisible in the designer, needs a deploy, doubles the header on existing designer templates.
- Sum({Field}) and '' escapes in formulas: the engine needs Sum('Field','scope') and backslash escapes.

## Watch out
- The engine change reaches micro-report only through a re-vendored report-render build (REPORT_RENDER_SHA256); until it deploys, prints show DocHeader fields as literals while preview is right.
- A copy saved as fastreport with <CarmenReport> content means the backend isn't running current code (current micro-cluster either stores the sent format or rejects the mismatch). On 2026-11-30 the local micro-cluster had started mid-checkout on pre-template_format code; a restart fixed it.

In the code: src/utils/reportTemplatePayload.ts, src/pages/reportTemplates/DuplicateTemplateDialog.tsx, src/carmenReportDesigner/convert/frx/, engine/reportRenderer.ts oneRowSources, utils/formulaEngine.ts Field; specs docs/superpowers/specs/2026-11-30-report-template-duplicate-design.md and …-fastreport-to-designer-conversion-design.md.
