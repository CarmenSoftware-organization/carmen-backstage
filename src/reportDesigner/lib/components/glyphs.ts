/** Framework-neutral icon glyph table shared by the Vue and React icon components. */
export type Shape =
  | { d: string; fill?: string }
  | { rect: [number, number, number, number, number?]; fill?: string }
  | { circle: [number, number, number] }
  | { ellipse: [number, number, number, number] };

/** Shorthand builders keep the table below readable. */
const p = (d: string): Shape => ({ d });
const r = (x: number, y: number, w: number, h: number, rx?: number): Shape => ({ rect: [x, y, w, h, rx] });
const rf = (x: number, y: number, w: number, h: number, rx: number): Shape => ({
  rect: [x, y, w, h, rx],
  fill: "currentColor",
});
const c = (cx: number, cy: number, rad: number): Shape => ({ circle: [cx, cy, rad] });
const e = (cx: number, cy: number, rx: number, ry: number): Shape => ({ ellipse: [cx, cy, rx, ry] });

export const GLYPHS = {
  // element tools
  select: [p("M5 3l13 8-6 1.5L9 19z")],
  text: [p("M5 5h14"), p("M12 5v14"), p("M9 19h6")],
  rectangle: [r(3.5, 6, 17, 12, 1)],
  line: [p("M4 20L20 4")],
  image: [r(3, 4, 18, 16, 1.5), c(9, 10, 1.8), p("M21 16l-5-5-9 9")],
  table: [r(3, 4, 18, 16, 1), p("M3 9.5h18M3 15h18M9 4v16M15 4v16")],
  barcode: [p("M4 5v14M7 5v14M9.5 5v14M13 5v14M15 5v14M18 5v14M20 5v14")],
  qrcode: [
    r(3.5, 3.5, 6.5, 6.5),
    r(14, 3.5, 6.5, 6.5),
    r(3.5, 14, 6.5, 6.5),
    p("M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5"),
  ],
  chart: [p("M3 20h18"), r(5, 11, 3, 9), r(10.5, 6, 3, 14), r(16, 14, 3, 6)],
  subreport: [r(3, 3, 13, 15, 1), p("M8 21h12a1 1 0 0 0 1-1V8"), p("M6.5 8h6M6.5 11.5h6")],
  crosstab: [r(3, 4, 18, 16, 1), p("M3 9.5h18M9 4v16"), p("M3 4l6 5.5")],

  // file
  new: [p("M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"), p("M14 3v5h5")],
  open: [p("M3 7a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z")],
  close: [p("M6 6l12 12M18 6L6 18")],
  save: [p("M5 3h11l3 3v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"), p("M8 3v5h7V3M7 21v-7h10v7")],
  export: [p("M12 15V3"), p("M7 8l5-5 5 5"), p("M5 14v6h14v-6")],
  print: [p("M7 9V3h10v6"), r(3, 9, 18, 8, 1), p("M7 14h10v7H7z")],

  // edit
  undo: [p("M3 10h10a5 5 0 0 1 0 10H9"), p("M3 10l4-4M3 10l4 4")],
  redo: [p("M21 10H11a5 5 0 0 0 0 10h4"), p("M21 10l-4-4M21 10l-4 4")],
  copy: [r(9, 9, 12, 12, 1.5), p("M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1")],
  paste: [p("M16 4h2a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h2"), r(8, 2, 8, 4, 1)],
  duplicate: [
    r(8, 8, 13, 13, 1.5),
    p("M16 8V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h4"),
    p("M14.5 11.5v6M11.5 14.5h6"),
  ],
  delete: [p("M3 6h18"), p("M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6"), p("M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2")],

  // align / arrange
  alignLeft: [p("M4 4v16"), r(7, 5, 13, 4, 1), r(7, 14, 8, 4, 1)],
  alignCenterH: [p("M12 3v18"), r(5, 5, 14, 4, 1), r(7.5, 14, 9, 4, 1)],
  alignRight: [p("M20 4v16"), r(4, 5, 13, 4, 1), r(9, 14, 8, 4, 1)],
  alignTop: [p("M4 4h16"), r(5, 7, 4, 13, 1), r(14, 7, 4, 8, 1)],
  alignBottom: [p("M4 20h16"), r(5, 4, 4, 13, 1), r(14, 9, 4, 8, 1)],
  distributeH: [p("M3 3v18M21 3v18"), r(9.5, 7, 5, 10, 1)],
  distributeV: [p("M3 3h18M3 21h18"), r(7, 9.5, 10, 5, 1)],
  toFront: [r(3, 3, 12, 12, 1.5), rf(9, 9, 12, 12, 1.5)],
  toBack: [r(9, 9, 12, 12, 1.5), rf(3, 3, 12, 12, 1.5)],

  // view
  zoomIn: [c(11, 11, 7), p("M20 20l-4-4M8 11h6M11 8v6")],
  zoomOut: [c(11, 11, 7), p("M20 20l-4-4M8 11h6")],
  grid: [r(3, 3, 18, 18), p("M3 9h18M3 15h18M9 3v18M15 3v18")],
  snap: [p("M6 3v7a6 6 0 0 0 12 0V3"), p("M6 7h4M14 7h4")],
  fitWidth: [r(5, 4, 14, 16, 1), p("M2 12h5M17 12h5M4 10l-2 2 2 2M20 10l2 2-2 2")],
  actualSize: [r(4, 4, 16, 16, 1), p("M9 9v6M13 9v6M15.5 10.5h.01M15.5 13.5h.01")],
  preview: [p("M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"), c(12, 12, 3)],
  page: [p("M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"), p("M14 3v5h5")],
  properties: [
    p("M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"),
    c(16, 6, 2),
    c(10, 12, 2),
    c(18, 18, 2),
  ],
  layers: [p("M12 3l9 5-9 5-9-5z"), p("M3 13l9 5 9-5")],
  database: [
    e(12, 5.5, 7.5, 2.5),
    p("M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"),
    p("M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"),
  ],
  chevronDown: [p("M6 9l6 6 6-6")],
  chevronUp: [p("M6 15l6-6 6 6")],
  eyeOff: [
    p("M3 3l18 18"),
    p("M10.6 5.1A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a18 18 0 0 1-3.2 4.1M6.6 6.6A18 18 0 0 0 1 12s4 7 11 7a10.9 10.9 0 0 0 5.4-1.4"),
    p("M9.9 9.9a3 3 0 0 0 4.2 4.2"),
  ],
  lock: [r(5, 11, 14, 10, 1.5), p("M8 11V7a4 4 0 0 1 8 0v4")],
  unlock: [r(5, 11, 14, 10, 1.5), p("M8 11V7a4 4 0 0 1 7.5-2")],
  arrowUp: [p("M12 19V5M6 11l6-6 6 6")],
  arrowDown: [p("M12 5v14M6 13l6 6 6-6")],
  chevronRight: [p("M9 6l6 6-6 6")],
  search: [c(11, 11, 7), p("M20 20l-4-4")],
  sortAlpha: [p("M4 10l3-7 3 7M5 8h4"), p("M4 14h6l-6 7h6"), p("M17 4v16M14 17l3 3 3-3")],
  category: [r(3, 4, 18, 4, 1), p("M7 12h14M7 16h14M7 20h14")],
} satisfies Record<string, Shape[]>;

