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
  target?: { kind: "element" | "band"; id: string };  // absent = whole report
  message: string;            // the converter's message, English as the converter writes it
  original?: string;          // the FRX source text the note is about (ConversionIssue.original)
}
```
Plus `Report.reviewNotesSource?: { templateName: string; attachedAt: string }` (ISO 8601 UTC) — where
the notes came from, for the attach button's state.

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
| Unknown field | warning | `{Name}` / `Field` node not among the fields of the data source that band reads (main source for data/group bands; the detail band's own source). **Skipped** when that source declares no fields |
| Unknown parameter | warning | `[Param.X]` when embedded and `X` is not in the host's parameter names; `[BU.X]` not in `BU_PARAM_KEYS` |

Every expression-bearing place is scanned: text `content`, table/crosstab cell content, every
element's and band's `expressions` map, `filterExpression`, `sortExpressions`, `groupExpression`,
conditional-formatting conditions, and any other formula field in `types/index.ts` — the builder
enumerates them from the types, not from memory.

Live: recompute when `report` changes, debounced (~300 ms) so typing stays smooth.

## Panel (decided)

- Dock tab "ตรวจสอบ" with a badge = errors + warnings + review notes (0 → no badge).
- Groups, in order: **Errors**, **Warnings**, **Converter notes** (review notes). Each row: what
  (element/band name, or "Report"), where (`content`, `visible`…), message; for notes, the FRX
  `original` text collapsed under the row.
- Click a row → select that element (or the band in the band view) on the canvas; on a multi-page
  report, switch to the page that holds it.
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
- On a source: run the converter in memory, take its warning notes, keep the targets that exist in
  the current report as they are, mark the rest as deleted-target notes, and **replace**
  `report.reviewNotes` (and set `reviewNotesSource`). Nothing else in the report changes.
- When the report already has notes or a `reviewNotesSource`, confirm first ("notes you ticked as
  reviewed come back") via the host's confirm dialog — never `window.confirm`.
- A source that fails to convert → toast with the converter's error; report unchanged.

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
