# Report Designer — editing shortcuts, viewer page navigation, last FRX gaps

> 2026-12-03 · gap matrix P1 #10, #8, #13 + two "not converted" FRX warnings. User picked all three ("1 + 2 + 3").
> Paths are relative to `src/carmenReportDesigner/` unless they start with `docs/`.

## Intent
The team fixes FRX-converted templates in the designer every day; long reports are read in preview/viewer.
A count over the 56 DEV FRX templates shows the converter is nearly complete: only 12 "not converted" warnings
remain. This change closes the designer's missing keyboard editing, adds page navigation to preview/viewer, and
removes three of the remaining FRX gaps.

## 1. Editing shortcuts (`lib/components/Designer/Designer.tsx` keydown handler, store)
Today: Ctrl+Z/Y/C/V, zoom, Delete (one undo step **per element**), Escape, tool keys.
Add (same guard as today: ignored while typing in a field, and ignored in preview mode):
- **Ctrl/⌘+X** — copy then delete the selection, **one** undo step.
- **Ctrl/⌘+A** — select every element on the current design page (unlocked and locked; same as rubber-band).
- **Arrow keys** — move the selection 1 px; **Shift+Arrow** 10 px; with snap-to-grid on, Arrow moves by `gridSize`.
  Locked elements stay put (`moveElements` already skips them). A burst of arrow presses is **one** undo step
  (coalesce like `editBand`: same selection + < 1000 ms → no new history entry).
- **Delete/Backspace** — one undo step for the whole selection (today: one per element).
- The keyboard help (`?` / shortcuts list, if the designer shows one) lists the new keys, TH/EN.

## 2. Page navigation (designer preview + `CarmenReportViewer`)
- A navigator `⏮ ◀ [ n ] / M ▶ ⏭` (first, previous, page input, total, next, last) in the viewer toolbar and in the
  designer's preview mode (where the designer shows preview controls today; builder picks the spot).
- Current page follows scroll (the page whose top is nearest the viewport top); input accepts 1..M, Enter jumps;
  buttons disabled at the ends; hidden for a 1-page report.
- `CarmenReportViewer` gains `parameters?: ReportParams`, passed as the host's `previewParameters` (reactive like
  `report`/`data`: a new object re-paginates). No host in this repo or carmen-frontend renders the viewer yet; this
  is library API.

## 3. FRX gaps
- **HideZeros** (3 texts in Credit_Note) → text `hideZeros?: boolean`: a value that is numerically 0 prints blank.
  Engine (text value before format), preview, PDF; converter maps `HideZeros="true"`; switch in TextProperties.
  Stored as `<Extra>` (no micro-report deploy order; report-render must be re-vendored to honour it).
- **Script boolean flags** (Stock_Card_Detailed_Report `IsAvg`, 4 VisibleExpressions): when the FRX `ScriptText`
  declares `public bool X;` and assigns `X = <C# expr>;` exactly once (apart from `= false/true` initialisers), the
  converter substitutes the translated expression for `X` in expressions that reference it. Otherwise unchanged
  (still "not converted"). A "check it" warning is kept, like every translated C# expression.
- **CheckBox** (Product_Category_Report `IgTick`, `HideIfUnchecked`) → *my call*: converter maps a CheckBox
  with `HideIfUnchecked="true"` to a text element showing a check mark, visible only when `Expression` is true;
  without `HideIfUnchecked` → warning (an unchecked box can't be drawn). A real CheckBox element type stays open
  (P2). Builder verifies the check-mark glyph prints in PDF with the designer's fonts; if no bundled font has it,
  use two line elements forming a tick instead.

## Anti-goals
- Changing what existing templates print (goldens unchanged).
- Shortcuts firing while typing in the property panel, a dialog, or the expression editor.

## Verification
typecheck · lint · test · check:report-engine (28/0) · probes: HideZeros 0 / 0.00 / "0" / null / 5; converter on
Credit_Note, Stock_Card_Detailed (IsAvg gone from warnings), Product_Category (tick only when Active) · browser:
shortcuts (undo after a nudge burst = one step), navigator on a multi-page preview.
