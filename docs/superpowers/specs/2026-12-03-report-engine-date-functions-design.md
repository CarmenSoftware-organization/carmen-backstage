# Report engine: date functions, พ.ศ. and Thai month/day names — design

> 2026-12-03 · roadmap P0 #1 of `docs/report-designer/fastreport-gap-matrix.md`
> Code: `src/carmenReportDesigner/` (`R/`). Engine is shared by designer preview, browser PDF and micro-report (`report-render`).

## Intent

Thai business reports (tax invoices, receiving notes, monthly reports) print dates the Thai way: Buddhist year, Thai month names. Today the formula engine knows only `Now()` and the tokens `yyyy yy MM dd HH mm ss`, so a template cannot print "3 ธันวาคม 2569", cannot compute "due date = invoice date + 30 days", and FastReport templates converted to Carmen lose their date masks (always `dd/MM/yyyy`) — and, because FastReport runs with culture `th-TH`, they also silently switch from พ.ศ. to ค.ศ.

**Success:** a designer can write the date they want into a mask or formula; the same template prints the same date for every user; converted FastReport templates print the same dates FastReport printed.

## Goals

1. Date tokens for names, Buddhist year, unpadded parts and 12-hour time.
2. Thai or English month/day names chosen **in the mask**.
3. Date functions: build, take apart, add, difference, parse.
4. The FRX converter keeps FastReport's date masks and their th-TH meaning.

## Non-goals

