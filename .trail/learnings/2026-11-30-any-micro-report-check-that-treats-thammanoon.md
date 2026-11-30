---
title: "Any micro-report check that treats content starting with '<' as FastReport breaks once designer templates are XML"
author: Thammanoon
date: 2026-11-30
branch: feature/report-designer-xml-format
cost: { minutes: 43, tokens: 169275 }
id: l-b1765a5a
scope: repo
status: active
replaces: l-e0374449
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
micro-report decides FastReport versus Carmen Report Designer with `tmpl.IsDesigner()` (the template_format field, with a content sniff as fallback). It never uses "content starts with <". The XML root is `<CarmenReport>`, not `<Report>`, because .frx files use `<Report>`. Go reads only the `<DataSources>/<DataSource id name>` attributes, with encoding/xml. Unparseable designer content returns 422 REPORT_TEMPLATE_INVALID.

## Tried and ruled out
Moving the dataset-to-source mapping into the report-render CLI so that Go never reads the template. That would have changed the CLI contract for a two-attribute read.

## Watch out
- When designer content was JSON, it started with `{`, so every `fileContent[0] == '<'` branch skipped it without anyone noticing.
- With XML, two such branches broke silently. The FastReport rewrite stripped the signer images (Sig<N>Image) out of the print data. The group's .frx picker could select a designer template.
- Data-source reading that falls back to an empty list makes reports print with no rows and no error. It must fail loudly.
- The whole-branch review found the signature bug. The per-task reviews missed it.

In the code: micro-report service/report_service.go prepareExternalDataTemplate, service/designer_sources.go pickFrxTemplate, service/designer_template.go designerSources, controller/availability.go writeDesignerError.
