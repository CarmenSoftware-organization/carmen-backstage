# Report engine date functions, พ.ศ. and Thai names — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Date masks gain Buddhist year, Thai/English month and weekday names, unpadded and 12-hour tokens; the formula engine gains date functions; the FRX converter keeps FastReport's th-TH date masks.

**Architecture:** All date logic stays in `src/carmenReportDesigner/utils/formulaEngine.ts` (the single evaluator behind preview, browser PDF and the Node CLI). Mask formatting gets a tokenizer (longest-match tokens, quoted literals, leading `[th]`/`[en]` tag); functions return `Date` objects that are turned into text only at the engine's public boundary. The converter (`convert/frx/`) maps .NET date specs, read as th-TH, to the new tokens.

**Tech Stack:** TypeScript, Bun, Vitest (existing suites only), golden fixtures via `bun run check:report-engine`.

**Spec:** `docs/superpowers/specs/2026-12-03-report-engine-date-functions-design.md`

## Global Constraints

- No new libraries; no `Intl` / `toLocale*` for dates — output must be identical in Node and browsers.
- Engine stays DOM-free (it runs in micro-report via `report-render.mjs`).
- Language and era come only from the mask (`[th]`/`[en]` tag, `bbbb`/`bb`), never from `--locale` (user decision A).
- FastReport masks are th-TH: `yyyy`→`bbbb`, `yy`→`bb`, names get `[th]` (user decision).
- Existing meaning unchanged: `yyyy yy MM dd HH mm ss` print exactly as today; masks containing `#` or `0` stay number masks.
- Bad date input never throws and never yields `[Expression Error]`: functions return `""`.
- Unmasked `Date` text and `Now()` without a mask print `yyyy-MM-dd HH:mm:ss`.
- Thai short names: ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค. · อา. จ. อ. พ. พฤ. ศ. ส.; full weekday names without "วัน"; `tt` = AM/PM, `[th]` ก่อนเที่ยง/หลังเที่ยง.
- **User rule — no new `*.test.ts` files and skip "write the failing test" steps.** Verification is typecheck, lint, the existing suites (`bun run test`, `bun run test:scripts`) and golden fixtures (`bun run check:report-engine`; a new fixture is allowed — it is not a test file). Existing test expectations may be updated only where the spec changes the output, and each such change is named in the commit message.
- Golden clock: `NOW = 2026-01-15T03:04:05Z`, `TIME_ZONE = Asia/Bangkok` (`scripts/check-report-engine.ts:31-32`), so `Now()`/`Today()` are deterministic in fixtures.

## Review Focus

1. English words left unquoted in a mask (`Due: dd`) — the letters `d`, `h`, `M`, `t` are tokens and get replaced, as in .NET; the fixture shows the quoted form `'Due: 'dd` working, and the formula header comment says to quote literal text.
2. Two equal dates compared with `==` / `!=` (`=AddDays({d},0) == {d}`) — must be true by instant, not by object identity (Task 2 fixture row).
3. A `Date` result reaching text through `Concat`, `ToString`, `{…}` template substitution or `[…]` substitution — must print `yyyy-MM-dd HH:mm:ss`, never JS `Date.toString()` ("Thu Dec 03 2026 …") (Task 2 fixture rows).
4. Month-end arithmetic: `AddMonths(2026-01-31, 1)` = 2026-02-28, `AddYears(2024-02-29, 1)` = 2025-02-28, `DateDiff('m', 2026-01-31, 2026-02-28)` = 0 (Task 2 fixture rows).
5. A number mask applied to a `Date` (`Format(Today(), '#,##0')`) — returns the default date text, not epoch milliseconds (Task 2 fixture row).

---

### Task 1: Mask tokens, language tag, quoted literals, default date text

**Files:**
- Modify: `src/carmenReportDesigner/utils/formulaEngine.ts` (formatting helpers ~L574-628 `DATE_TOKENS`, `formatDateTime`, `formatDateParts`, `isDateMask`, `formatDateValue`; `now` case ~L440; header comment L1-11)
- Create: `src/carmenReportDesigner/engine/fixtures/dates.report.json`, `dates.data.json`, `golden/dates.json` (copy the element/band shape of `formats.report.json`)
- Possibly modify: `src/carmenReportDesigner/engine/fixtures/golden/formats.json` (only if `Now()` without a mask appears in it)

