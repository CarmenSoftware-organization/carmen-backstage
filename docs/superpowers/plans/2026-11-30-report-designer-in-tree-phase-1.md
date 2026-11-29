# Report Designer in-tree — Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the `@carmen/report-designer` source into `src/reportDesigner/` and drop the vendored tarball, while the engine stays on the prebuilt WASM so nothing renders differently.

**Architecture:** Copy the designer source from `carmen-report-designer@12814ad` into `src/reportDesigner/`. Keep its internal relative layout so imports do not change. Commit the wasm-bindgen JS glue next to it, and serve the `.wasm` from `public/report-designer/` as today. `ReportDesignerOverlay.tsx` imports the in-tree entry instead of the package. Phase 2 (pure-TS engine) and phase 3 (Node CLI + micro-report) get their own plans.

**Tech Stack:** React 19, TypeScript, Vite, Bun, zustand, exceljs, html2canvas, jsbarcode, qrcode

**Spec:** `docs/superpowers/specs/2026-11-30-report-designer-in-tree-design.md` (sections 5.2, 5.5 phase 1, 5.5.1 last bullet)

## Global Constraints

- Source of truth to copy from: `../carmen-report-designer` at commit `12814ad`. Copy from that commit with `git -C ../carmen-report-designer archive 12814ad` or `git show`, not from a working tree that may have drifted.
- No Rust, wasm-pack or `.wasm` rebuild anywhere. The glue comes from `crates/report-wasm/pkg/` at `12814ad`. Its `report_wasm_bg.wasm` sha256 starts `a9b8a927bbe5f621` and is identical to `public/report-designer/report_wasm_bg.wasm`, which stays.
- Dependencies to **add**: `zustand`, `html2canvas`, `jsbarcode`, `qrcode`, plus dev `@types/qrcode`. Do **not** add `xlsx` or `uuid`: use `exceljs` (already a dependency) and `crypto.randomUUID()`.
- Dependencies to **remove**: `@carmen/report-designer`, and the files `vendor/carmen-report-designer-0.1.0.tgz` and `vendor/README.md` (the whole `vendor/` dir if it is then empty).
- After every dependency change, run `npm install --package-lock-only` so `package-lock.json` matches `bun.lock`. The `verify-npm` job uses `npm ci`.
- Backstage rules apply to the copied code: no `alert()`, `window.alert()` or `window.confirm()` (use `toast` from `sonner`); debug-only code goes behind `process.env.NODE_ENV === 'development'`. Do not touch `src/components/ui/`.
- The designer keeps its own i18n (`src/reportDesigner/i18n/`) and CSS (`.rd-root`). Do not merge them into `src/i18n/*` or Tailwind.
- No `*.test.ts(x)` files (user preference). Gates: `bun run typecheck`, `bun run lint`, `bun run test` (the existing suite must stay green), and `bun run build`.

## Review Focus

1. **Designer CSS leaking out, or backstage CSS leaking in.** Any selector in the copied `*.css` not scoped under `.rd-root` restyles backstage pages. Tailwind preflight can also restyle the designer's buttons and inputs. Expect the Report Template list and Edit pages to look unchanged, and the designer to look like it does in v0.1.0. Task 4 checks this.
2. **Templates saved with v0.1.0 must open the same way.** Existing `content` JSON loads, renders in preview and saves back without a diff when nothing changed. Task 4 checks this.
3. **The designer must not land in the main bundle.** `ReportTemplateEdit` lazy-loads the overlay. The copied code (zustand, html2canvas, exceljs, glue) must stay in that lazy chunk. Task 4 checks the build output.
4. **Excel export with Thai text or no rows.** It used `xlsx` and now uses `exceljs`. It must still download a `.xlsx` that opens, with Thai headers intact, and must not throw when a source has zero rows. Task 1 Step 4 and Task 4 cover this.
5. **The WASM URL.** The overlay still passes `assetBaseUrl="/report-designer/"`. The new glue must resolve the `.wasm` from that base, not from `import.meta.url`, or preview breaks only in the production build. Task 4 checks this on `bun run preview` (or `serve:*`), not only the dev server.

---

### Task 1: Copy the designer source in-tree and make it compile

