# FRX converter: trust `Sum_X` / `Group_X` totals that the print service rewrites

Date: 2026-12-04 · Approved by the user in chat.

## Why
24 of the 50 remaining "Check it" warnings from converting the 56 DEV FastReport templates say
"Total [Sum_Qty] has no expression in the template; Sum of 'Qty' was inferred from its name".
All 24 are `<Total Name="Sum_X|Group_X" Expression="0" Evaluator="…"/>` in 13 document templates
(Credit Note, GRN, Stock In/Out, SR, PR, EOP Adjustment).

The raw FRX would print 0, but the real print path does not see the raw FRX: micro-report
`service/template_rewrite.go` rewrites exactly this shape before FastReport runs —
`Sum_X` becomes a report-wide sum of column `X`, `Group_X` the same with `PrintOn` = the first
group footer (a per-group sum), and column `X` is promoted to Double. The converter's inferred Sum
therefore matches what users get today; the warning asks a human to check something already known.

## Decided
In `resolveTotal` (convert/frx/elements.ts), a total is a *print-service sum* when all hold —
mirroring micro-report's regex `<Total Name="(Sum|Group)_(\w+)" Expression="0" Evaluator="…"\s*/>`:
- name is `Sum_X` or `Group_X` (case as written), Expression is exactly `0`, the element has only
  Name / Expression / Evaluator (no TotalType, PrintOn, …);
- `X` is a column of the main source, same case;
- `Sum_X` is printed in the report summary (report footer); `Group_X` in a group footer, and the
  template has exactly one group footer (micro-report resets at the first one).

Then the note is `info` ("matches what the print service computes") and the total is `exact`, so a
condition on it needs no review either. The generated formula is unchanged (`Sum('X', scope)`).

Anything else keeps today's warning — notably `Sum_X` printed in a group footer (micro-report gives a
running total there, the converter a per-group sum).

## Ruled out
- Converting these totals to 0, as the raw FRX says: prints differently from production.
- Quieting every total inferred from its name: other shapes are not rewritten by micro-report.

## Expected
Warnings 50 → 26; converter output identical for all 56 templates. Converter-only: the report-render
bundle (micro-report) is unaffected.
