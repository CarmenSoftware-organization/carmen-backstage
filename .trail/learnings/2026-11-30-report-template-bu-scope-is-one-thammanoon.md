---
title: "Report template BU scope is one mode (all / only / except) plus one BU picker, not separate allow and deny lists"
author: Thammanoon
date: 2026-11-30
branch: feature/report-template-bu-scope-picker
cost: { minutes: 4, tokens: 22797 }
id: l-440b5ed1
scope: repo
status: active
src: agent
touches:
  - src/pages/ReportTemplateEdit.tsx
  - src/components/BusinessUnitMultiSelect.tsx
  - src/pages/dashboardTemplates/TemplateEditDialog.tsx
  - docs/superpowers/specs/2026-11-30-report-template-bu-scope-design.md
  - src/services/reportTemplateService.ts
  - src/constants/reportGroups.ts
---

## Decided
2026-11-30, user choice: replace the two free-text Allow/Deny chip inputs on Report Template Edit with a three-way mode (all / only selected / all except selected) and a single BU multiselect keyed by code. Reasons: users can't remember BU codes, and the old UI let the same BU sit in both lists.
Enforcement makes allow+deny together meaningless: deny always wins, and a non-empty allow already hides every BU not in it, so deny only matters for codes that also appear in allow (the contradictory case). The three modes cover every meaningful state.
Legacy records with both lists load as "only" with allow minus deny, which keeps the same effective visibility.
2026-11-30, user choice: list templates get a creatable combobox for report_group. The options come from paging the existing report-template list endpoint filtered to template_type=list, de-duplicated and counted on the client. Form templates keep the fixed group list. A case-insensitive match to an existing group offers that group instead of an "add new" row, which stops near-duplicates like Inventory/inventory.

## Tried and ruled out
- Two multiselects with cross-exclusion: smaller diff, but it keeps the confusing allow+deny combination.
- A full BU table with allow/deny per row: it loads every BU and goes against the lazy-picker direction.
- A distinct-groups backend endpoint (the same shape as the news tags one): cleaner, but it needs two backend services changed and deployed before the frontend. It stays the upgrade path if the template count grows, and the combobox would not change.
- A native datalist: no visible "add new" row and no case-insensitive de-dupe.

## Watch out
- The backend contract is unchanged: the columns stay allow_business_unit / deny_business_unit, and the frontend still sends CSV strings. Don't add a mode column.
- An empty list reads as "all BUs" to the backend, so an "only" or "except" mode with no BUs picked would silently widen access. The UI must refuse to save that state.
- Dashboard Templates uses the same allow/deny pair with two multiselects, so it can hold the same overlap.

In the code:
- micro-report/model/availability.go TemplateAvailability (deny first, then allow)
- backend-gateway src/application/dashboard-widgets/visible-to-bu.ts (same rule)
- src/pages/ReportTemplateEdit.tsx BU scope section; src/components/BusinessUnitMultiSelect.tsx keyBy="code"
- src/pages/dashboardTemplates/TemplateEditDialog.tsx
- spec: docs/superpowers/specs/2026-11-30-report-template-bu-scope-design.md
There is no backend endpoint that lists report groups. If loading the groups fails, the field must fall back to free text so the form can still be saved.

- src/pages/ReportTemplateEdit.tsx report_group field (Input for list, select over FORM_REPORT_GROUPS for form)
- src/services/reportTemplateService.ts getAll
- src/constants/reportGroups.ts
- spec: docs/superpowers/specs/2026-11-30-report-template-bu-scope-design.md (Part 2)
