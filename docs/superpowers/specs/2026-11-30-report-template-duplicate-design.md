# Report Template Duplicate — design (small change)

## Intent
Users want to start a new report template from an existing one with everything carried over
(dialog, content — including the full page header — export XML, data source, BU scope,
calculation methods, signatures) instead of hand-copying XML or round-tripping a backup.

## Goals / non-goals
- Goal: one action, from the list row menu and from the Edit page, that creates a full copy.
- Non-goal: copying version history, revision number, or audit fields.
- Non-goal: any backend change — the existing `POST /api-system/report-templates` is enough.
- Anti-goal: the copy silently appearing in inventory's report menu, or stealing a form group's default.

## Approaches
- **Create from the fetched template (picked).** `getById` → build a create payload → `create`.
  No backend change; reuses the Import dialog's field whitelist.
- Backup + Import round-trip: rejected — import matches by name, so a same-name copy becomes an
  overwrite of the original instead of a new template.

## Design
- Entry points: a `Duplicate` item in the row Actions menu on `ReportTemplateManagement`, and a
  `Duplicate` button beside `Download backup` on `ReportTemplateEdit` (view mode).
- Dialog: one field, Name (EN), prefilled `"<name> (Copy)"`, a note that the copy is created
  Inactive, Cancel / Duplicate (loading button).
- On confirm: fetch the full template with `getById` (the list endpoint omits `content`), build the
  payload with the same whitelist the Import dialog uses (`payloadOf` extracted to a shared util),
  then override: `name` (+ `name_i18n.en`) = typed name, `is_active=false`, `is_default=false`,
  no `change_type` (so the first version reads "create", not "import").
- `template_format`: derived with `templateFormat()` from the content, not copied blindly — stored
  values can be wrong (Vendor List Report v2 is stored `fastreport` with designer content).
- Success: toast + navigate to `/report-templates/<newId>/edit`.
- Name conflict (unique `name, deleted_at`): show the error under the Name field, keep the dialog open.
  Other errors: `toast.error` via the existing report-template error helper.
- i18n: EN + TH keys for the menu item, button, dialog title/label/note, toasts.

## Calls made by the builder (user may override)
- Copy starts Inactive and non-default; revision restarts at 1.0 (server default).
- Permission gating follows the existing create permission used by "Add Template".
