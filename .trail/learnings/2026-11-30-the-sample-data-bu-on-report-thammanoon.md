---
title: "The sample-data BU on Report Template Edit is picked from the BU list and loads on pick; it is a viewing choice, not part of the template"
author: Thammanoon
date: 2026-11-30
branch: fix/report-template-sample-data-bu-picker
cost: { minutes: 10, tokens: 259876 }
id: l-04beaba5
scope: repo
status: active
src: agent
touches:
  - src/pages/ReportTemplateEdit.test.tsx
  - src/i18n/en.ts
  - src/i18n/th.ts
  - src/pages/ReportTemplateEdit.tsx
---

## Decided
2026-11-30, user request: the Data Source probe field ("Browse in BU:", a free-text BU code) became "Sample data from:" with the shared BU-by-code picker. Picking a BU loads that BU's views/functions/procedures right away, so the Load button was removed. A typo in a free-text code only showed up as "couldn't load", with nothing saying the code was wrong.

The chosen BU is not saved with the template. It lives in its own state plus localStorage, so changing it never marks the form as changed. The same code also feeds the designer's sample data.

## Watch out
The picker reports onChange a second time with the same code once it has loaded the BU's name. Without a "same code → do nothing" guard, every page load fetches the DB objects twice.

In the code: src/pages/ReportTemplateEdit.tsx (probeBuCode, localStorage key report_template_probe_bu, BusinessUnitCodePicker, handlePickerOpenChange for the Escape guard); the test stubs BusinessUnitCodePicker in ReportTemplateEdit.test.tsx.
