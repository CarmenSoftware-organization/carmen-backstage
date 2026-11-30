# Report Designer XML storage + `template_format` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store Report Designer templates as a readable `<CarmenReport>` XML in `content`, and add `tb_report_template.template_format` (`fastreport` | `carmen_report_designer`, locked at creation) that every reader uses instead of sniffing.

**Architecture:** One DOM-free serializer/parser in backstage's report engine (`src/reportDesigner/engine/xml/`), shared by the designer UI and micro-report's bundled `report-render.mjs`. Backend adds the column, validates content against format and locks it. micro-report dispatches on the field and reads only `<DataSources>` ids/names with Go's `encoding/xml`.

**Tech Stack:** TypeScript (ES5 target, Bun), React; NestJS + Prisma + zod (backend gateway, micro-cluster); Go + gorm (micro-report).

**Spec:** `docs/superpowers/specs/2026-11-30-report-designer-xml-format-design.md`

## Global Constraints

- **No new `*.test.ts` / `*_test.go` files** (user's standing preference). Correctness is enforced by gate scripts (`check:report-engine` grows a round-trip check) plus typecheck, lint and existing suites, which must still pass. Manual curl/browser checks are listed per task.
- The engine must be DOM-free: no `DOMParser`, `XMLSerializer`, `document`, or `window` under `src/reportDesigner/engine/` or `cli/`. No new npm dependency without asking the user.
- ES5 target: no `for…of` over strings, Sets, Maps or typed arrays in engine/CLI code. Use index loops.
- Root element is exactly `<CarmenReport>`. Never `<Report>`, because `.frx` already uses it.
- `template_format` values are exactly `fastreport` | `carmen_report_designer`. The DB default is `fastreport`, the column is `VarChar(20)`.
- The format can be set on create only. An update or restore that would change it → HTTP 400.
- Branch in every repo: `feature/report-designer-xml-format`. Sibling-repo subagents must be told the branch name, and must never commit to `main`.
- Deploy/merge order: backend → micro-report → backstage. backstage and micro-report must work when the field is absent, by falling back to the sniff.
- backstage gates: `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`. Backend: run the backend-v2 audit gates and use `bunx eslint` on changed files only. Do not use `bun run lint` there, because it rewrites the whole repo.

## Review Focus

1. **Legacy JSON content keeps working everywhere.** This covers Vendor List Report v2 on DEV, which is stored as JSON. `parseReportContent` accepts it, micro-report `designerSources` reads it, and the designer opens it and saves it back as XML. Pinned in Tasks 1, 4 and 5.
2. **Text containing `& < > " '`, Thai, newlines and leading or trailing spaces** survives the round trip byte-for-byte. A text element's content is often a formula like `=If({qty} > 10, …)`. Pinned in Task 1 (fixture `xml-escaping`).
3. **Multi-page reports** (`pages[]` plus `activePageId`, where elements are shared across pages) and elements referenced by no band round-trip without loss. Pinned in Task 1 (the `design-pages` fixture plus an `<Unplaced>` case).
4. **Malformed XML typed into the Content tab** shows a line and column error on the tab. It does not crash the Edit page, does not open the designer, and does not save. micro-report fails loudly on unparseable designer content and never maps zero sources silently. Pinned in Tasks 4 and 5.
5. **A template whose field says `carmen_report_designer` but whose content is `.frx`**, or the reverse, is rejected by the backend on write. Pinned in Task 3.

---

### Task 1: XML dialect in the report engine + round-trip gate (backstage)

**Files:**
- Create: `src/reportDesigner/engine/xml/serialize.ts`, `src/reportDesigner/engine/xml/parse.ts`, `src/reportDesigner/engine/xml/defaults.ts`, `src/reportDesigner/engine/xml/index.ts`
- Create: `src/reportDesigner/engine/fixtures/xml-escaping.report.json`, `xml-escaping.data.json`, plus its golden in `fixtures/golden/xml-escaping.json` (frozen from the current engine with the existing freeze procedure)
- Modify: `scripts/check-report-engine.ts`
- Modify: `src/reportDesigner/index.ts` (re-export)

**Interfaces:**
- Produces:
  - `serializeReportXml(report: Report): string`
  - `parseReportXml(xml: string): Report`, which throws `ReportXmlError`
  - `class ReportXmlError extends Error { line: number; column: number }`
  - `parseReportContent(content: string): Report`. Strips the BOM. Content that starts with `{` goes to `JSON.parse` and must have an array `bands`. Otherwise it goes to `parseReportXml`. Anything else throws `ReportXmlError`.
  - `isCarmenReportXml(content: string): boolean`. True when the first element after the optional `<?xml …?>` declaration and comments is `CarmenReport`.
  - `normalizeReport(report: Report): Report`. Fills every default from `defaults.ts`. This is the comparison form for the round trip.

Dialect rules. Element and attribute names are the implementer's choice beyond these:
- `<CarmenReport>` attributes: `id`, `name`, `version`, `activePageId?`. Children in this order: `<Page>` (pageSettings as attributes), `<DataSources>`, `<Parameters>`, `<Styles>`, `<Variables>`, `<Overlay>`, the bands, `<Pages>`, `<Unplaced>`.
- Each band is a `<Band type=… …>` with its elements nested in `elements` order. An element appears in full at the first band that lists it, scanning the live bands first and then `pages[].bands`. Every later reference becomes `<Ref id="…"/>`. Elements that no band lists go under `<Unplaced>`.
- Element tag = `type` in PascalCase (`Text`, `Rectangle`, `Line`, `Image`, `Barcode`, `QRCode`, `Chart`, `Table`, `Subreport`, `CrossTab`). Scalars become attributes. `TextElement.content` becomes the element text. `font` becomes nested attributes or a compact `font="family size [bold] [italic] [underline]"` plus `color` (implementer's choice, but it must round-trip).
- Values typed `any` or `Record<string, …>` that are not modeled (`DataSource.data`, `headers`, `Report.variables`, `Parameter.defaultValue/options`, `expressions`, chart data, table cells, crosstab config, conditional formats) become a child element whose text is the JSON of the value. This is the safe lossless fallback. Readable attributes for table/chart are optional polish, not required.
- Omit an attribute when its value equals the `defaults.ts` default. `defaults.ts` takes its values from `utils/elementFactory.ts` (import them, do not copy).
- Text and attribute values escape `& < > " '`. Text content is written verbatim, apart from escaping. The parser does not trim text, and the serializer does not indent inside text-bearing elements.

- [ ] **Step 1: Add the fixture `xml-escaping.report.json`.** One data band whose text elements' `content` is, in order:
  - `A & B < C > D "q" 'a'`
  - `=If({qty} > 10, '#c00', '#000')`
  - `  leading and trailing  `
  - `บรรทัดหนึ่ง\nบรรทัดสอง`
  - one element no band references (exercises `<Unplaced>`)

  Freeze its golden.

- [ ] **Step 2: Extend `scripts/check-report-engine.ts`.** For every fixture, also check:
  - `firstDiff(normalizeReport(report), normalizeReport(parseReportXml(serializeReportXml(report))), "$")` is `null`, else print `FAIL <name> (xml round-trip): …`
  - paginating `parseReportXml(serializeReportXml(report))` matches the golden, else print `FAIL <name> (xml golden): …`
  - `parseReportContent(JSON.stringify(report))` deep-equals `normalizeReport(report)`, which covers legacy JSON
  - two negative checks, each of which must throw `ReportXmlError` with `line`/`column` > 0: `parseReportXml('<CarmenReport><Band></CarmenReport>')` and `parseReportContent('<Report ScriptLanguage="CSharp"/>')`

- [ ] **Step 3: Run `bun run check:report-engine`.** Expected: FAIL (module missing).

- [ ] **Step 4: Implement `engine/xml/*`.** Write a hand-rolled tokenizer that handles elements, attributes, text, the five entities plus `&#…;`, the `<?xml?>` declaration and comments. CDATA is not required. Keep a line/column counter for errors. Use index loops only.

- [ ] **Step 5: Run the gate.** Run `bun run check:report-engine`. Expected: every fixture shows `PASS` for golden, xml round-trip and xml golden, the negative checks pass, and the last line ends `0 failed`.

- [ ] **Step 6: Run `bun run typecheck && bun run lint`.** Expected: clean. Then `grep -rn "DOMParser\|XMLSerializer\|document\.\|window\." src/reportDesigner/engine/xml` must return nothing.

- [ ] **Step 7: Commit:** `feat(report-engine): CarmenReport XML serializer/parser with round-trip gate`

### Task 2: `report-render` CLI reads XML or JSON (backstage)

**Files:**
- Modify: `src/reportDesigner/cli/report-render.ts` (`readJson` for the report argument at lines ~117-129)
- Modify: `scripts/render-report-fixtures.ts` if it reads `.report.json` with `JSON.parse`

**Interfaces:**
- Consumes: `parseReportContent` from Task 1.
- Produces: the CLI accepts `<report-file>` holding either `<CarmenReport>` XML or legacy designer JSON. There is no new flag. The data file stays JSON. The usage text says `<report.xml|report.json>`.

- [ ] **Step 1:** Read the report file as text and pass it to `parseReportContent`. A `ReportXmlError` becomes the CLI error `report file <path> is not a valid designer report: <message> (line L, column C)` with the existing non-zero exit. The data file keeps `readJson`.

- [ ] **Step 2: Build and check the CLI by hand.**
  - Run `bun run build:report-render -- --out /private/tmp/rr` (any scratch dir).
  - Write the XML for `basic` with a one-liner: `bun -e` importing `serializeReportXml` on `fixtures/basic.report.json` → `basic.xml`.
  - Run `node /private/tmp/rr/report-render.mjs basic.xml fixtures/basic.data.json -o out.pdf`. Expected: exit 0 and a non-empty PDF.
  - Run the same command with `basic.report.json`. Expected: exit 0.
  - Run it with a file containing `<CarmenReport>`. Expected: non-zero exit and the message above.

- [ ] **Step 3: Run `bun run check:report-engine && bun run typecheck && bun run lint`.** Expected: clean.

- [ ] **Step 4: Commit:** `feat(report-render): accept CarmenReport XML as well as legacy JSON`

### Task 3: Backend column, validation, lock and snapshot (carmen-turborepo-backend)

Repo `../carmen-turborepo-backend`, branch `feature/report-designer-xml-format` cut from `main`.

**Files:**
- Modify: `packages/prisma-shared-schema-backstage/prisma/schema.prisma` (`tb_report_template`, after `template_type`)
- Create: `packages/prisma-shared-schema-backstage/prisma/migrations/20261130100000_report_template_format/migration.sql`
- Modify: `apps/backend-gateway/src/common/dto/report-template/report-template.dto.ts` (create schema near line 134, update schema near line 297)
- Modify: `apps/backend-gateway/src/backstage/backstage_report-templates/swagger/response.ts` and the controller where `template_type` is listed
- Modify: `apps/micro-cluster/src/cluster/report-template/interface/report-template.interface.ts`, `report-template.service.ts` (selects at ~80/176, create ~271, update ~359, restore ~572), `report-template-version.ts` (`SNAPSHOT_FIELDS`)
- Create: `apps/micro-cluster/src/cluster/report-template/report-template-format.ts`

**Interfaces:**
- Produces, on the wire: `template_format: 'fastreport' | 'carmen_report_designer'` on every report-template read. Create accepts it, optional, default `fastreport`. Update accepts it only when it equals the stored value.
- Produces: `contentMatchesFormat(content: string, format: 'fastreport' | 'carmen_report_designer'): boolean` in `report-template-format.ts`. Empty or whitespace content always matches. `carmen_report_designer` matches when the first element (after the optional `<?xml?>`, BOM and comments) is `CarmenReport`, or when the content is JSON with an array `bands`. `fastreport` matches anything that is not designer by that rule.

- [ ] **Step 1: Schema.** Add `template_format String @default("fastreport") @db.VarChar(20)` with a comment in the style of the neighbours.

- [ ] **Step 2: Migration SQL.**
  - Add `ALTER TABLE … ADD COLUMN template_format VARCHAR(20) NOT NULL DEFAULT 'fastreport'`.
  - In a `DO $$ … $$` block, loop over every row (soft-deleted included) where `left(btrim(content),1)='{'`. For each, cast `content::jsonb` inside `BEGIN … EXCEPTION WHEN others THEN …` so a malformed row stays `fastreport` and is counted, not fatal. Set `carmen_report_designer` when `jsonb_typeof(c->'bands')='array'`.
  - End with `RAISE NOTICE` counts per value.
  - Do **not** let `migrate diff` drop `idx_report_template_default_per_group`.
  - Remember that pushing the branch applies migrations on DEV within about 2 minutes. Push only when the migration is final.

- [ ] **Step 3: DTOs.** Add `template_format: z.enum(['fastreport','carmen_report_designer']).default('fastreport').optional()` on create and `.optional()` on update, with `.meta` examples. Update swagger to match.

- [ ] **Step 4: Service.**
  - Create: persist the field, and return 400 `content does not match template_format` when `!contentMatchesFormat`.
  - Update: return 400 `template_format cannot be changed` when the incoming value differs from the stored one. Validate the effective content (incoming, else stored) against the stored format.
  - Restore: when `snap.template_format` is present and differs from `current.template_format` → 400. Never write `template_format` from the snapshot. Validate the snapshot content against the current format and return 400 on a mismatch.
  - Add the field to the selects and to `SNAPSHOT_FIELDS`.

- [ ] **Step 5: Gates.** Run `bunx eslint` on the changed files, `bun run check-types` in the gateway and micro-cluster, the existing jest suites for report-template (`--runInBand --forceExit`), and the backend-v2 audit gates (app-api-catalog included). Expected: all green.

- [ ] **Step 6: Commit:** `feat(report-template): template_format column, content/format validation, lock on update and restore`

- [ ] **Step 7: Manual verification after push (DEV).** Use curl through `/api-system`:
  - The list shows `template_format`.
  - The Vendor List Report v2 row reads `carmen_report_designer`.
  - A PATCH changing the format → 400.
  - A create with `carmen_report_designer` plus `.frx` content → 400.

### Task 4: micro-report dispatch on the field + XML `<DataSources>` (micro-report)

Repo `../micro-report`, branch `feature/report-designer-xml-format` cut from `main`.

**Files:**
- Modify: `model/template.go` (field after `TemplateType`, line ~14)
- Modify: `service/designer_template.go`
- Modify: `service/report_service.go` (three `isDesignerTemplate(tmpl.Content)` calls at ~194, ~440, ~515)
- Modify: `service/designer_render.go` (`designerListData` ~161, `designerDocumentData` ~185, the BOM/strict-JSON comment ~93)
- Modify: `db/seed/loader.go`, `db/seed/export.go` (struct and the raw SELECT ~72), `db/seed/writer.go`
- Modify: `report-render/` (rebuilt bundle) and `report-render.version`

**Interfaces:**
- Consumes: `report-render.mjs` built from backstage Task 2.
- Produces:
  - `TemplateFormat string gorm:"column:template_format" json:"template_format"` on `model.ReportTemplate`
  - `func (t *ReportTemplate) IsDesigner() bool` returns `TemplateFormat == "carmen_report_designer"` when the field is non-empty. Otherwise it falls back to `isDesignerContent(t.Content)`.
  - `isDesignerContent(content string) bool` replaces `isDesignerTemplate`. It is true for the legacy JSON rule or a `<CarmenReport` root, using `encoding/xml`'s first `StartElement`.
  - `designerSources(content string) ([]designerSource, error)`. XML content decodes with `encoding/xml` into `struct{ Sources []designerSource \`xml:"DataSources>DataSource"\` }`, where `designerSource` gains `xml:"id,attr"` / `xml:"name,attr"` tags (match the element name Task 1 chose). JSON content uses the current unmarshal. Unparseable content returns an error.
  - `designerDocumentData` and `designerListData` return `error` as well. Callers return it, so a broken template is a render error and not an empty report.

- [ ] **Step 1:** Implement the above and replace the three call sites with `tmpl.IsDesigner()`.

- [ ] **Step 2:** Add `template_format` to the seed loader/export/writer. When it is missing in seed JSON, write nothing so the DB default applies.

- [ ] **Step 3: Rebuild the CLI.** From backstage, run `bun run build:report-render -- --out ../micro-report/report-render`, then bump `report-render.version` to the new backstage commit.

- [ ] **Step 4: Gates.** Run `go build ./... && go vet ./... && go test ./...`. Expected: all pass. The existing tests are unchanged, and no new test files are added.

- [ ] **Step 5: Manual check by temporary harness** (scratch `main` outside the repo, or `go run` against the package, deleted afterwards): `designerSources` on the XML from Task 2 Step 2 returns the fixture's sources, on its JSON form it returns the same list, and on `<CarmenReport><DataSources>` it returns a non-nil error.

- [ ] **Step 6: Commit:** `feat(designer): dispatch on template_format, read CarmenReport XML data sources, report-render vX`

### Task 5: backstage UI: format field, XML content, designer round trip

**Files:**
- Modify: `src/types/index.ts` (report template type: `template_format?: 'fastreport' | 'carmen_report_designer'`)
- Modify: `src/services/reportTemplateService.ts` (send `template_format` on create only, never on update)
- Modify: `src/utils/designerReport.ts`
- Modify: `src/pages/ReportTemplateEdit.tsx` (form state ~97/121/302, `kind` ~557, tabs ~561-565, Content tab ~1389-1397, the designer open handler ~380-402, the General section near the `template_type` select ~713-745)
- Modify: `src/pages/reportTemplates/ReportDesignerOverlay.tsx`
- Modify: `src/utils/reportTemplateBackup.ts` (field list ~15, validation ~135), `src/pages/reportTemplates/ReportTemplateImportDialog.tsx` (~272), `src/pages/reportTemplates/ReportTemplateVersionsSheet.tsx`
- Modify: i18n catalogs `en` + `th` under `pages.reportTemplates.*`

**Interfaces:**
- Consumes: `serializeReportXml`, `parseReportContent`, `ReportXmlError`, `isCarmenReportXml` (Task 1) via `src/reportDesigner`, imported lazily or as a light module so the Edit page bundle does not pull in the designer UI. The XML module must not import designer UI code.
- Produces: `templateFormat(t: { template_format?: string; content: string }): 'fastreport' | 'carmen_report_designer'`. It returns the field when it is one of the two values. Otherwise it sniffs: legacy designer JSON or `isCarmenReportXml` → `carmen_report_designer`, else `fastreport`. `contentKind` is removed and its callers use `templateFormat`. For the empty-content state, check `content.trim() === ''` at the call site.

- [ ] **Step 1: General section.**
  - New template: a required select "Template format" with the options FastReport / Carmen Report Designer. It is validated like `template_type` (`common.validation.selectRequired`) and has no default selection.
  - Existing template: the format shows as read-only text with the hint "Set when the template was created".
  - Use the i18n keys `pages.reportTemplates.templateFormatLabel`, `.templateFormatFastreport`, `.templateFormatDesigner` and `.templateFormatLockedHint` in en and th.
  - Keep `template_format` in its own field of `formData`. It is not part of `hasChanges` for existing templates.

- [ ] **Step 2: Tabs.**
  - The Designer tab is visible only when the format is `carmen_report_designer`.
  - The Content tab always uses `XmlEditor` in xml mode. Drop the `format="json"` usage and the `designer.contentIsJson` notice.
  - For `carmen_report_designer`, validate with `parseReportContent`. On a `ReportXmlError`, set the tab's `hasError` and show `Line L, column C: message` under the editor.
  - For `fastreport`, keep the existing validation.

- [ ] **Step 3: Overlay.**
  - `initialContent` is parsed with `parseReportContent`.
  - If parsing throws, the Edit page does not open the overlay. It shows `toast.error` with the line/column message and switches to the Content tab.
  - `toJson` becomes `serializeReportXml`, and the prop docs say XML.
  - If no other caller uses `XmlEditor`'s `format="json"` prop, remove it along with `validateJson`/`formatJson` and `@codemirror/lang-json` (ask before removing the dependency). Otherwise leave it.

- [ ] **Step 4: Backup, import and versions.**
  - Add `template_format` to the backup field list. Validation accepts the two values or absent.
  - The import dialog shows the format column using `templateFormat(r.template)`.
  - The versions sheet's diff includes `template_format`.

- [ ] **Step 5: Gates.** Run `bun run typecheck && bun run lint && bun run test && bun run check:report-engine && bun run build`. Expected: all green, and existing tests updated where they asserted `contentKind` or JSON content.

- [ ] **Step 6: Browser verification on `:3304` against a backend that has Task 3** (DEV after deploy, or localhost):
  - (a) Open Vendor List Report v2, which is still JSON. The Designer opens, and Save & close turns `content` into `<CarmenReport>` XML.
  - (b) Edit that XML by hand: change a text, save the page, reopen the Designer, and confirm the change shows.
  - (c) Type broken XML. The tab shows a line and column error, and opening the Designer gives a toast instead of a crash.
  - (d) New template: the format is required. Afterwards it is read-only.
  - (e) A FastReport template shows no Designer tab.
  - (f) Check th and en, and check at 390px.

- [ ] **Step 7: Commit:** `feat(report-templates): template_format field, CarmenReport XML content`

### Task 7: Rename "Report Designer" → "Carmen Report Designer" (backstage + micro-report)

User decision 2026-11-30: the product is called **Carmen Report Designer** in UI text, the stored format value (`carmen_report_designer`), the XML root (`<CarmenReport>`), and code/folder names. The first three were already folded into Tasks 1–5. This task renames code and folders. **Run it after Task 5 and before Task 6**, so that Tasks 2–5 keep using the paths named in their briefs.

**Files:**
- `git mv src/reportDesigner src/carmenReportDesigner`, then update every import (`grep -rln "reportDesigner" src scripts`)
- `eslint.config.mjs` (the `files:` globs at ~48 and ~61), `scripts/*.ts`, `package.json` scripts if they name the path, `tsconfig*`/`vite.config.mts` if they name it
- Exports: `ReportDesigner` → `CarmenReportDesigner`, `ReportViewer` → `CarmenReportViewer`, `ReportDesignerProps` → `CarmenReportDesignerProps`; page component `ReportDesignerOverlay` → `CarmenReportDesignerOverlay` (file renamed to match)
- `CLAUDE.md` and `AGENTS.md`: the Reusable Components row (line ~104) with the new names and path
- i18n en/th: every user-visible "Report Designer" / "Designer" label for this feature reads "Carmen Report Designer". Keys stay the same, only values change.
- micro-report: comments and log text that say "report designer" → "Carmen Report Designer" where they refer to the product. Go identifiers (`isDesignerContent`, `IsDesigner`) stay as they are.

**Not renamed** (ruling: deploy risk with no reader benefit): the `report-render` CLI and binary name, `report-render.version`, the `/report-designer/` public asset path (Sarabun fonts), the `.rd-root` CSS scope, the npm script names `check:report-engine` / `build:report-render`, and past docs and learnings.

- [ ] **Step 1:** Do the move and the renames.
- [ ] **Step 2: Gates.** Run `bun run typecheck && bun run lint && bun run test && bun run check:report-engine && bun run build`. All green. `grep -rn "src/reportDesigner\|ReportDesignerOverlay" src scripts eslint.config.mjs CLAUDE.md AGENTS.md` returns nothing.
- [ ] **Step 3:** Rebuild `report-render` into micro-report (`bun run build:report-render -- --out ../micro-report/report-render`). Confirm the bundle is unchanged in behaviour by re-running the Task 2 Step 2 CLI check, and bump `report-render.version` if the bytes changed.
- [ ] **Step 4: Commit:** `refactor: rename Report Designer to Carmen Report Designer` (one commit per repo).

### Task 6: Ship in order

- [ ] **Step 1:** Open the backend PR, merge it with a merge commit, and confirm the DEV migration ran (the RAISE NOTICE counts, and the Vendor List row reads `carmen_report_designer`). Backend deploy may be blocked by Actions billing. If so, say so and stop here for DEV.
- [ ] **Step 2:** Open the micro-report PR, merge it, and run `deploy-dev.yml`. If DEV still lacks Node ≥18, designer printing returns 503. Report it as blocked, not done.
- [ ] **Step 3:** Open the backstage PR. Run `gh workflow run verify.yml --ref feature/report-designer-xml-format` and watch it to green, then merge and `gh workflow run deploy-dev.yml --ref main`. Push to `vercel` only when the user asks.
- [ ] **Step 4:** Add a trail learning for any trap found during the build.