**Files:**
- Create: `src/reportDesigner/` containing, from `12814ad`, these directories and files with their relative layout unchanged: `src/core/`, `src/i18n/`, `src/lib/`, `src/services/`, `src/store/`, `src/types/`, `src/utils/` and `src/index.css`. Map `src/X` → `src/reportDesigner/X`. Do not copy `src/playground/`, `src/index.ts` (package declaration entry) or `src/env.d.ts`, because backstage already references `vite/client`; confirm that with `grep -rn "vite/client" src`.
- Create: `src/reportDesigner/wasm/report_wasm.js`, `report_wasm.d.ts`, `report_wasm_bg.wasm.d.ts` (from `crates/report-wasm/pkg/` at `12814ad`; **not** the `.wasm` itself)
- Create: `src/reportDesigner/index.ts`, re-exporting `src/reportDesigner/lib/index.ts`: `ReportDesigner`, `ReportDesignerProps`, `ReportViewer`, `ReportViewerProps`, `HostDataSource`, `Report`, `DataField`, `Locale`
- Modify: `src/reportDesigner/core/reportCore.ts:13` and `:37`, where `../../crates/report-wasm/pkg/report_wasm` becomes `../wasm/report_wasm`
- Modify (uuid → `crypto.randomUUID()`): `src/reportDesigner/utils/elementFactory.ts`, `lib/components/PropertyPanel/ElementProperties.tsx`, `lib/components/TableEditor/TableEditor.tsx`, `store/designerState.ts`
- Modify (xlsx → exceljs): `src/reportDesigner/lib/components/Ribbon/useFileActions.ts` (`handleExportExcel`, ~line 148–195)
- Modify: `package.json`, `bun.lock`, `package-lock.json`

**Interfaces:**
- Produces: `import { ReportDesigner, ReportViewer, type HostDataSource, type Report } from '@/reportDesigner'`, with props identical to the v0.1.0 package (`ReportDesignerProps` takes `assetBaseUrl: string`). Task 2 relies on this.

- [ ] **Step 1: Copy the files.** Use `git -C ../carmen-report-designer archive 12814ad src crates/report-wasm/pkg | tar -x -C <scratch>`, then move the directories listed above into place. Leave the code untouched apart from the edits in the steps below.
- [ ] **Step 2: Add dependencies.** Run `bun add zustand html2canvas jsbarcode qrcode && bun add -d @types/qrcode`. Use the major versions the designer's `package.json` lists (`zustand@^5`, `html2canvas@^1.4`, `jsbarcode@^3.12`, `qrcode@^1.5`). Then run `npm install --package-lock-only`.
- [ ] **Step 3: Replace `uuid`.** In the 4 files, drop the `import { v4 as uuidv4 } from "uuid"` line and replace every `uuidv4()` with `crypto.randomUUID()`. Running `grep -rn "uuid" src/reportDesigner` afterwards should list no import.
- [ ] **Step 4: Port `handleExportExcel` to exceljs.** Lazy-load with `const ExcelJS = (await import('exceljs')).default`. Keep the sheet names, header row, row values and file name (`${fileBase(report.name)}.xlsx`) exactly as the `xlsx` version produced them. Write the file with `workbook.xlsx.writeBuffer()` → `Blob` (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) → the file's existing `download` helper. When a source has no rows, write a sheet with only the header row instead of throwing.
- [ ] **Step 5: Make it type-check.** Run `bun run typecheck`. Expected: 0 errors. Backstage's tsconfig differs from the designer's (`target: es5`, `moduleResolution: node`, `noImplicitAny: true`). The designer already passes with `--noImplicitAny`, so expect errors to come only from target/iteration or the import style. Fix them in the copied files with the smallest edit. Do not edit `tsconfig.json` (CLAUDE.md Rule 18).
- [ ] **Step 6: Make it lint.** Run `bun run lint`. Expected: 0 errors. Fix the errors. Warnings (`exhaustive-deps`, unused vars) may stay but must not grow past what `CI=true bun run lint` tolerates. If `CI=true` fails only on copied-code warnings, fix them.
- [ ] **Step 7: Commit.**

```bash
git add src/reportDesigner package.json bun.lock package-lock.json
git commit -m "feat(report-designer): bring the designer source in-tree"
```

### Task 2: Switch the overlay to the in-tree designer and drop the package

