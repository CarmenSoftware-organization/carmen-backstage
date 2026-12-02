# Report Designer — Validate panel + converter review notes

> 2026-12-03 · gap matrix P1 #4 (Validate report half; the expression-editor half — function list in the editor — is a later change)
> Paths are relative to `src/carmenReportDesigner/` unless they start with `src/` or `docs/`.

## Intent

The team converts FastReport (FRX) templates to Carmen Report Designer and then fixes each converted
template by hand. Two things make that slow today:

1. **The converter's "Check it" list disappears.** Converting the 56 DEV FRX templates produces
   **366 "Check it" warnings** (~6.5 per template) — C# expressions translated to formulas
   (Sort/Visible, 27), totals whose `Sum` was guessed from the name (13), and so on. They are
   syntactically valid; only a person can tell whether the meaning still matches FastReport. They are
   shown once, in the Duplicate dialog or the bulk-convert CSV, and are gone once the template is opened
   in the designer.
2. **Broken expressions fail silently.** A syntax error prints `[Expression Error]`, an unknown function
   prints `[Unknown function: X]`, a misspelled field prints `[Feild]`. You find out only by previewing
   or printing, and only for the rows that happen to reach that code.

Goal: open a converted template and see, in one panel that stays open while you work, every problem
in it — the converter's notes and what an automatic check finds — click one to land on the element,
and tick off the converter notes as you review them.

**Who:** our own team fixing converted FRX templates (user, 2026-12-03). Not customers.

## Goals
- A "ตรวจสอบ / Check" tab in the designer dock (beside Properties / Data) with a count badge.
- **Static checks**, re-run automatically as the report changes: expression syntax, unknown function,
  unknown field, unknown parameter — over every place an expression can live.
- **Review notes** from the converter stored in the template, shown in the same list, each removable
  with "ตรวจแล้ว / Reviewed".
- New conversions (Duplicate→convert, bulk convert) write the notes into the template.
- **"Attach notes from the FRX source"** for templates converted before this change: re-run the
  converter on the FRX source and attach its notes to the existing template, without touching the
  template's content.