**Interfaces:**
- Produces (module-private, used by Task 2):
  - `type DateParts = { y: number; mo: number; d: number; h: number; mi: number; s: number; dow: number }` (mo 1–12, dow 0=Sunday)
  - `function partsOf(value: unknown): DateParts | null` — `Date` (render-clock local getters) or ISO string per the existing `ISO_DATE` rule (zone-less = wall clock as written; zoned = converted via `new Date`); anything else → `null`.
  - `function formatDateMask(p: DateParts, mask: string): string` — handles the `[th]`/`[en]` tag, `'…'` literals and all tokens.
  - `function defaultDateText(p: DateParts): string` — `yyyy-MM-dd HH:mm:ss`.
  - `isDateMask(mask)` recognises every new token (still false when the mask has `#` or `0` outside quotes).
- Tokens (longest first): `yyyy yy bbbb bb MMMM MMM MM M dddd ddd dd d HH H hh h mm ss tt`.

- [ ] **Step 1:** Replace the regex-replace formatter with a left-to-right scanner: optional leading `[th]`/`[en]` (case-insensitive) sets the name language; `'…'` copies text verbatim (`''` inside quotes = one quote); at each position try tokens longest-first; any other character copies through. Name tables as consts in the file (English: January…, Jan…, Sunday…, Sun…; Thai per Global Constraints). `hh`/`h`: 12-hour with 0 → 12.
- [ ] **Step 2:** Route `formatDateTime`, `formatDateValue` and the `Format(Now(), mask)` fast path through `partsOf` + `formatDateMask`; `Now()` with no mask returns `defaultDateText`.
- [ ] **Step 3:** Fixture `dates`: one text element per line, data row `{ "d1": "2026-12-03T09:05:00", "d2": "2026-12-03T21:05:07+07:00", "bad": "not a date", "empty": "" }`. Lines (content → expected text in the golden):
  - `=Format({d1}, 'yyyy-MM-dd HH:mm')` → `2026-12-03 09:05` (unchanged behaviour)
  - `=Format({d1}, '[th]d MMMM bbbb')` → `3 ธันวาคม 2569`
  - `=Format({d1}, '[th]ddd d MMM bb')` → `พฤ. 3 ธ.ค. 69`
  - `=Format({d1}, '[th]dddd')` → `พฤหัสบดี`
  - `=Format({d1}, 'dddd, MMMM d, yyyy')` → `Thursday, December 3, 2026`
  - `=Format({d2}, 'h:mm tt')` → `9:05 PM`; `=Format({d2}, '[th]h:mm tt')` → `9:05 หลังเที่ยง`
  - `=Format({d1}, 'H:mm')` → `9:05`
  - `=Format({d1}, '\'Due: \'dd/MM/yyyy')` (the formula lexer escapes a quote with a backslash, as `convert/frx/csharp.ts` `quote()` writes it) → `Due: 03/12/2026`
  - `=Format({bad}, '[th]d MMMM bbbb')` → `not a date`; `=Format({empty}, 'dd/MM/yyyy')` → `` (empty)
  - `=Now()` → `2026-01-15 10:04:05`; `=Format(Now(), '[th]d MMMM bbbb HH:mm')` → `15 มกราคม 2569 10:04`
- [ ] **Step 4:** Run `bun run check:report-engine -- --update dates` once, open `golden/dates.json` and confirm every expected text above appears verbatim (grep each); fix code, never the expectation. If `formats` fails only because of `Now()` text, `--update formats` and say so in the commit.
- [ ] **Step 5:** Update the header comment (L1-11): list the tokens, the `[th]`/`[en]` tag and "quote literal text".
- [ ] **Step 6:** `bun run typecheck && bun run lint && bun run test && bun run check:report-engine` — all green (27 fixtures, 0 failed). `formulaEngine.test.ts` L9-19 must still pass unchanged.
- [ ] **Step 7: Commit** `feat(report-engine): date mask tokens — Buddhist year, Thai/English names, 12-hour, quoted literals`

### Task 2: Date functions and Date-to-text at the boundary

