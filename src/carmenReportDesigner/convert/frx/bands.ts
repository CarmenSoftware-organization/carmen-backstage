/** FastReport band tree -> flat, ordered designer bands. */
import type { Band, BandType } from "../../types";
import { bandBorderElements, convertObject, filterExpression, keyExpression, visibleExpression, type BandInfo } from "./elements";
import { issue, uniqueId, type ConvCtx } from "./ctx";
import { colorAttr, num, round2 } from "./style";
import type { XNode } from "./xmlReader";

const OBJECT_TAGS = ["TextObject", "PictureObject", "LineObject", "ShapeObject"];
const BAND_TAGS = [
  "ReportTitleBand", "PageHeaderBand", "ColumnHeaderBand", "DataHeaderBand", "GroupHeaderBand",
  "DataBand", "GroupFooterBand", "ReportSummaryBand", "PageFooterBand",
];

interface GroupLevel {
  expr?: string;
  sort?: string;
}

export interface BandLists {
  reportHeader: Band[];
  pageHeader: Band[];
  /** Column/data headers, group headers, data, group footers in document order. */
  body: Band[];
  reportFooter: Band[];
  pageFooter: Band[];
}

/** `[Src.Field]` -> `Field` when Src is the main source. */
function mainField(ctx: ConvCtx, expr: string): string | null {
  const m = /^\[([A-Za-z_]\w*)\.(\w+)\]$/.exec(expr.trim());
  return m && m[1] === ctx.mainSource ? m[2] : null;
}

function makeBand(ctx: ConvCtx, n: XNode, type: BandType, contentWidth: number, extra: Partial<Band>): Band {
  const a = n.attrs;
  const id = uniqueId(ctx, a.Name, type);
  const info: BandInfo = { id, type, name: a.Name || id };
  ctx.bandIds[info.name] = id;
  const height = round2(num(a.Height, 20));
  const ids: string[] = bandBorderElements(ctx, n, info, num(a.Width, contentWidth), height);
  for (let i = 0; i < n.children.length; i++) {
    const c = n.children[i];
    if (BAND_TAGS.indexOf(c.tag) >= 0 || c.tag === "Sort" || c.tag === "ChildBand") continue;
    const eid = convertObject(ctx, c, info);
    if (eid) {
      ids.push(eid);
      ctx.objectCount++;
    }
  }
  const visible = a.VisibleExpression ? visibleExpression(ctx, a.VisibleExpression, info, undefined) : null;
  const band: Band = {
    id,
    type,
    height,
    backgroundColor: colorAttr(a["Fill.Color"], "transparent", (raw) => issue(ctx, "warning", "Colour '" + raw + "' is not known; a default was used", info.name)),
    visible: true,
    elements: ids,
    ...extra,
  };
  if (visible) band.expressions = { visible };
  if (a.CanShrink === "true") band.canShrink = true;
  if (a.PrintOnBottom === "true") {
    if (type === "reportFooter") band.printOnBottom = true;
    else issue(ctx, "info", "PrintOnBottom is only converted on the report summary", info.name, undefined, 'PrintOnBottom="true"');
  }
  if (type === "data" && a.Filter) {
    const filter = filterExpression(ctx, a.Filter, info);
    if (filter) band.filterExpression = filter;
  }
  return band;
}

function sortExpressions(ctx: ConvCtx, n: XNode, band: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < n.children.length; i++) {
    const s = n.children[i];
    if (s.tag !== "Sort") continue;
    for (let j = 0; j < s.children.length; j++) {
      const e = s.children[j].attrs.Expression || "";
      const desc = s.children[j].attrs.Descending === "true";
      const f = mainField(ctx, e);
      if (f) {
        out.push(desc ? "-" + f : f);
        continue;
      }
      const key = keyExpression(ctx, e, { id: band, type: "data", name: band }, "Sort expression", "the rows keep their data order");
      if (key) out.push(desc ? "-" + key : key);
    }
  }
  return out;
}