## Non-goals
- Function list / help / autocomplete in the expression editor (the other half of #4; later).
- Fixing problems automatically.
- Checking things that are not expressions (overlapping elements, elements outside the page, …).
- Info-level converter notes (e.g. "Dates read as th-TH" appears on all 56 templates — noise).
- Customers' workflow, permissions, or anything in the backend.

## Anti-goals
- Changing what prints. Review notes must never reach the PDF/preview.
- A deploy-order dependency on micro-report (see Storage — none is needed).
- Losing the team's hand edits: attaching notes never changes bands/elements/sources.
- A check that cries wolf: a field check against a source that declares no fields must stay silent,
  not flag every reference.

## Approaches (user picked, 2026-12-03)

**Storage** — A ✔ one report-level list `reviewNotes`, each note targeting an element/band id.
B (an attribute on each element) rejected: notes about a band or the whole report have nowhere to go,
and every element's shape grows.

**Where it shows** — A ✔ a dock tab that stays open, live-updating, click to select.
B (a dialog from a Validate button) rejected: the team works through the list while editing; a dialog
has to be closed and reopened after every fix.

**Already-converted templates** — attach button in this change (user, 2026-12-03).

## Storage (decided)

`Report.reviewNotes?: ReviewNote[]` (`types/index.ts`):
```ts
interface ReviewNote {
  id: string;                 // stable within the report, for dismiss
  target?: { kind: "element" | "band"; id: string; name?: string };  // absent = whole report; name = the element's/band's name when the note was made
  message: string;            // the converter's message, English as the converter writes it
  original?: string;          // the FRX source text the note is about (ConversionIssue.original)
}
```
Plus `Report.reviewNotesSource?: { templateName: string; attachedAt: string; reviewed?: string[] }`
(`attachedAt` ISO 8601 UTC) — where the notes came from, and the **keys of notes ticked as reviewed**
(key = `target.kind + ":" + target.id + "|" + message`), so attaching again does not bring them back.
*(my call — builder check Q2: a re-attach after ticking 30 of 40 must not undo that work.)*

The notes are part of the template content: Duplicate copies them (a copy of a template under review
keeps its list), undo/redo covers them, and ticking one marks the template unsaved like any edit — all
through the existing paths that spread `...report`. No special case. *(my call — builder check Q9)*

**No XML dialect change and no deploy order.** The report serializer already writes any report key it
does not know as `<Extra name="…">json</Extra>` and `parse.ts` reads `<Extra>` back onto the report
(`engine/xml/serialize.ts` `serializeReportXml` → `node(…)`, `engine/xml/parse.ts:502`). An existing
`report-render` therefore parses a template with notes and ignores them. *(Correction: during the
conversation I said this would need micro-report first; it does not.)* The frozen defaults and goldens
are unaffected (no fixture carries notes). The builder confirms the round-trip with one probe.

## Converter (decided)

- `ConversionIssue` gains `target?: { kind: "element" | "band"; id: string }` — the designer id the
  converter gave the element/band the issue is about. Today issues carry only FRX *names*; ids come from
  `uniqueId` (`convert/frx/ctx.ts:48`), deterministic for the same FRX input.
- `convertFrxToXml` / `convertFrxCore` put every **warning** into `report.reviewNotes` (info stays only
  in the conversion dialog/CSV, as today). Callers that already show issues keep doing so.
- Already-converted-and-edited templates: see Attach.

## Static checks (decided)

A pure function `validateReport(report, ctx) → Problem[]` (DOM-free, outside `engine/` is fine —
designer-only). `ctx` carries the host's parameter names (when embedded) and BU keys.
`Problem = { level: "error" | "warning"; target?: …; where: string /* e.g. "content", "expressions.visible", "sortExpressions[1]" */; message: string /* Thai/English via i18n */ }`.

| Check | Level | Rule |
|---|---|---|
| Syntax | error | the formula engine's `Parser` throws on a `=…` expression or on an inline `{…}`/`[…]` part that the engine would evaluate as a formula |
| Unknown function | error | a `FunctionCall` whose name is not in the engine's function list. The list must come from `utils/formulaEngine.ts` itself (an exported constant beside the `switch`), so the two cannot drift silently |
| Unknown field | warning | `{Name}` / `Field` node not among the fields of the source it reads: an element with its own `dataSourceId` (table, crosstab, chart…) → that source; a detail band → its own source; every other band → `band.dataSourceId`, else the main (`role: "main"`) source. Subreport elements are skipped (another template). **Skipped** when that source declares no fields. All 56 converted DEV templates declare fields on their main source, so this check is live for them |
| Unknown parameter | warning | `[Param.X]` when embedded and `X` is not in the host's parameter names; `[BU.X]` not in `BU_PARAM_KEYS` |
| Unknown name | warning | an `Identifier` that is not a function call and not one the evaluator resolves (`PageNumber`, `TotalPages`, `RowIndex` today) — the evaluator returns `undefined` for anything else, so it prints blank. That list is exported from `formulaEngine.ts` too |

**One grammar.** The checker must split and parse text exactly as `evaluateFormula` does (which part of
a `content` string is a `=` formula, a `{…}`/`[…]` reference, or plain text; `Param.`/`BU.` prefixes;
nested brackets). Factor that split out of `evaluateFormula` and use it from both, rather than writing
a second recogniser. **Acceptance:** run the checker over all 56 converted DEV templates — zero
syntax / unknown-function errors except on elements the converter itself flagged "not converted".
A check that fires on something the renderer prints correctly is a bug. *(my call — builder check Q5/Q6)*

Every expression-bearing place is scanned: text `content`, table/crosstab cell content, every
element's and band's `expressions` map, `filterExpression`, `sortExpressions`, `groupExpression`,
conditional-formatting conditions, and any other formula field in `types/index.ts` — the builder
enumerates them from the types, not from memory.

Live: recompute when `report` changes, debounced (~300 ms) so typing stays smooth. One full pass, not
incremental: the converted DEV templates average ~50 elements (2,770 / 56). Budget: the largest of them
validates in < 50 ms; measure it in the probe. *(my call — builder check Q7)*

## Panel (decided)

- Dock tab "ตรวจสอบ" with a badge = errors + warnings + review notes (0 → no badge).
- Groups, in order: **Errors**, **Warnings**, **Converter notes** (review notes). Each row: what
  (element/band name, or "Report"), where (`content`, `visible`…), message; for notes, the FRX
  `original` text collapsed under the row.
- Click an element row → `switchPage` to its page when needed, then `selectElement(id)`. Band and
  report rows are not clickable in this change: the store has no way to select a band from outside the
  canvas, and adding one is out of scope. *(my call — builder check Q8)*
- Note whose target no longer exists → row says the element was deleted; still dismissable.
- "ตรวจแล้ว" on a note → removes it from `report.reviewNotes` through the store (undoable, marks the
  template dirty like any edit).
- Empty state: "ไม่พบปัญหา" when there are no problems and no notes.
- Thai and English labels in the designer i18n (`i18n/en.ts`, `i18n/th.ts`).

## Attach notes from the FRX source (decided)

- Lives in the panel's Converter-notes group header. Shown only when the host provides the capability
  (Report Template Edit does; standalone designer does not).
- The designer cannot fetch templates itself: the host supplies
  `pickFrxSource?: () => Promise<{ name: string; content: string; dialog?: string } | null>`
  (new optional host capability, `lib/host`). Report Template Edit implements it with a small dialog:
  a picker over FastReport templates (`template_format: 'fastreport'`), **pre-selected** with the name
  this template's name gives once a trailing ` v2` is removed (`v2NameOf` in
  `src/utils/reportTemplateBulkConvert.ts` is the forward rule), and
  the user confirms. Duplicate allows custom names, so the pre-selection can miss — the user picks.
