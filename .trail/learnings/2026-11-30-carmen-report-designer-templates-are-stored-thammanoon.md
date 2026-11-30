---
title: "Carmen Report Designer templates are stored as readable CarmenReport XML, with a template_format field locked at creation"
author: Thammanoon
date: 2026-11-30
branch: feature/report-designer-xml-format
cost: { minutes: 43, tokens: 169275 }
id: l-cb28bacc
scope: repo
status: active
replaces: l-3b492b27
src: agent
touches:
  - scripts/check-report-engine.ts
  - src/carmenReportDesigner/engine/xml/defaults.frozen.json
  - src/carmenReportDesigner/engine/xml/defaults.ts
  - src/carmenReportDesigner/engine/xml/parse.ts
  - src/carmenReportDesigner/engine/xml/serialize.ts
  - src/i18n/en.ts
  - src/i18n/th.ts
  - src/pages/ReportTemplateEdit.tsx
  - src/pages/reportTemplates/ReportTemplateImportDialog.tsx
  - src/pages/reportTemplates/ReportTemplateVersionsSheet.tsx
---

## Decided
2026-11-30, user decisions:
- Carmen Report Designer templates are stored in `content` as a readable XML dialect, not raw JSON. Elements nest inside their band and defaults are left out. The reason is that people edit templates by hand.
- The new column `template_format` takes `fastreport` | `carmen_report_designer`. It is set on create and locked after that: an update or a restore that would change it returns 400 (code 8050005). Content that does not match the format returns 400 (code 8050006).
- The product, the code folder (src/carmenReportDesigner), the format value and the XML root (`<CarmenReport>`) all carry the "Carmen Report Designer" name.

## Tried and ruled out
- Showing XML in the Content tab while still storing JSON. The database, backups and versions would still hold JSON.
- Converting to FastReport .frx. That loses chart, crosstab and formula data, and readability was the only goal.
- Making the format changeable on an existing template. The user chose to lock it at creation.

## Watch out
- Every reader falls back to sniffing the content when `template_format` is missing: legacy JSON with a `bands` array, or a `<CarmenReport>` root, means the designer format. The sniffers live in four places, and they must agree.
- Element defaults are omitted from the stored XML. Changing a default in elementFactory would silently restyle every saved template, so check:report-engine fails against defaults.frozen.json. Regenerate it with `--update-defaults` only on purpose.
- micro-report's report-render.version pins the backstage commit it was built from. Merge the backstage PR with a merge commit, or re-pin after merging.

In the code: src/carmenReportDesigner/engine/xml/ (serialize, parse, defaults), src/utils/designerReport.ts templateFormat; backend micro-cluster report-template-format.ts + migration 20261130100000_report_template_format; micro-report model.IsDesignerContent / ReportTemplate.IsDesigner.
