---
title: "The report template list cannot guess a template's format from its content, because the list endpoint does not send content"
author: Thammanoon
date: 2026-11-30
branch: feature/report-template-format-column
cost: { minutes: 1, tokens: 2232 }
id: l-e94d6fe5
scope: repo
status: active
src: agent
touches:
  - src/pages/ReportTemplateManagement.tsx
---

## Decided
The Report Templates list shows and filters `template_format` straight from the field the backend sends.
- The filter runs on the server, through `advance.where.template_format`.
- It does not filter on the client, because the list is paginated on the server.

## Watch out
- The list endpoint's Prisma `select` has no `content`. Only the Edit page (findOne) gets `content`.
- So on the list, the `templateFormat()` fallback that guesses from content always gets '' and returns 'fastreport'.
- If a backend ever omits `template_format`, every designer template shows as FastReport on the list with no warning. The Edit page stays right, because findOne returns content.
- Never rely on that fallback on the list. If you need it, add `content` to the list select (heavy: whole XML per row) or a derived flag.

In the code:
- src/pages/ReportTemplateManagement.tsx `formatKeyOf`
- micro-cluster report-template.service.ts findAll `select`
