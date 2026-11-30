---
title: "FastReport is being retired: one button makes an Inactive '<name> v2' designer copy of every FastReport template, and switch-over stays manual per template"
author: Thammanoon
date: 2026-11-30
branch: feature/fastreport-bulk-convert-v2
cost: { minutes: 5, tokens: 110234 }
id: l-10e8bbb2
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-11-30-fastreport-bulk-convert-v2-design.md
  - src/utils/reportTemplatePayload.ts
  - src/utils/reportTemplateBackup.ts
---

## Decided
2026-11-30, user decisions:
- FastReport is being retired. Every template moves to Carmen Report Designer. This overrides the earlier "migrate one at a time, no bulk" line in the Duplicate learning: a bulk run is wanted now.
- Copies are named `<name> v2` (stored EN name), created Inactive. The originals stay active and are not touched (option A). Switching over (activate v2, deactivate original) is manual, per template, after a person fixes the red parts. It is not part of the bulk run.
- The run lives in the browser as a button on the Report Templates list, using the user's session. It reuses the Duplicate conversion path.
- Name-collision (REPORT_TEMPLATE_NAME_ALREADY_EXISTS) counts as "skipped", so a re-run is idempotent.

## Tried and ruled out
- A Node script: it needs a backend token and is developer-only.
- A backend endpoint: the converter is TS in this repo, so it would take 3 repos and a deploy for the same result.
- Auto-activating clean (no-warning) copies: "no warning" does not mean the print looks the same, and DEV micro-report still prints DocHeader as literals until report-render is re-vendored.

## Watch out
- Collect ids by paging getAll with where.template_format='fastreport'. Never use the list page's current page or filters. The list sends no content, so each template must be fetched with getById.

In the code: spec docs/superpowers/specs/2026-11-30-fastreport-bulk-convert-v2-design.md; reuse convertFrxToXml (src/carmenReportDesigner/convert/frx), convertedDuplicatePayload (src/utils/reportTemplatePayload.ts), mapWithConcurrency pattern from fetchFullTemplates (src/utils/reportTemplateBackup.ts).