**Files:**
- Modify: `src/carmenReportDesigner/utils/formulaEngine.ts` (function `switch` ~L438-510, `compareValues` / equality in BinaryExpression ~L347, `applyFormatting` ~L640, `evaluateFormula` ~L695-753, header comment)
- Modify: `src/carmenReportDesigner/engine/fixtures/dates.report.json`, `dates.data.json`, `golden/dates.json`

**Interfaces:**
- Consumes (Task 1): `partsOf`, `formatDateMask`, `defaultDateText`, `DateParts`.
- Produces: formula functions (case-insensitive) `Today() Date(y,m,d) ToDate(text[, mask]) Year Month Day Hour Minute Second DayOfWeek AddDays AddMonths AddYears DateDiff(unit, start, end)` — semantics exactly as the spec's Functions table.
- Produces (module-private): `function toDate(value: unknown): Date | null` (via `partsOf`, building a render-clock local `Date`); `function toText(value: unknown): string` — `Date` → `defaultDateText`, null/undefined → `""`, else `String(value)`.

- [ ] **Step 1:** Implement the functions in the `switch`. Rules the spec fixes: `Today()` = render-clock date at 00:00; `Date()` rolls overflow like JS; `AddMonths`/`AddYears` clamp to the last day of the target month; `DateDiff('d')` = whole days between local dates (ignore time of day), `'m'`/`'y'` = completed months/years, negative when end < start; `DayOfWeek` Sunday = 1; `ToDate(text, mask)` parses `d dd M MM yyyy bbbb H HH mm ss` (bbbb subtracts 543) and rejects impossible dates (31/02) with `""`. Every function returns `""` when a date argument is not a date, a number argument is not finite, or the unit is unknown.
- [ ] **Step 2:** Make `==`, `!=`, `<`, `>`, `<=`, `>=` compare two dates (Date or ISO text on both sides) by instant.
- [ ] **Step 3:** `applyFormatting`: a `Date` value with a number mask returns `toText(value)`.
- [ ] **Step 4:** Text boundary: `evaluateFormula` returns `toText` for a top-level `Date` result; `concat`, `tostring` and the `{…}` / `[…]` substitutions use `toText` instead of `String`.
- [ ] **Step 5:** Extend fixture `dates` (data adds `"jan31": "2026-01-31", "leap": "2024-02-29", "feb28": "2026-02-28"`). Lines → expected:
  - `=Format(AddDays({d1}, 30), '[th]d MMMM bbbb')` → `2 มกราคม 2570`
  - `=Format(AddMonths({jan31}, 1), 'yyyy-MM-dd')` → `2026-02-28`; `=Format(AddYears({leap}, 1), 'yyyy-MM-dd')` → `2025-02-28`
  - `=DateDiff('d', {jan31}, {feb28})` → `28`; `=DateDiff('m', {jan31}, {feb28})` → `0`; `=DateDiff('d', {feb28}, {jan31})` → `-28`; `=DateDiff('q', {jan31}, {feb28})` → ``
  - `=Year({d1}) + 543` → `2569`; `=Month({d1})` → `12`; `=Day({d1})` → `3`; `=Hour({d2})` → `21`; `=DayOfWeek({d1})` → `5`
  - `=Format(Today(), 'yyyy-MM-dd HH:mm')` → `2026-01-15 00:00`
  - `=Format(Date(2026, 13, 1), 'yyyy-MM-dd')` → `2027-01-01`
  - `=Format(ToDate('03/12/2569', 'dd/MM/bbbb'), 'yyyy-MM-dd')` → `2026-12-03`; `=ToDate('31/02/2026', 'dd/MM/yyyy')` → ``
  - `=AddDays({bad}, 1)` → ``; `=Year({empty})` → ``
  - `=AddDays({d1}, 0) == {d1}` → `true`
  - `=Concat('due ', AddDays({d1}, 1))` → `due 2026-12-04 09:05:00`; `Due {AddDays(d1, 1)}` (template text, adjust to the substitution syntax) → `Due 2026-12-04 09:05:00`
  - `=Format(Today(), '#,##0')` → `2026-01-15 00:00:00`