- Following the printing user's language (`--locale`) for dates — rejected (decision A below).
- An expression editor / function list UI (roadmap P1 #4).
- Thai numerals (๑๒๓), the Thai lunar calendar, other calendars.
- Number formats (percent, currency) — roadmap P1 #14.

## Anti-goals

- A report whose dates change with who prints it.
- A date error that stops the whole report from printing.
- A preview/PDF/micro-report difference: everything lives in the one shared engine.

## Decisions (user)

- **A — language and era live in the mask, not the print locale** (2026-12-03). Formal documents must print identically for every user.
- **FastReport runs `th-TH`** (2026-12-03), so in FRX masks `yyyy`/`yy` mean the Buddhist year and month/day names are Thai: the converter maps them to `bbbb`/`bb` and the `[th]` tag.

## Approaches considered

1. **Extend `R/utils/formulaEngine.ts` (chosen).** It is already the single evaluator for preview, PDF and the Node CLI, and already owns `Format()` and date masks.
2. Format dates in Go before the CLI — rejected: preview and PDF would differ from micro-report, and conditional logic on dates would be impossible.
3. Add a date library (dayjs/date-fns) — rejected: repo rule "no new libraries without asking", and the needed surface is small; `Intl` is not used either, so output does not depend on the runtime's ICU data (Node vs browser).

## Design

### Mask tokens (`Format(value, mask)` and element `format` masks)

| Token | Meaning | Example (2026-12-03 09:05) |
|---|---|---|
| `yyyy` `yy` | Gregorian year (unchanged) | 2026 · 26 |
| `bbbb` `bb` | Buddhist year (Gregorian + 543) | 2569 · 69 |
| `MMMM` `MMM` | month name full / short | December · Dec — `[th]` ธันวาคม · ธ.ค. |
| `MM` `M` | month number padded / unpadded | 12 · 12 |
| `dddd` `ddd` | weekday name full / short | Thursday · Thu — `[th]` พฤหัสบดี · พฤ. |
| `dd` `d` | day padded / unpadded | 03 · 3 |
| `HH` `H` | 24-hour padded / unpadded | 09 · 9 |
| `hh` `h` | 12-hour padded / unpadded | 09 · 9 |
| `mm` `ss` | minute, second (unchanged) | 05 · 00 |
| `tt` | AM/PM — `[th]` ก่อนเที่ยง/หลังเที่ยง | AM · ก่อนเที่ยง |

- Tokens match longest first (`MMMM` before `MMM` before `MM` before `M`; same for `d`, `y`, `b`, `H`, `h`).
- **Language tag:** a mask may start with `[th]` or `[en]`; without one, names are English. `[th]d MMMM bbbb` → "3 ธันวาคม 2569".
- **Literal text:** text in single quotes inside the mask prints as-is (`'วันที่ 'd`), so Thai words containing letters that look like tokens are safe. (Builder: decide whether double quotes are also literal; .NET allows both.)
- Thai full weekday names are the bare names (จันทร์ … อาทิตย์); a template wanting "วันจันทร์" writes `'วัน'dddd`.
- `isDateMask` recognises the new tokens; a mask with `#`/`0` stays a number mask (unchanged rule).
- Name tables live in the engine (12 + 12 + 7 + 7 strings per language, plus AM/PM), not in the designer i18n catalog: the engine must stay DOM-free and locale-independent.

### Functions

| Function | Returns | Notes |
|---|---|---|
| `Today()` | date at 00:00 of the render clock | |
| `Date(y, m, d)` | date | month/day overflow rolls like JS `Date` (Date(2026, 13, 1) = 2027-01-01) |
| `ToDate(text[, mask])` | date or "" | without mask: ISO 8601 (with or without zone); with mask: parses `d dd M MM yyyy bbbb` (+ `H HH mm ss`) — so `ToDate('03/12/2569', 'dd/MM/bbbb')` works |
| `Year(d)` `Month(d)` `Day(d)` `Hour(d)` `Minute(d)` `Second(d)` | number | `Year` is Gregorian; Buddhist = `Year(d) + 543` |
| `DayOfWeek(d)` | 1–7, Sunday = 1 | same convention as Excel `WEEKDAY` |
| `AddDays(d, n)` `AddMonths(d, n)` `AddYears(d, n)` | date | AddMonths clamps to month end (Jan 31 + 1 month = Feb 28/29) |
| `DateDiff(unit, start, end)` | whole number | unit `'d'`, `'m'`, `'y'`; `end - start`, negative when end is earlier; months/years count completed periods |

- **Inputs accepted as a date:** a `Date`, an ISO 8601 string (the shape `formatDateValue` already accepts). A zone-less string is wall-clock time in the render clock's zone; a zoned string converts to that zone — the existing rule.
- **Bad input** (null, "", non-date text, NaN): every function returns "" (numbers: ""), never throws, never `[Expression Error]`. `DateDiff` with an unknown unit → "".
- **Results** are `Date` objects; a `Date` printed without a mask (and `Now()` without a mask) prints `yyyy-MM-dd HH:mm:ss` — replacing today's `toLocaleString("zh-CN")`. Comparisons (`<`, `==`) on two dates compare instants.
- Function names are case-insensitive like the existing ones; the header comment of `formulaEngine.ts` lists them.

### FRX converter

- `R/convert/frx/elements.ts` `Format="Date"`: read `Format.Format` (.NET custom or standard date format) instead of always `dd/MM/yyyy`.
- `R/convert/frx/csharp.ts` `netMask`: accept date specs in `Format("{0:...}", x)` / `.ToString("...")` too.
- Mapping (th-TH): `yyyy`→`bbbb`, `yy`→`bb`; any mask with `MMM`/`MMMM`/`ddd`/`dddd`/`tt` gets the `[th]` tag; standard `d` → `[th]d/M/bbbb`, `D` → `[th]d MMMM bbbb`; `g`/`G`/`t`/`T` → the short/long date plus `H:mm` / `H:mm:ss`. Anything unmapped: keep `dd/MM/bbbb` and record an `info` issue naming the original spec.
- A conversion note in the converter's issue list says yyyy was read as Buddhist (th-TH).

### Compatibility

- Existing masks keep their meaning: `yyyy` stays Gregorian in Carmen templates.
- Visible change: `Now()` / unmasked dates print `yyyy-MM-dd HH:mm:ss` instead of the zh-CN form ("2026/12/3 09:05:00"). Golden `formats` may change — regenerate deliberately and note it in the PR.
- Already-converted FRX templates are not re-converted; only new conversions get the new masks.

## Left to the builder

- Exact Thai short month/day abbreviations (use the standard: ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.; อา. จ. อ. พ. พฤ. ศ. ส.).
- Internal representation (keep `Date`, use render-clock local getters like `formatDateTime` does).
- Golden fixture: add one fixture covering every token in `[th]` and `[en]`, each function, and bad input.
