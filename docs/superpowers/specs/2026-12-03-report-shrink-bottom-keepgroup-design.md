# Report engine — Can shrink, Print on bottom, Keep group together (FRX)

> 2026-12-03 · gap matrix P1 #11 + #15. Paths are relative to `src/carmenReportDesigner/` unless they start with `docs/`.

## Intent
Make the FRX-converted DEV templates print like FastReport where they use band features the converter
drops today. Measured on the 56 DEV FRX templates (`reports-backup` snapshot):

| FRX | Where | Today | Visible effect |
|---|---|---|---|
| `PrintOnBottom` | `ReportSummaryBand` (300 px: totals/signatures) of Purchase_Order_Document + _Landscape | dropped silently | summary prints right after the last row, not at the foot of the page |
| `CanShrink` | `GroupHeader2` + texts `G2CatLbl`/`G2CatVal` of Inventory_Balance_Report | dropped silently | when not grouping by location the texts are empty but the 42 px band still prints: a gap per group |
| `KeepTogether` on a group | `GroupHeader1` of Price_List_Comparison_by_Product | dropped silently (only `KeepWithData` → `keepTogether`) | one product's group can split across pages |
| `StartNewPage` on a **data** band | **0 templates** (the 3 uses are group headers, already converted) | warning | none — stays a warning, not built |

**Who:** our team fixing converted templates, and the people who print them.

## Goals / non-goals
- Engine: `canShrink` (text element + band), `printOnBottom` (report summary band), `keepGroupTogether` (group header).
- Converter writes them; designer shows a switch for each.
- Non-goals: data-band StartNewPage, PrintOnBottom on other band types (0 uses), CanShrink on non-text elements,
  ShiftMode / moving elements up when one above shrinks.

## Anti-goals
- Any change to how existing templates print: all three default off; the 28 goldens stay byte-identical.
- A micro-report deploy order (see Storage).

## Decided
- **Storage (my call):** the three keys are **not** added to `BAND_ATTRS` / `OPTIONAL_TYPED_KEYS`. The serializer
  then writes them as `<Extra name="…">true</Extra>` (`engine/xml/serialize.ts:123`), which every deployed
  `report-render` already parses onto the band/element (`engine/xml/parse.ts:335, 362`) and ignores. So a template
  saved by the new designer still renders on the old micro-report (without the new behaviour) — no deploy order.
  Typed attributes would make the old parser throw `Unknown attribute` (`parse.ts:260`). The builder confirms with
  a round-trip probe through `serializeReportXml`/`parseReportXml`.
- **Can shrink — text:** when `canShrink` and the printed text is empty after trimming, the element's height
  becomes 0 (it draws nothing). **Band:** when `canShrink`, the band's height becomes the lowest bottom edge of its
  elements after layout (0 if none / all shrunk), never more than its designed height. Combined with growth
  (`autoSize`), growth is applied first, then shrink.
- **Print on bottom** (report summary only): the band is placed so its bottom touches the top of the page footer
  on the page where it prints; if it does not fit in the room left, it moves to a new page and sits at that page's
  foot. Nothing prints after it on that page (it is the last band).
- **Keep group together** (group header): before placing a group header with `keepGroupTogether`, measure the
  group's bands up to its end (its group footer at the same level, or the next header at the same or outer level);
  if that height exceeds the room left but fits in an empty page's usable height, break the page first. Longer
  groups print as today.
- **Converter** (`convert/frx/bands.ts`, `elements.ts`): `PrintOnBottom="true"` on ReportSummaryBand →
  `printOnBottom`; `CanShrink="true"` on any band → `canShrink`, on TextObject → `canShrink`; `KeepTogether="true"`
  on GroupHeaderBand → `keepGroupTogether`. Other band types with `PrintOnBottom` keep an info note.
- **Designer:** switches in `BandConditions` (print on bottom: report summary only; keep group together: group
  header only; can shrink: every band) and a Can shrink switch in the text element properties. Band switches go
  through `editBand` (undoable, #549). TH/EN labels.
- **micro-report:** after merge, rebuild `report-render` (`bun run build:report-render -- --out ../micro-report/report-render`,
  bump `report-render.version`) on a micro-report branch; push only with the user's approval.
- **Verification without new test files** (user rule): goldens unchanged + a scratchpad probe that renders the
  three converted DEV templates (or minimal reports) and prints band positions/heights.

## Left to the builder
Exact placement code in the paginator, switch labels, probe shape.