- [ ] **Step 6:** `--update dates`, confirm every expected text verbatim in the golden; then `bun run typecheck && bun run lint && bun run test && bun run check:report-engine`.
- [ ] **Step 7:** Header comment lists the new functions.
- [ ] **Step 8: Commit** `feat(report-engine): date functions — Today, Date, ToDate, Year…DayOfWeek, AddDays/Months/Years, DateDiff`

### Task 3: FRX converter keeps th-TH date masks

**Files:**
- Modify: `src/carmenReportDesigner/convert/frx/elements.ts:56` (`Format="Date"` branch)
- Modify: `src/carmenReportDesigner/convert/frx/csharp.ts:37-53` (`netMask`)
- Modify: `src/carmenReportDesigner/convert/frx/text.ts:64` (`[Date]` system variable)
- Modify (only if expectations break): `src/carmenReportDesigner/convert/frx/convertFrx.test.ts`

**Interfaces:**
- Consumes (Tasks 1-2): the mask tokens and `Today()`.
- Produces: `export function netDateMask(spec: string): string | null` in `csharp.ts` — .NET date spec (th-TH) → Carmen mask, `null` when it is not a date spec. Used by `elements.ts` and by `netMask`.

- [ ] **Step 1:** `netDateMask`: standard specs `d`→`[th]d/M/bbbb`, `D`→`[th]d MMMM bbbb`, `g`→`[th]d/M/bbbb H:mm`, `G`→`[th]d/M/bbbb H:mm:ss`, `t`→`H:mm`, `T`→`H:mm:ss`; a custom spec (letters `y M d H h m s t`, separators, quoted text) maps `yyyy`→`bbbb`, `yy`→`bb`, keeps the rest, and adds `[th]` when it contains `MMM`, `ddd` or `tt`. A spec with other letters → `null`.
- [ ] **Step 2:** `elements.ts`: for `Format="Date"` use `netDateMask(a["Format.Format"] ?? "d")`; when it returns `null` use `dd/MM/bbbb` and `issue(ctx, "info", "Date format '<spec>' is not converted; printed as dd/MM/bbbb", band.name, a.Name)`. Add one `info` issue per converted report (not per element): "Dates read as th-TH: yyyy printed as Buddhist year".
- [ ] **Step 3:** `netMask`: when the spec is not numeric, try `netDateMask`.
- [ ] **Step 4:** `text.ts:64`: `[Date]` → `Format(Today(), 'dd/MM/bbbb')`.
- [ ] **Step 5:** Verify without a new test file: run `bun run test` (convertFrx suite); update only expectations that asserted `dd/MM/yyyy` for converted dates, naming each in the commit. Then a throwaway scratchpad script (not committed) that converts a minimal FRX string with `Format="Date" Format.Format="dd MMMM yyyy"` and prints the mask → expect `[th]dd MMMM bbbb`, plus `Format.Format="d"` → `[th]d/M/bbbb`, `Format.Format="yyyy-MM-dd"` → `bbbb-MM-dd`, `Format.Format="Q"` → `dd/MM/bbbb` + the info issue. Paste the output in the report.
- [ ] **Step 6:** `bun run typecheck && bun run lint && bun run test && bun run test:scripts && bun run check:report-engine`.
- [ ] **Step 7: Commit** `feat(frx-convert): keep FastReport date masks as th-TH (yyyy → Buddhist year, Thai names)`

### Task 4: Rebuild report-render into micro-report

Run after the final review and its fixes.

- [ ] **Step 1:** Clean backstage tree; `bun run build:report-render -- --out ../micro-report/report-render` from backstage.
- [ ] **Step 2:** micro-report on a new branch `chore/report-render-date-functions` from `main`; set `REPORT_RENDER_SOURCE=carmen-backstage@<short sha>` and `REPORT_RENDER_SHA256` from `report-render/report-render.sha256` in `report-render.version`.
- [ ] **Step 3:** `REPORT_RENDER_VERSION_FILE=report-render.version sh deploy/install-report-render.sh <scratch>/opt report-render` (sha OK), then render the `dates` fixture with `<scratch>/opt/report-render … --fonts <scratch>/opt/fonts/sarabun`: exit 0, no warnings.
- [ ] **Step 4:** `go build ./... && go vet ./... && go test ./...`; commit `chore(report-render): rebuild with date functions and Thai date masks`.
