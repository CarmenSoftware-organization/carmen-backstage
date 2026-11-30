---
title: "Report Designer templates will be stored as readable XML, with a template format field locked at creation"
author: Thammanoon
date: 2026-11-30
branch: main
cost: { minutes: 9, tokens: 118116 }
id: l-3b492b27
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-11-30-report-designer-xml-format-design.md
  - src/utils/designerReport.ts
---

## Decided
2026-11-30, user decision: Report Designer templates are stored in `content` as a readable XML dialect (elements nested in their band, defaults omitted), not as the designer's raw JSON. The reason is that people edit templates by hand and the JSON is hard to read. A new column `template_format` takes `fastreport` | `report_designer`. The format is chosen when a template is created and is locked after that.

## Tried and ruled out
- Showing XML in the Content tab while still storing JSON: backstage-only, but the database, backups and versions would still hold JSON, which the user did not want.
- Keeping JSON but making it compact: still JSON.
- Converting to FastReport .frx: not the goal (readability only), lossy for charts, crosstabs and formulas, and a huge job.
- Allowing the format to change on an existing template (blocked while content exists, or confirm and clear): the user chose to lock it at creation instead.

## Watch out
- Until the field ships everywhere, readers fall back to sniffing the content (JSON with a `bands` array means designer). Templates already saved as JSON (e.g. Vendor List Report v2 on DEV) must still parse.
- There must be one XML parser, in the DOM-free TS engine, shared through report-render.mjs. Do not write a second one in Go.

In the code: spec docs/superpowers/specs/2026-11-30-report-designer-xml-format-design.md; sniffers src/utils/designerReport.ts (contentKind) and micro-report service/designer_template.go (isDesignerTemplate); column on tb_report_template in packages/prisma-shared-schema-backstage.
