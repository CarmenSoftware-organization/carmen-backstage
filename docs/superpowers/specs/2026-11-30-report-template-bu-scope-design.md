# Report Template Edit — BU Scope picker + Report Group picker (short design)

Date: 2026-11-30 · Size: small change · Frontend only (`src/pages/ReportTemplateEdit.tsx`)

## Part 1 — Business Unit Scope

### Why

On Report Template Edit, the "Business Unit Scope" section has two free-text `ChipInput`s
(Allow / Deny) that take BU **codes**. Users:

1. can't remember BU codes — they want to pick from a list;
2. can put the same BU in both Allow and Deny, a contradictory state the UI allows.

## How the scope is enforced today (unchanged)

`micro-report/model/availability.go` `TemplateAvailability` and
`backend-gateway/.../dashboard-widgets/visible-to-bu.ts`: BU in deny → hidden (deny wins);
allow non-empty and BU not in it → hidden; otherwise visible. Form templates ignore both.
So allow + deny together never expresses anything beyond the three modes below.

## Approaches

- **A. Mode radio + one multiselect** — *picked by the user.* Three modes cover every
  meaningful case and make the overlap impossible by construction; reuses the existing
  `BusinessUnitMultiSelect`; no backend change.
- B. Two multiselects with cross-exclusion + overlap error — smaller diff, but keeps the
  confusing allow+deny combination.
- C. Full BU table with per-row allow/deny — loads every BU, doesn't scale, against the
  lazy-picker direction.

## Design (A)

```
Business Unit Scope
( ) All business units   (•) Only selected   ( ) All except selected
[ HQ · Head Office ✕ ] [ BKK01 · Bangkok ✕ ]  🔍 Search BU…
```

- **State:** replace `allow_business_unit` / `deny_business_unit` strings in `formData` with
  `bu_scope_mode: 'all' | 'only' | 'except'` and `bu_scope_codes: string[]`.
- **Picker:** `<BusinessUnitMultiSelect keyBy="code">` — search by name or code, chips show
  name-first (per the name-first identity rule). Shown only when mode ≠ `all`.
- **Load (derive mode):**
  - allow non-empty → `only`, codes = allow − deny (same effective result as today);
  - else deny non-empty → `except`, codes = deny;
  - else → `all`.
  - If the record had both lists, show an inline note that the scope was simplified and will
    be stored in the new shape on save (effective visibility unchanged).
- **Save (payload shape unchanged — CSV strings as today):**
  `only` → allow = codes, deny = `''`; `except` → allow = `''`, deny = codes; `all` → both `''`.
  Form templates keep sending `''` for both.
- **Empty selection:** mode `only`/`except` with zero codes is blocked on save with a field
  error ("select at least one BU"), since it would silently mean "all".
- **Read mode:** mode as text (e.g. "Only selected") + chips via the same component `disabled`;
  `all` keeps the single "All business units" line. Form templates keep the locked
  "All business units (form template)" line.
- **hasChanges:** compare mode + sorted codes, so a legacy both-lists record does not show
  as dirty just from loading.
- **i18n:** new keys for the three mode labels, the legacy-simplified note and the
  empty-selection error (EN + TH); drop the now-unused `allowPlaceholder` / `denyPlaceholder`.

## Part 2 — Report Group picker (list templates only)

### Why

List templates take `report_group` as free text (`Input`, ~L960), so near-duplicates appear
(`Inventory` vs `inventory`) and users can't see what groups exist. They want to **pick an
existing group or add a new one**. Form templates already pick from the fixed
`FORM_REPORT_GROUPS` — **unchanged**.

### Approaches

- **1. Frontend-derived list + creatable combobox** — *picked by the user.* No backend change.
- 2. New backend `GET /api-system/report-templates/groups` (like `/api/news/tags`) — one
  request and DB-side counts, but two repos (gateway + micro-cluster), BE-before-FE deploy
  order, and Actions is blocked by billing. A later upgrade path: the combobox UI doesn't change.
- 3. Native `<datalist>` (as News tags do) — fastest, but browser-styled, no visible
  "add new" row, and no case-insensitive de-dupe.

### Design

```
Report Group *
[ inven▌                    ▾ ]
  Inventory            12 templates
  Inventory Valuation   3 templates
  ─────────────
  + Add new group "inven"
```

- **Source:** page through `reportTemplateService.getAll` with
  `advance` `where.template_type = 'list'` (the same filter the Management page builds),
  collect `report_group`, de-dupe, count per group, sort by name. Fetched once when the
  Edit page is in edit mode for a list template; not refetched while typing (bounded set,
  filtered in memory, so no debounce).
- **Combobox:** filters the loaded groups case-insensitively by substring. When the typed
  text (trimmed) matches no group exactly, the last row is "+ Add new group "<text>"".
  If it equals an existing group **ignoring case**, there is no add row — the existing group
  is offered instead, so `inventory` can't be created next to `Inventory`.
- **Value:** still a plain string in `formData.report_group`; payload and validation
  (required) unchanged. The typed text **is** the value (never discarded on blur); on blur or
  pick, a case-insensitive match to an existing group snaps to that group's spelling.
  *(Revised during planning from "revert on blur": typed text should never vanish, and the
  load-failure path then needs no separate fallback.)*
- **Load failure:** the field keeps working as free text with a muted
  "couldn't load groups" line and retry — the form must stay savable.
- **Keyboard / Escape:** follows the typeahead pickers' rules — report open state from the
  real dropdown (`onOpenChange`) so Escape closes the dropdown, not the page's cancel shortcut.
- **i18n:** keys for "Add new group", the template-count suffix, the load-failure line (EN + TH).

## Non-goals

- No backend / schema / API contract change; columns stay `allow_business_unit` /
  `deny_business_unit`.
- Not changing Dashboard Templates (`dashboardTemplates/TemplateEditDialog.tsx`), which already
  uses two `BusinessUnitMultiSelect`s for allow/deny (approach B) and has the same overlap
  problem — could adopt this pattern later.

## Left to the builder

- Exact radio primitive (match what other Edit pages use for small mode choices).
- Whether a BU code that no longer exists shows as the muted chip `BusinessUnitMultiSelect`
  already renders — expected yes, nothing extra needed.
- Code case: micro-report upper-cases the BU code before comparing, and picked codes come
  from the BU record, so no normalisation is needed.
