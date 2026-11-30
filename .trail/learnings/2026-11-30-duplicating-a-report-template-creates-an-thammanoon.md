---
title: "Duplicating a report template creates an Inactive, non-default copy under a new name, built from the full fetched template"
author: Thammanoon
date: 2026-11-30
branch: feature/report-template-duplicate
cost: { minutes: 2, tokens: 27786 }
id: l-a970f287
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/plans/2026-11-30-report-template-duplicate.md
  - docs/superpowers/specs/2026-11-30-report-template-duplicate-design.md
---

## Decided
2026-11-30, user approved: a Duplicate action (list row menu + Edit page, view mode only) opens a dialog with Name (EN) prefilled "<name> (Copy)", then creates a full copy (dialog, content incl. page header, export XML, data source, BU scope, calculation methods, signatures) and opens its Edit page.
- The copy is created with is_active=false (an active copy would appear in inventory's report menu right away) and is_default=false (one default form per report group, enforced by a partial unique index).
- No change_type is sent, so the copy's first version reads "create", not "import"; revision restarts at 1.0.
- template_format is derived from the content, not copied: stored values can be wrong (Vendor List Report v2 is stored as fastreport but holds designer XML).

## Tried and ruled out
- Backup download + Import: Import matches by name, so a same-name entry becomes an overwrite of the original instead of a new template.
- A backend clone endpoint: unnecessary, the existing create endpoint is enough.

## Watch out
- Template names are unique (name + deleted_at). A same-name create fails with REPORT_TEMPLATE_NAME_ALREADY_EXISTS, which the dialog shows under the name field.
- The list endpoint does not return content, so the dialog must fetch the template with getById before building the payload.
- On the Edit page, copy the saved record, never the in-progress form data.

In the code: spec docs/superpowers/specs/2026-11-30-report-template-duplicate-design.md, plan docs/superpowers/plans/2026-11-30-report-template-duplicate.md; payload whitelist shared with the Import dialog's payloadOf; permission report_template.create.