- On a source: run the converter in memory (the designer imports `convert/frx` directly — it is
  in-tree and the app bundle already carries it for Duplicate), take its warning notes, and match each
  target to the current report **by id and name**: same id *and* the element/band there still has the
  name recorded in the note → keep the target; otherwise the note becomes a deleted-target note. A
  renamed, replaced or re-used id therefore never points a note at the wrong element.
  *(my call — builder check Q1; all 2,770 elements of the 56 converted DEV templates carry a name.)*
  Drop notes whose key is in `reviewNotesSource.reviewed`, **replace** `report.reviewNotes`, set
  `templateName`/`attachedAt`, keep `reviewed`. Nothing else in the report changes.
- When the report already has notes, confirm first (it replaces the open list; reviewed ones stay
  reviewed) via the designer's confirm dialog — never `window.confirm`.
- Wiring: `HostConfig` in `lib/host.tsx` gains `pickFrxSource?`. Report Template Edit implements it:
  the picker lists FastReport templates by name (the same paged `getAll` query as
  `listFastReportTemplates`), and on confirm fetches the chosen one with `reportTemplateService.getById`
  for `content` + `dialog`. *(my call — builder check Q3)*
- A source that fails to convert → toast with the converter's error; report unchanged.

## Deviation as built (2026-12-03)

- The single `pickFrxSource` host capability became **two loaders**, `loadFrxSourceOptions()` and
  `loadFrxSource(id)`, mirroring `loadSubreportOptions`/`loadSubreport`. The designer draws the picker
  itself; the host only lists and fetches. Behaviour is unchanged. The `pickFrxSource` text above is
  kept as the original decision.
- The Attach button is its own row in the Check panel, not inside the Converter-notes group header
  (that group is hidden when there are no notes, and Attach is exactly for reports that have none).

## Left to the builder
- Exact debounce, row layout, icons; whether "Reviewed" also offers "Reviewed all".
- How to reuse the engine's Lexer/Parser for syntax-only checks (export what is needed; do not
  duplicate the grammar).
- How the picker dialog looks (reuse an existing template picker if one fits).
- i18n key names.

## Verification
typecheck · lint · `bun run test` · `bun run check:report-engine` (unchanged goldens) · probe: XML
round-trip with `reviewNotes` through `serializeReportXml`/`parseReportXml` **and** through the
currently deployed `report-render` build (it must still render) · converter probe on the 56 DEV FRX:
notes count = warning count, every target id exists · browser (Thai UI): converted template shows its
notes; break an expression → error appears within a second; click row selects element; Reviewed
removes and survives save/reopen; Attach on an already-converted template.