export function convertBands(ctx: ConvCtx, page: XNode, contentWidth: number): BandLists {
  const lists: BandLists = { reportHeader: [], pageHeader: [], body: [], reportFooter: [], pageFooter: [] };
  const dataSourceId = ctx.mainSource;
  const groups: GroupLevel[] = [];

  /**
   * FastReport ChildBand prints right after its parent band. Under a group header it becomes another
   * header of the same group (same expression, placed after the parent), which the engine prints at
   * the same level in band order — once per group. Without PrintIfParentInvisible it also needs the
   * parent to be visible, so the parent's condition is folded into its own.
   */
  const childBands = (parent: XNode, parentBand: Band, group: Partial<Band>): void => {
    for (let i = 0; i < parent.children.length; i++) {
      const c = parent.children[i];
      if (c.tag !== "ChildBand") continue;
      const extra: Partial<Band> = {};
      if (group.dataSourceId) extra.dataSourceId = group.dataSourceId;
      if (group.groupExpression) extra.groupExpression = group.groupExpression;
      const band = makeBand(ctx, c, "groupHeader", contentWidth, extra);
      const parentVisible = parentBand.expressions && parentBand.expressions.visible;
      if (parentVisible && c.attrs.PrintIfParentInvisible !== "true") {
        const own = band.expressions && band.expressions.visible;
        band.expressions = { ...band.expressions, visible: own ? "=(" + parentVisible.slice(1) + ") && (" + own.slice(1) + ")" : parentVisible };
      }
      lists.body.push(band);
      childBands(c, band, group);
    }
  };

  const unconvertedChildBands = (n: XNode): void => {
    for (let i = 0; i < n.children.length; i++) {
      if (n.children[i].tag === "ChildBand") issue(ctx, "warning", "ChildBand under " + n.tag + " is not converted; its contents do not print", n.attrs.Name, n.children[i].attrs.Name);
    }
  };

  const visit = (n: XNode): void => {
    if (n.tag !== "GroupHeaderBand") unconvertedChildBands(n);
    switch (n.tag) {
      case "ReportTitleBand":
        lists.reportHeader.push(makeBand(ctx, n, "reportHeader", contentWidth, {}));
        return;
      case "PageHeaderBand":
        lists.pageHeader.push(makeBand(ctx, n, "pageHeader", contentWidth, {}));
        return;
      case "PageFooterBand":
        lists.pageFooter.push(makeBand(ctx, n, "pageFooter", contentWidth, {}));
        return;
      case "ReportSummaryBand":
        lists.reportFooter.push(makeBand(ctx, n, "reportFooter", contentWidth, {}));
        return;
      case "ColumnHeaderBand":
      case "DataHeaderBand": {
        const extra: Partial<Band> = { repeatOnEveryPage: true };
        // the header must not be left alone at the foot of a page (as for GroupHeaderBand)
        if (n.attrs.KeepWithData === "true") extra.keepTogether = true;
        lists.body.push(makeBand(ctx, n, "groupHeader", contentWidth, extra));
        return;
      }
      case "GroupHeaderBand": {
        const level: GroupLevel = {};
        const cond = n.attrs.Condition;
        const f = cond ? mainField(ctx, cond) : null;
        const extra: Partial<Band> = {};
        if (dataSourceId) extra.dataSourceId = dataSourceId;
        if (f) {
          level.expr = "{" + f + "}";
          extra.groupExpression = level.expr;
          if (n.attrs.SortOrder === "Ascending") level.sort = f;
          else if (n.attrs.SortOrder === "Descending") level.sort = "-" + f;
        } else {
          const name = n.attrs.Name || "GroupHeader";
          const key = cond ? keyExpression(ctx, cond, { id: name, type: "groupHeader", name }, "Group condition", "the group header prints once for the whole report") : null;
          if (key) {
            level.expr = key;
            extra.groupExpression = key;
          } else if (!cond) {
            issue(ctx, "warning", "Group condition was not converted; the group header prints once for the whole report", n.attrs.Name, undefined, cond);
          }
        }
        if (n.attrs.RepeatOnEveryPage === "true") extra.repeatOnEveryPage = true;
        if (n.attrs.StartNewPage === "true") extra.newPageBefore = true;
        // the header must not be left alone at the foot of a page
        if (n.attrs.KeepWithData === "true") extra.keepTogether = true;
        // the whole group moves to a new page when it would split but fits one
        if (n.attrs.KeepTogether === "true") extra.keepGroupTogether = true;
        const header = makeBand(ctx, n, "groupHeader", contentWidth, extra);
        lists.body.push(header);
        childBands(n, header, extra);
        groups.push(level);
        visitChildren(n);
        groups.pop();
        return;
      }
      case "GroupFooterBand": {
        const extra: Partial<Band> = {};
        if (dataSourceId) extra.dataSourceId = dataSourceId;
        const top = groups.length > 0 ? groups[groups.length - 1] : undefined;
        if (top && top.expr) extra.groupExpression = top.expr;
        lists.body.push(makeBand(ctx, n, "groupFooter", contentWidth, extra));
        return;
      }
      case "DataBand": {
        // A DataHeaderBand inside the data band prints before it.
        for (let i = 0; i < n.children.length; i++) if (n.children[i].tag === "DataHeaderBand") visit(n.children[i]);
        const sorts: string[] = [];
        for (let i = 0; i < groups.length; i++) if (groups[i].sort) sorts.push(groups[i].sort as string);
        const own = sortExpressions(ctx, n, n.attrs.Name || "DataBand");
        for (let i = 0; i < own.length; i++) sorts.push(own[i]);
        const extra: Partial<Band> = {};
        const src = n.attrs.DataSource || ctx.mainSource;
        if (src && ctx.sourceNames.indexOf(src) >= 0) extra.dataSourceId = src;
        else if (src) issue(ctx, "warning", "Data band source '" + src + "' is not declared in the template", n.attrs.Name);
        if (sorts.length > 0) extra.sortExpressions = sorts;
        const a = n.attrs;
        if (a.StartNewPage === "true") issue(ctx, "warning", "StartNewPage is not converted; the data band does not start a new page", n.attrs.Name, undefined, 'StartNewPage="true"');
        if (a.KeepTogether === "true") issue(ctx, "info", "KeepTogether is not converted", n.attrs.Name, undefined, 'KeepTogether="true"');
        if (a.CanBreak === "false") issue(ctx, "info", "CanBreak is not converted", n.attrs.Name, undefined, 'CanBreak="false"');
        if (a.RowCount !== undefined && a.RowCount !== "1") issue(ctx, "info", "RowCount is not converted; all rows print", n.attrs.Name, undefined, 'RowCount="' + a.RowCount + '"');
        lists.body.push(makeBand(ctx, n, "data", contentWidth, extra));
        for (let i = 0; i < n.children.length; i++) {
          const c = n.children[i];
          if (c.tag !== "DataHeaderBand" && BAND_TAGS.indexOf(c.tag) >= 0) visit(c);
        }
        return;
      }
      default:
        issue(ctx, "info", "not converted: " + n.tag, undefined, n.attrs.Name);
    }
  };

  const visitChildren = (n: XNode): void => {
    for (let i = 0; i < n.children.length; i++) {
      const c = n.children[i];
      if (BAND_TAGS.indexOf(c.tag) >= 0) visit(c);
      else if (c.tag === "ChildBand") continue; // printed by childBands right after its group header
      // a band's own objects were converted by makeBand; only objects directly on the page are lost
      else if (OBJECT_TAGS.indexOf(c.tag) >= 0) {
        if (n.tag === "ReportPage") issue(ctx, "info", "not converted: " + c.tag + " placed on the page outside any band", n.attrs.Name, c.attrs.Name);
      } else if (c.tag !== "Sort" && !(n.tag !== "ReportPage" && c.tag === "Highlight")) issue(ctx, "info", "not converted: " + c.tag, n.attrs.Name, c.attrs.Name);
    }
  };

  visitChildren(page);
  return lists;
}