**Files:**
- Modify: `src/pages/reportTemplates/ReportDesignerOverlay.tsx:3-4`, where `'@carmen/report-designer'` → `'@/reportDesigner'` (or the relative path, whichever the file's other imports use; it currently uses relative `../../`), and `'@carmen/report-designer/style.css'` is removed. The in-tree `lib/ReportDesigner.tsx` already imports its CSS (`../index.css` and component CSS); confirm the overlay still shows styled chrome.
- Modify: comment at `ReportDesignerOverlay.tsx:9-11` (no longer "package", no `vendor/README.md` reference)
- Modify: `src/utils/designerReport.ts:2` comment (`@carmen/report-designer` → `src/reportDesigner`)
- Modify: `src/services/reportTemplateService.ts`, only if it imports types from the package (`grep -rn "@carmen/report-designer" src` must return nothing at the end)
- Delete: `vendor/carmen-report-designer-0.1.0.tgz`, `vendor/README.md`
- Modify: `package.json` (remove `@carmen/report-designer`), `bun.lock`, `package-lock.json`

**Interfaces:**
- Consumes: Task 1's `@/reportDesigner` exports.

- [ ] **Step 1:** Change the imports and comments listed above.
- [ ] **Step 2:** Run `bun remove @carmen/report-designer && npm install --package-lock-only`, then delete the `vendor/` files. Expected: `grep -rn "report-designer-0.1.0\|@carmen/report-designer" package.json bun.lock package-lock.json src` prints nothing.
- [ ] **Step 3:** Run `rm -rf node_modules/@carmen && bun run typecheck && bun run lint`. Expected: 0 errors. This proves nothing still resolves through the old package.
- [ ] **Step 4: Commit.**

```bash
git add -A src/pages/reportTemplates src/utils/designerReport.ts src/services package.json bun.lock package-lock.json vendor
git commit -m "refactor(report-templates): use the in-tree report designer, drop the vendored package"
```

### Task 3: Bring the copied code in line with backstage rules

**Files:**
- Modify: `src/reportDesigner/lib/components/Ribbon/useFileActions.ts` (the `alert(t.menu.imageFailed)` and every other `alert`/`confirm` in it)
- Modify: every other file `grep -rn "alert(\|confirm(" src/reportDesigner` lists
- Modify: `src/reportDesigner/core/reportCore.ts:119-132` (the `localStorage.reportCoreNow` / `reportCoreTz` debug override)
- Modify: files with `console.*` from `grep -rn "console\." src/reportDesigner` (20 hits at copy time)

- [ ] **Step 1:** Replace every `alert(msg)` with `toast.error(msg)` from `sonner`. Replace every `confirm(...)` with the existing in-designer flow if there is one. Otherwise use `<ConfirmDialog>` (`src/components/ui/confirm-dialog.tsx`). Expected: `grep -rn "alert(\|confirm(" src/reportDesigner` prints nothing.
- [ ] **Step 2:** Wrap the `localStorage` time/zone override in `reportCore.ts` in `process.env.NODE_ENV === 'development'`, so production never reads it.
- [ ] **Step 3:** Replace `console.error/warn` in catch blocks with `devLog` from `src/utils/errorParser.ts`. Wrap any other `console.*` in a development guard. Expected: every remaining `console.` hit sits inside a `NODE_ENV === 'development'` block.
- [ ] **Step 4:** Run `bun run typecheck && bun run lint`. Expected: 0 errors.
- [ ] **Step 5: Commit.**

```bash
git add src/reportDesigner
git commit -m "refactor(report-designer): toast instead of alert, dev-only debug output"
```

### Task 4: Verify and document

**Files:**
- Modify: `CLAUDE.md`, adding one line under **Reusable Components** or **Project Overview**: the Report Designer lives in `src/reportDesigner/` (copied from `carmen-report-designer@12814ad`, edited here directly). The engine is still the prebuilt WASM in `src/reportDesigner/wasm/` + `public/report-designer/report_wasm_bg.wasm`, and the two must be replaced together. Phase 2 removes them.
- Modify: `src/pages/CLAUDE.md` "Report Template Edit" section, only if it mentions the package or `vendor/`

- [ ] **Step 1: Gates.** Run `bun run test && CI=true bun run build`. Expected: the test suite passes and the build succeeds.
- [ ] **Step 2: npm parity.** In a scratch copy (`git worktree add <scratch> HEAD`), run `npm ci && npm run build`. Expected: success, which mirrors Vercel.
- [ ] **Step 3: Bundle check.** Run `ls build/assets/*.js | xargs grep -l "rd-root"` and confirm the hits are only lazy chunks, not the entry chunk named in `build/index.html`. Also confirm `exceljs`, `html2canvas` and `zustand` code does not appear in the entry chunk.
- [ ] **Step 4: Browser (production build).** Run `bun run preview` (or the `serve:*` script) on `:3304` and open Report Template Edit → Designer tab for an existing designer template. Expected:
  - the Network tab shows `report_wasm_bg.wasm` loaded from `/report-designer/` with status 200
  - preview paginates
  - PDF, Excel (open the file: Thai headers intact) and PNG exports download
  - saving without edits leaves `content` unchanged (no unsaved-changes bar)
  - the Report Template list and Edit pages outside the overlay look unchanged
  - switching the backstage language between TH and EN switches the designer UI
- [ ] **Step 5: Commit.**

```bash
git add CLAUDE.md src/pages/CLAUDE.md
git commit -m "docs: report designer lives in src/reportDesigner"
```

---

**Next plans (not in this one):** phase 2: pure-TS engine (`engine/`, golden fixtures, `check:report-engine`, remove WASM); phase 3: `report-render.mjs` + micro-report Dockerfile; phase 4: archive `carmen-report-designer`.
