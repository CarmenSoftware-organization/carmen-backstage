---
title: "Changing how designer templates are stored silently breaks micro-report's data mapping, and the XML root must not be named Report"
author: Thammanoon
date: 2026-11-30
branch: feature/report-designer-xml-format
cost: { minutes: 4, tokens: 53446 }
id: l-e0374449
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/plans/2026-11-30-report-designer-xml-format.md
  - docs/superpowers/specs/2026-11-30-report-designer-xml-format-design.md
---

## Decided
The root element of a designer template's XML is `<DesignerReport>`. FastReport .frx files already use `<Report>` as their root, and the content sniff (used when template_format is missing) has to be able to tell the two apart.
micro-report reads only `<DataSources>` id/name, using Go's encoding/xml. It does not do a full parse. Any template it cannot parse is an error.

## Tried and ruled out
Moving the dataset-to-source mapping into the report-render CLI so Go never reads the template: this would have changed the CLI contract for a two-attribute read.

## Watch out
micro-report maps request datasets to the template's data sources by reading `content` itself. If the content format changes and that reader is not updated, it gets zero sources and no error, and every report prints with no rows. The design review found this. It was not in the first draft of the design.

In the code: micro-report service/designer_template.go designerSources / designerDocumentData / designerListData; plan docs/superpowers/plans/2026-11-30-report-designer-xml-format.md Task 4.
