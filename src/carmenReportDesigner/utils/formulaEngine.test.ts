import { describe, expect, it } from "vitest";
import { decimalSum, evaluateFormula } from "./formulaEngine";

const row = { day: "2026-12-01", stamp: "2026-12-01T10:30:00", text: "01/12/2026", amount: -1234.5, code: "A&B" };
const run = (formula: string) => evaluateFormula(formula, row, { pageNumber: 1, totalPages: 1, allData: [row] });

describe("Format with a date mask", () => {
  it("formats ISO dates as written", () => {
    expect(run("=Format({day}, 'dd/MM/yyyy')")).toBe("01/12/2026");
    expect(run("=Format({stamp}, 'dd/MM/yy HH:mm')")).toBe("01/12/26 10:30");
  });

  it("leaves text that is not an ISO date alone", () => {
    expect(run("=Format({text}, 'dd/MM/yyyy')")).toBe("01/12/2026");
    expect(run("=Format({code}, 'dd/MM/yyyy')")).toBe("A&B");
  });

  it("formats Now() itself instead of its default text", () => {
    expect(run("=Format(Now(), 'dd/MM/yyyy')")).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });
});

describe("Format with number sections", () => {
  it("uses the negative section on the absolute value", () => {
    expect(run("=Format({amount}, '#,##0.00;(#,##0.00)')")).toBe("(1,234.50)");
    expect(run("=Format(1234.5, '#,##0.00;(#,##0.00)')")).toBe("1,234.50");
  });

  it("prints a value that rounds to zero without the negative literals", () => {
    expect(run("=Format(-0.001, '#,##0.00;(#,##0.00)')")).toBe("0.00");
    expect(run("=Format(0, '#,##0.00;(#,##0.00);-')")).toBe("-");
  });

  it("keeps single-section masks as they were", () => {
    expect(run("=Format({amount}, '#,##0.00')")).toBe("-1,234.50");
  });
});

describe("rounding a half", () => {
  it("rounds away from zero on the 15-digit value, as .NET Framework and Excel print it", () => {
    expect(run("=Format(1.005, '0.00')")).toBe("1.01");
    expect(run("=Format(2.675, '#,##0.00')")).toBe("2.68");
    expect(run("=Format(-1.005, '#,##0.00;(#,##0.00)')")).toBe("(1.01)");
    expect(run("=Format(-0.005, '#,##0.00')")).toBe("-0.01");
    expect(run("=Round(1.005, 2)")).toBe(1.01);
    expect(run("=Round(-2.5, 0)")).toBe(-3);
  });
});

describe("adding number columns the print service sends as text", () => {
  it("joins text with + but sums ToNumber of each side", () => {
    const rows = [{ net: "100.00", disc: "5.00" }, { net: "10.50", disc: "1.00" }];
    const sum = (f: string) => evaluateFormula(f, rows[0], { pageNumber: 1, totalPages: 1, allData: rows });
    expect(sum("=({net} ?? 0) + ({disc} ?? 0)")).toBe("100.005.00");
    expect(sum("=Sum('=ToNumber(({net} ?? 0)) + ToNumber(({disc} ?? 0))')")).toBe(116.5);
    // a total whose row value is an If returning the text column still sums it
    expect(sum("=Sum('=If(({net} ?? 0) > 50, ({net} ?? 0), 0)')")).toBe(100);
  });
});

describe("ordering comparisons", () => {
  it("compares text as text and numbers as numbers", () => {
    expect(run("={day} >= '2026-01-31'")).toBe(true);
    expect(run("='abc' < 'abd'")).toBe(true);
    expect(run("='10' > '9'")).toBe(true);
    expect(run("='abc' > 5")).toBe(false);
  });
});

describe("string functions", () => {
  it("covers the C# methods FastReport templates use", () => {
    expect(run("=Replace({code}, '&', '&amp;')")).toBe("A&amp;B");
    expect(run("=Substring({text}, 6, 4)")).toBe("2026");
    expect(run("=Length({code})")).toBe(3);
    expect(run("=Trim('  a ')")).toBe("a");
    expect(run("=ToString(5) + 1")).toBe("51");
    expect(run("=ToNumber('1,234.5') + 1")).toBe(1235.5);
  });
});

describe("decimalSum", () => {
  it("adds like C# decimal, so cancelling values sum to exactly 0", () => {
    expect(decimalSum([0.1, 0.2])).toBe(0.3);
    expect(decimalSum([0.1, 0.2, -0.3])).toBe(0);
    expect(decimalSum([1234.5, "99.95" as unknown as number].map(Number))).toBe(1334.45);
    expect(decimalSum([])).toBe(0);
  });

  it("makes Sum(...) == 0 hold for a group whose amounts cancel", () => {
    const rows = [{ amt: "0.10" }, { amt: "0.20" }, { amt: "-0.30" }];
    expect(evaluateFormula("=Sum('amt', 'report') == 0", rows[0], { pageNumber: 1, totalPages: 1, allData: rows })).toBe(true);
  });
});
