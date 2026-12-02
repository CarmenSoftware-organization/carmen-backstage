import { describe, expect, it } from "vitest";
import type { Band, Report, ReportElement } from "../types";
import { paginateReport } from "./paginate";
import { computeGroups, sortAndFilterData } from "./reportRenderer";

const rows = [
  { by: "vendor", vendor: "V2", location: "L1", doc: "D3", qty: 1 },
  { by: "vendor", vendor: "V1", location: "L2", doc: "D2", qty: 2 },
  { by: "vendor", vendor: "V1", location: "L1", doc: "D1", qty: 3 },
  { by: "vendor", vendor: "V2", location: "L2", doc: "D3", qty: 4 },
];

describe("computeGroups", () => {
  it("groups by a field", () => {
    expect(computeGroups(rows, "{vendor}").map((g) => g.key + ":" + g.rows.length)).toEqual(["V1:2", "V2:2"]);
  });

  it("groups by a formula evaluated per row", () => {
    const groups = computeGroups(rows, "=If({by} == 'vendor', {vendor}, {location}) + '|' + {location}");
    expect(groups.map((g) => g.key)).toEqual(["V1|L1", "V1|L2", "V2|L1", "V2|L2"]);
  });
});

describe("sortAndFilterData", () => {
  it("sorts by a formula, descending with a leading minus", () => {
    expect(sortAndFilterData(rows, ["=Concat({vendor}, {doc})"]).map((r) => r.doc)).toEqual(["D1", "D2", "D3", "D3"]);
    expect(sortAndFilterData(rows, ["-={qty} * 2"]).map((r) => r.qty)).toEqual([4, 3, 2, 1]);
  });
});

describe("nested groups", () => {
  const text = (id: string, content: string): ReportElement =>
    ({
      id, type: "text", name: id, x: 0, y: 0, width: 100, height: 16, rotation: 0, locked: false, visible: true, zOrder: 1,
      content, font: { family: "Sarabun", size: 8, bold: false, italic: false, underline: false, color: "#000000" },
      backgroundColor: "transparent", borders: {}, padding: { top: 0, right: 0, bottom: 0, left: 0 },
      horizontalAlign: "left", verticalAlign: "top", wordWrap: false, autoSize: false,
    }) as ReportElement;
  const band = (id: string, type: Band["type"], extra: Partial<Band> = {}): Band => ({
    id, type, height: 16, backgroundColor: "transparent", visible: true, elements: ["e_" + id], dataSourceId: "main", ...extra,
  });
  const bands = [
    band("columns", "groupHeader", { repeatOnEveryPage: true }),
    band("vendorHead", "groupHeader", { groupExpression: "{vendor}" }),
    band("docHead", "groupHeader", { groupExpression: "{doc}" }),
    band("row", "data"),
    band("docFoot", "groupFooter", { groupExpression: "{doc}" }),
    band("vendorFoot", "groupFooter", { groupExpression: "{vendor}" }),
  ];
  const elements: Record<string, ReportElement> = {};
  for (const b of bands) elements["e_" + b.id] = text("e_" + b.id, b.id === "docFoot" || b.id === "vendorFoot" ? "=Sum('qty', 'group')" : b.id);
  const report = {
    id: "r", name: "r", version: "1.0.0",
    pageSettings: { width: 600, height: 800, orientation: "portrait", marginTop: 10, marginBottom: 10, marginLeft: 10, marginRight: 10, columns: 1, columnGap: 0 },
    bands, elements,
    dataSources: [{ id: "main", name: "main", type: "json", role: "main", fields: [] }],
    parameters: [], styles: [], variables: {},
  } as unknown as Report;

  it("prints each inner group between its own header and footer, with its own totals", () => {
    const out = paginateReport(report, { main: rows.map((r) => ({ ...r })) }) as unknown as {
      pages: Array<{ bands: Array<{ bandId: string; groupKey?: string; elements: Array<{ content?: string }> }> }>;
    };
    const seq = out.pages[0].bands.map((b) => {
      if (b.bandId === "docFoot" || b.bandId === "vendorFoot") return b.bandId + "=" + b.elements[0].content;
      return b.groupKey && b.bandId !== "columns" ? b.bandId + ":" + b.groupKey : b.bandId;
    });
    expect(seq).toEqual([
      "columns", "vendorHead:V1",
      "docHead:D1", "row", "docFoot=3",
      "docHead:D2", "row", "docFoot=2",
      "vendorFoot=5",
      "columns", "vendorHead:V2",
      "docHead:D3", "row", "row", "docFoot=5",
      "vendorFoot=5",
    ]);
  });
});
