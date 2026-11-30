# Designer Preview Sample Rows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Carmen Report Designer's Preview shows the BU sample rows for a template source that
has no embedded rows, without writing those rows into the template.

**Architecture:** At preview time, a `json` source with no rows asks the host for rows by its own id.
Each host source can say which template source it supplies (`previewFor`). The page fills
`previewFor` with micro-report's `designerListData` rule.

**Tech Stack:** React 19 + TypeScript, in-tree `src/carmenReportDesigner`.

**Spec:** `docs/superpowers/specs/2026-11-30-designer-preview-sample-data-design.md`

## Global Constraints

- Never write sample rows into the template: a json source's `data` must not change in the store.
- Do not change `src/carmenReportDesigner/engine/**` or `cli/report-render.ts`.
- Do not change a source's `type` or any `dataSourceId` binding.
- Tests are skipped (the user's standing preference). Run `bun run typecheck` and `bun run lint` instead.

## Review Focus

- A template source that **does** embed rows (`<Data>`) must keep showing its own rows, never the BU's.
- A form template (`.frx` sources, several keys) has no first-source fallback: only name/id matches bind.
- Unparseable content: the helper returns the sources unchanged and does not throw. `openDesigner` already blocks bad XML.
- No BU picked, or `designer-sources` fails: `dataSources` is `undefined`. Preview behaves as it does today.
- Two host sources must not both claim one template source. The first match wins, and later ones keep `previewFor` unset.

---

### Task 1: Designer: preview fallback + `previewFor`

**Files:**
- Modify: `src/carmenReportDesigner/core/reportCore.ts:84-95` (`loadRows`)
- Modify: `src/carmenReportDesigner/lib/host.tsx:4-9` (`HostDataSource`)
- Modify: `src/carmenReportDesigner/lib/CarmenReportDesigner.tsx:62-65` (`resolveHostData`)

**Interfaces:**
- Produces: `HostDataSource.previewFor?: string`, the id of the template source this host source
  supplies preview rows for.

- [ ] **Step 1: `loadRows`.** For `ds.type === "json"`: when `ds.data` has rows, use them. Otherwise, if
  `opts.hostData` exists, use `(await opts.hostData(ds.id)) ?? []`. Otherwise use `[]`. Update the JSDoc
  on `RenderOpts.hostData` to say it also feeds row-less json sources.
- [ ] **Step 2: `HostDataSource`.** Add `previewFor?: string` with a one-line doc comment.
- [ ] **Step 3: `resolveHostData(key)`.** Find `d.key === key`, else `d.previewFor === key`.
- [ ] **Step 4: Verify.** Run `bun run typecheck && bun run lint && bun run check:report-engine`.
  All three should pass. `check:report-engine` must stay unchanged vs the goldens.
- [ ] **Step 5: Commit** `feat(report-designer): preview row-less json sources from host rows`

### Task 2: Page: bind BU sources to template sources

**Files:**
- Modify: `src/utils/designerReport.ts` (new export)
- Modify: `src/pages/ReportTemplateEdit.tsx:1588` (the `dataSources=` prop)

**Interfaces:**
- Consumes: `HostDataSource.previewFor` (Task 1); `parseReportContent(content: string): Report` from
  `src/carmenReportDesigner/engine/xml`; `DesignerSource` from `src/services/reportTemplateService.ts`.
- Produces: `bindPreviewSources<T extends { key: string; name: string }>(content: string, sources: T[], templateType: string): (T & { previewFor?: string })[]`

- [ ] **Step 1: Implement `bindPreviewSources` in `src/utils/designerReport.ts`.**
  - Parse `content`. On empty content or a throw, return `sources` unchanged.
  - For each host source, in order:
    1. Find the first unclaimed template source whose `name` equals the host `key`, ignoring case.
    2. Else find one whose `id` matches.
    3. If `templateType` is `list` and no source has been claimed yet, use the first template source.
  - Set `previewFor` to the matched template source's `id`.
  - Mark that template source as claimed. If nothing matches, leave `previewFor` unset.
  - micro-report's list source key equals the resolved `source_name`, so matching on `key` is
    exactly `designerListData`.
- [ ] **Step 2: Wire it.** Wrap the existing prop in `useMemo` over `formData.content` (as it was when
  the designer opened, `designerSnapshotRef.current`), `designerSources` and `formData.template_type`:
  `dataSources={designerSources?.sources.length ? bindPreviewSources(designerSnapshotRef.current, designerSources.sources, formData.template_type) : undefined}`.
- [ ] **Step 3: Verify.** `bun run typecheck && bun run lint` should pass.
- [ ] **Step 4: Browser check** (localhost:3304, template `0ee32b54-f632-4910-8d1a-4dfae2679e11`, BU T02):
  1. Edit → Carmen Report Designer → Open → Preview: vendor rows appear (e.g. `A001`).
  2. Cancel the designer, then Cancel the page.
  3. Confirm the Content XML has no `<Data>`.
  4. Do not save to the DEV DB.
- [ ] **Step 5: Commit** `feat(report-templates): feed BU sample rows to the designer preview`
