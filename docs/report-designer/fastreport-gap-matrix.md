# Carmen Report Designer vs FastReport — Gap Matrix

> จัดทำ 2026-12-02 · เพื่อวาง roadmap ว่า Carmen Report Designer ต้องทำอะไรเพิ่ม
> **ตรวจล่าสุด 2026-12-03 เทียบ main `123f4f68` (หลัง #536, #539, #540)** — แถวที่ #536 (group หลายชั้น) และ #539 (ฟังก์ชัน/mask วันที่) แตะถูกตรวจซ้ำกับโค้ด; แถวอื่นยังเป็นผลตรวจเทียบ `851bc9c3` (2026-12-02) ซึ่ง #536/#539/#540 ไม่ได้แก้ไฟล์ที่แถวเหล่านั้นอ้าง · B1–B14 ปิดครบแล้ว
> Spec: `docs/superpowers/specs/2026-12-02-report-designer-fastreport-gap-matrix-design.md`
> path ในตารางนับจาก `src/plugins/reporting/carmenReportDesigner/` (ย่อ `R/`)

**สัญลักษณ์** — Carmen: ✅ มีและใช้ได้ · 🟡 มีบางส่วน / ตั้งค่าได้แต่ผลลัพธ์ไม่ตรง · ❌ ไม่มี
FastReport: **demo** = เห็นใน Online Designer demo · **OS** = มีใน FastReport Open Source · **.NET** = มีเฉพาะ FastReport .NET ตัวเต็ม (ตาม COMPARISON table)
**FRX** = จำนวน template FastReport จริงบน DEV ที่ใช้ฟีเจอร์นี้ จากทั้งหมด **56** (นับเป็น template ไม่ใช่จำนวนครั้ง; snapshot `reports-backup` 2026-12-01) · `n/a` = ไม่ปรากฏในไฟล์ template (เช่นฟีเจอร์ของตัว designer)

---

## 1. สรุป

เทียบ Carmen Report Designer (`src/plugins/reporting/carmenReportDesigner`, ~21k บรรทัด ts/tsx รวมเทสต์) กับ FastReport Online Designer demo และ FastReport .NET รวม **100 แถวใน 8 หมวด** — Carmen ✅ 38 · 🟡 39 · ❌ 23 (นับจากคอลัมน์ Carmen ของ 2.1–2.8 ไม่รวมบั๊ก B1–B14; รอบ 2026-12-02 เป็น ✅ 26 · 🟡 42 · ❌ 32 — ฟังก์ชัน Date, Date format และ Group header/footer ขยับเป็น ✅; รอบ Validate report (#547) ขยับ ❌ → ✅ เป็น ✅ 30 · 🟡 41 · ❌ 29; รอบนี้ Expression editor ขยับ ❌ → ✅ จึงเป็น ✅ 31 · 🟡 41 · ❌ 28; รอบ UI เงื่อนไขของ band (2026-12-03) Print-if และ Filter/sort ต่อ band ขยับ 🟡 → ✅ เป็น ✅ 33 · 🟡 39 · ❌ 28; รอบ Can shrink / Print on bottom / Keep group together (2026-12-03) Can shrink และ Print on bottom ขยับ ❌ → 🟡 เป็น ✅ 33 · 🟡 41 · ❌ 26; รอบ Excel ตาม layout / เฉพาะข้อมูล / CSV (2026-12-03) Excel 🟡 → ✅ และ CSV ❌ → ✅ เป็น ✅ 38 · 🟡 39 · ❌ 23)

**สิ่งที่ยังขาดมากที่สุด (เรียงตามผลกระทบ, ทบทวน 2026-12-04)**
1. **roadmap ไม่เหลือ P1 ที่ template FRX บน DEV ใช้จริง** — P1 ที่เปิดอยู่ (#7, #16, #17) ใช้ 0 จาก 56 template จึงย้ายเป็น P2 (ดูหัวข้อ 3); ยกกลับขึ้นมาเมื่อพบ template ที่ใช้ (prod ยังไม่ได้วัด, .frx จากลูกค้า)
2. **ของที่ merge แล้วแต่ยังไม่เคยพิมพ์/ตรวจจริง** — micro-report vendor `report-render` จาก `carmen-backstage@475cc56a` แล้ว (#126) และ backstage บน DEV อยู่ที่ `475cc56` (2026-12-04; ตรวจแท็บ Check บน Vendor List v2 แล้ว); prod (`vercel`) อยู่ที่ #557; ยังไม่ได้พิมพ์จริงผ่าน micro-report: Excel export, chart data, QR/Rev, cell style, KeepWithData; การปัดเศษแบบใหม่ (ข้อ 3) ต้อง vendor `report-render` อีกรอบ
3. **บันทึก "Check it" ของตัวแปลง FRX เหลือ 17 รายการต่อชิ้นใน 8 template** (นับใหม่ 2026-12-04 ด้วยการแปลง FRX ทั้ง 56 ตัวใน reports-backup; ก่อนรอบนี้ 50 ใน 27 template — ตัวเลข 34 เดิมนับซ้ำไม่ได้; 26 → 17 เมื่อ 2026-12-04: ข้อความต่อ `+` กับจำนวนเต็มไม่เตือนแล้ว — คอลัมน์ที่ FRX ประกาศ `System.Int32`/`Int64`/…, `[Row#]`, จำนวนนับ (`Count`, Total แบบ `[X] != "" ? 1 : 0`) และ Sum/Min/Max ของคอลัมน์จำนวนเต็ม ไม่มีศูนย์ท้ายให้ C# decimal กับ engine พิมพ์ต่างกัน; คอลัมน์จำนวนเต็มข้าง `+` ครอบ `ToNumber` เพราะ print service อาจส่ง NUMERIC เป็น "15.00000" ที่ FastReport แปลงเป็น 15 (สูตร Recipe Card 3 ตัวเปลี่ยน); 50 → 26 เมื่อ 2026-12-04: Total `Sum_X`/`Group_X` ที่ `Expression="0"` ไม่เตือนแล้ว เพราะ micro-report (`service/template_rewrite.go`) เขียนรูปนี้ใหม่เป็นผลรวมของคอลัมน์ `X` ก่อน FastReport พิมพ์ — `Sum_X` ทั้งรายงาน, `Group_X` ต่อกลุ่มที่ group footer ตัวแรก — ตัวแปลงจึงตรงกับที่พิมพ์จริง (24 ตัวใน 13 เอกสาร); ยังเตือนเมื่อรูปไม่ตรงกฎ เช่น `Sum_X` ใน group footer ที่ micro-report ได้ยอดสะสม; 45 → 34 เมื่อ 2026-12-04: เงื่อนไขบน Total ของ field ที่ระบุชื่อ/ตัวเลขต่อแถว เช่น `[Grp_Tax] == 0` และ `-0.005` ไม่เตือนแล้ว เพราะ `Sum`/`Avg`/`RunningSum` ของ engine บวกแบบ decimal (`decimalSum` — 0.1 + 0.2 - 0.3 = 0 ตรงกับ C# decimal) และการกลับเครื่องหมายตัวเลขยังเป็นตัวเลข; รายการเตือนต่อชิ้นลด 151 → 50, สูตรที่แปลงออกมาเหมือนเดิมทั้ง 56 template; ต้อง vendor `report-render` ให้ micro-report อีกรอบ; 54 → 45 เมื่อ 2026-12-04: `+` ระหว่าง field ตัวเลขสองฝั่งครอบ `ToNumber` เพราะ print service ส่ง NUMERIC เป็นข้อความและ `+` ของ engine ต่อข้อความ — Total `NetAmt + Discount` เคยได้ 0 — และ Total ที่ได้ตัวเลขต่อแถวไม่เตือนแล้ว; 78 → 54 เมื่อ 2026-12-04: `Format()`/`Round()` ปัดครึ่งออกจากศูนย์หลังลดเหลือ 15 หลักแบบ .NET Framework/Excel — 1.005 → 1.01 — ตัวแปลงจึงไม่เตือน mask ตัวเลขบน field ตัวเลขอีก) — ที่เหลือ 17: If/ToNumber บน Sum ของภาษี/ส่วนลด (5), สูตรอื่น — CfQty × AvgCost, Sort ToNumber, Replace (4), Sort/Group บน RecDate (2), ข้อความที่แปลงไม่ได้ (5), CheckBox (1)

**ปิดไปแล้วตั้งแต่รอบ 2026-12-02 (รวม Validate report, UI เงื่อนไขของ band และ Can shrink / Print on bottom / Keep group together ของ 2026-12-03):** Can shrink (text + band), Print on bottom (report summary), Keep group together — engine + ตัวแปลง FRX + designer (ยังไม่ได้ลองพิมพ์จริงผ่าน micro-report) · UI เงื่อนไขของ band — Print if / Filter rows / Sort list / Keep together ในพาเนลของ band ปัจจุบัน (`R/lib/components/PropertyPanel/BandConditions.tsx`) และแก้ band ในพาเนลแล้ว undo ได้ · Validate report — แท็บ ตรวจสอบ / Check (ตรวจ syntax, ฟังก์ชัน/field/param/ชื่อที่หาไม่เจอ + บันทึกจากตัวแปลง FRX พร้อมปุ่ม ตรวจแล้ว และ Attach notes จาก FRX ต้นฉบับ) · ฟังก์ชัน Date + ปีพุทธศักราช/ชื่อเดือน-วันไทย (#539) · Group ซ้อนหลายชั้นพร้อม footer ต่อชั้น (#536)

| | P0 | P1 | P2 | Won't do |
|---|---|---|---|---|
| งานที่เหลือ (ตามหัวข้อ 3, ทบทวน 2026-12-04) | 0 | 0 | 26 + 3 ที่ย้ายจาก P1 (#7, #16, #17) | 5 กลุ่ม |

**สิ่งที่ Carmen ทำได้ดีกว่า:** ตัดคำภาษาไทยและวางสระวรรณยุกต์ถูกตำแหน่ง, expression แบบ sandbox (ไม่รันโค้ด C# บน server), render ฝั่ง server ด้วย engine ตัวเดียวกับ designer ผ่าน Node CLI, มี golden test 33 ชุดคุม pagination

> คอลัมน์ **FRX** เติมแล้ว 2026-12-03 จาก template FastReport **56 ตัว** ใน snapshot DEV ของ `reports-backup` (commit `65f8992`, export 2026-12-01; template แบบ Carmen อีก 56 ตัวไม่นับ) — **prod ยังไม่ได้วัด** (โฟลเดอร์ prod ใน backup ว่าง) ข้อค้นพบที่เปลี่ยน roadmap: **Table, Barcode, Matrix, Subreport, Chart ใช้ 0 template** จึงลด P0 #3 เป็น P2; ปัญหาที่ตัวแปลงเจอจริงคือ AutoShrink (9), Total ที่กลายเป็น `Count` ซึ่งนับข้อความว่างด้วย (5), ChildBand (3), HtmlTags (3), CheckBox (1)

### ข้อค้นพบเดิม "ตั้งค่าได้ แต่ PDF ไม่ทำตาม" — ปิดแล้ว (B1–B14)

เดิมเอกสารนี้ชี้ว่ามีกลุ่มที่ **UI ให้ตั้งค่าได้แต่ engine/PDF ไม่อ่านค่า** ตอนนี้ทั้ง 14 ข้อเข้า main แล้ว: **#535 = B1, B2, B5–B13** (รวมการแบ่งตารางข้ามหน้า) · **#537 = B3, B4** · **#538 = B14** ข้อที่ยังเหลือเป็นช่องว่างเล็กในกลุ่มเดียวกัน (ดูตารางล่าง) micro-report ได้ผลแล้ว: `report-render` rebuild จาก main `851bc9c3` ใน micro-report #116 และขึ้น DEV แล้ว (frontend ยังไม่ deploy)

| # | ค่าที่ตั้งได้ | สถานะ | สิ่งที่เกิดจริงใน PDF ตอนนี้ | หลักฐาน |
|---|---|---|---|---|
| B1 | Conditional format | แก้แล้ว (#535) | เรียกต่อ element ใน `layoutBandElements`; ใช้สีพื้น + สี/ตัวหนา/เอน/ขีดเส้นใต้ของฟอนต์ — `borders` รายด้านแล้ว (#18, 2026-12-04); **ยังไม่อ่านขนาด/family ฟอนต์** | `R/engine/reportRenderer.ts:970-1008, 1367` |
| B2 | Multi-column | แก้แล้ว (#535) | `layoutColumns` ไหล data/detail/group band เป็นคอลัมน์ (รวม keepTogether/split ต่อคอลัมน์); band อื่นเต็มความกว้าง | `R/engine/reportRenderer.ts:584-690, 740-820`, `R/engine/pdf/index.ts:221-235` |
| B3 | Overlay / watermark | แก้แล้ว (#537) | วาดทุกหน้า กึ่งกลางแบบ contain + opacity, มี UI; `printOnly` ซ่อนแค่สำเนาบน canvas (PDF พิมพ์เสมอ) | `R/engine/overlay.ts`, `R/engine/pdf/index.ts:211-219`, `R/lib/components/PropertyPanel/PropertyPanel.tsx:337-353` |
| B4 | Font family | แก้แล้ว (#537) | แคตตาล็อก 9 family (Sarabun, Noto Sans/Serif Thai, Prompt, Kanit, IBM Plex Sans Thai, Liberation ×3); ชื่อไม่รู้จัก map เป็น Sarabun; glyph ที่ขาดถอยไป Sarabun; dropdown ใช้แคตตาล็อกเดียวกัน | `R/engine/fontFamilies.ts:24-34`, `R/engine/pdf/fonts.ts`, `R/lib/components/PropertyPanel/TextProperties.tsx:11-13` |
| B5 | Text vertical align | แก้แล้ว (#535) — เฉพาะ text | `v` top/middle/bottom กำหนดบรรทัดแรก; cell ของ table ก็ทำตาม `verticalAlign` แล้ว (#18, 2026-12-04) | `R/engine/pdf/text.ts:176-180`, `R/engine/pdf/table.ts:96-101` |
| B6 | Text underline | แก้แล้ว (#535) | ขีดต่อบรรทัด | `R/engine/pdf/text.ts:191-195` |
| B7 | Text borders | แก้แล้ว (#535) | `drawBorders` หลัง text ต่อด้าน, dashed/dotted | `R/engine/pdf/index.ts:171`, `R/engine/pdf/shapes.ts:179-187` |
| B8 | Rotation | แก้แล้ว (#535) | `pushRotation` รอบทุก element | `R/engine/pdf/index.ts:121-135` |
| B9 | Rounded rectangle | แก้แล้ว (#535) | `roundedRect` radius ถูกจำกัดค่า | `R/engine/pdf/shapes.ts:136-138` |
| B10 | Line dashed/dotted | แก้แล้ว (#535) | dash array, dotted ใช้ round cap | `R/engine/pdf/shapes.ts:143-148` |
| B11 | Image fit | แก้แล้ว (#535) | contain/cover คำนวณ, cover ถูก clip, default = fill | `R/engine/pdf/image.ts:339-372` |
| B12 | QR error level | แก้แล้ว (#535) | L/M/Q/H ตามที่ตั้ง | `R/engine/pdf/barcode.ts:372-376` |
| B13 | Table repeat header | แก้แล้ว (#535) | `splitTable` ซ้ำ header ทุกหน้า; table แตกข้ามหน้าที่ขอบแถว (ไม่ตัดผ่าน merged cell) | `R/engine/reportRenderer.ts:468-493, 576-582` |
| B14 | Subreport | แก้แล้ว (#538) | child report ต่อ parent row จาก `__subreports` ของ host, master/child key + parameters, แตกข้ามหน้า, preview และ PDF ใช้รายงานที่เลือก — **จำกัด:** ลึก 1 ชั้น (subreport ซ้อนพิมพ์ว่าง), 5000 แถว/instance, ต้องมี masterField+childField (template เก่าที่มีแค่ `reportId` ยังเป็น placeholder) | `R/engine/reportRenderer.ts:1375-1500, 1550`, `R/engine/subreports.ts`, `R/lib/components/PropertyPanel/SubreportProperties.tsx` |

**ช่องว่างเล็กที่เหลือในกลุ่มเดียวกัน (ยังไม่มีเลข B):** SVG และ WebP ที่มี alpha ยังถูกข้าม

---

## 2. ตารางเทียบรายหมวด

### 2.1 Elements

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| Text (font, สี, กรอบ, padding, wrap, can-grow) | demo | ✅ `R/types/index.ts:161-179`, `R/engine/pdf/index.ts:156-173` | 56<!--n:TextObject--> | — | B4–B8 แก้แล้ว (#535, #537): ฟอนต์ 9 family, vertical align, underline, กรอบ, rotation |
| Picture / Image | demo | 🟡 `R/engine/pdf/image.ts:339-372` | 19<!--n:PictureObject--> | P2 | fit (contain/cover/fill) แก้แล้ว (B11, #535); SVG/WebP-alpha ยังถูกข้าม |
| Line | demo | 🟡 `R/engine/pdf/index.ts:146-154` | 6<!--n:LineObject--> | P2 | dashed/dotted แก้แล้ว (B10, #535); ยังไม่มีหัวลูกศร (`LineElement` ไม่มี field) |
| Rectangle / Round rectangle | demo | ✅ `R/engine/pdf/shapes.ts:126-140`, `R/engine/pdf/index.ts:139-145` | 2<!--n:ShapeObject--> | — | radius และกรอบรายด้านวาดแล้ว (B9, #535) |
| Shapes อื่น (ellipse, triangle, diamond, polygon) | demo | ❌ `R/types/index.ts:8-18` | Polygon 0 · PolyLine 0<!--n:PolygonObject,PolyLineObject--> | P2 | ตัวแปลงลดเป็นสี่เหลี่ยม (info "drawn as a rectangle") `R/convert/frx/elements.ts:319` |
| Table (merge, header row, ต่อ cell style) | demo | 🟡 `R/engine/pdf/table.ts:47-107` | 0<!--n:TableObject--> | P1 | แตกข้ามหน้า + ซ้ำ header แล้ว (B13, #535); **table ยังเป็นกริดเดียวต่อ band instance ไม่วนตามแถวข้อมูล**; PDF และ preview ทำตาม cell `verticalAlign`/borders/wordWrap แล้ว (#18, 2026-12-04 — wordWrap ที่ไม่ได้ตั้ง = ตัดบรรทัด; cell ใหม่จาก TableEditor ตั้ง `true`); ตัวแปลง FRX ยังไม่แปลง TableObject (`R/convert/frx/elements.ts:396-404`) แต่ไม่มี template ใช้ |
| Matrix / Crosstab | demo (+ Advanced Matrix) | 🟡 `R/engine/reportRenderer.ts:1013-1057`, `R/engine/pdf/crosstab.ts` | Matrix 0 · AdvMatrix 0<!--n:MatrixObject,AdvMatrixObject--> | P1 | มิติเดียวต่อแกน, ไม่มี nested header/subtotal |
| Subreport | demo | 🟡 `R/engine/reportRenderer.ts:1375-1500` | 0<!--n:SubreportObject--> | P1 | รายงานย่อยต่อ parent row จริงแล้ว (B14, #538) พร้อมแตกข้ามหน้า; จำกัดลึก 1 ชั้น, 5000 แถว, ต้องมี master/child key เดียว; ตัวแปลง FRX ยังไม่แปลง SubreportObject |
| Barcode (1D) | demo (~34 แบบ) | 🟡 `R/engine/pdf/barcode.ts:294-303` | 0<!--n:BarcodeObject--> | P2 | มีแค่ CODE128, EAN13, CODE39 |
| QR / 2D barcode | demo (QR, PDF417, DataMatrix, Aztec, MaxiCode) | 🟡 `R/engine/pdf/barcode.ts:372-376` | (รวมใน BarcodeObject) | P2 | error level L/M/Q/H แก้แล้ว (B12, #535); ยังไม่มี PDF417/DataMatrix. ตัวแปลง FRX ฝัง QR `[Report.QrLink]` (44 px มุมขวาบนของ reportHeader/pageHeader ที่ว่างเท่านั้น) และข้อความ `[Report.Revision]` ข้าง "Print On" ให้อัตโนมัติ — ไม่มีที่ว่างก็ข้ามพร้อมบันทึก info; ยังไม่ได้ฝัง QR ที่อยู่ใน BarcodeObject ของ FRX เดิม (ตัวแปลงทิ้ง BarcodeObject) และชื่อไฟล์ยังไม่พิมพ์ |
| Chart | .NET (MS Chart) | 🟡 `R/types/index.ts:37` | 0<!--n:MSChartObject--> | P1 | bar/line/pie/area เท่านั้น; ผูก data source ได้แล้ว (2026-12-04): `categoryField` + series ละ `valueField`/`aggregate` (sum/count/avg/min/max) คำนวณจากแถวใน scope (`R/engine/chartData.ts`), มี series editor + ข้อมูลคงที่ใน property panel; ยังไม่มี stacked/ชนิดเพิ่ม และตัวแปลง FRX MSChartObject |
| CheckBox | demo | 🟡 ตัวแปลงเท่านั้น `R/convert/frx/elements.ts` | 1<!--n:CheckBoxObject--> | P2 | ยังไม่มี element CheckBox; ตัวแปลงแปลง CheckBox ที่ `HideIfUnchecked="true"` เป็นข้อความ ✓ (IBM Plex Sans Thai — ฟอนต์เดียวที่มี U+2713) แสดงเมื่อ Expression จริง (Product_Category_Report); ไม่มี HideIfUnchecked → เตือน |
| Rich Text / HTML | .NET / demo | ❌ | Rich 0 · Html 0<!--n:RichObject,HtmlObject--> | P2 | |
| Cellular Text, ZipCode | demo / OS | ❌ | CellularText 0 · ZipCode 0<!--n:CellularTextObject,ZipCodeObject--> | Won't do | ไม่ใช้กับเอกสารไทย |
| Gauge, Map, Sparkline, SVG, Digital signature, Container | demo / .NET | ❌ | Gauge 0 · Map 0 · Sparkline 0 · SVG 0 · DigitalSignature 0 · Container 0<!--n:GaugeObject,MapObject,SparklineObject,SVGObject,DigitalSignatureObject,ContainerObject--> | P2 / Won't do | 0 ทุกตัวใน 56 template |

### 2.2 Bands & layout

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| Report title / summary, page header/footer | demo | ✅ `R/engine/reportRenderer.ts:297, 328-337, 591-636` | ReportTitle 24 · ReportSummary 51 · PageHeader 54 · PageFooter 56<!--n:ReportTitleBand,ReportSummaryBand,PageHeaderBand,PageFooterBand--> | — | อ่าน source แถวเดียว (ไม่ใช่ main) ผ่าน `{Src.Field}` ใน title/header/footer ได้ (`:1539-1543`) |
| Data band | demo | 🟡 `R/engine/reportRenderer.ts:273` | 56<!--n:DataBand--> | P2 | หลาย data band พิมพ์ต่อกันตามลำดับ band แล้ว (#557, แต่ละตัววน source ของตัวเอง); ยังไม่มี data band ซ้อนใน data band แบบ FR (master-detail ใช้ subreport ต่อแถวแทน); ทุก template FRX บน DEV มี data band ตัวเดียว |
| Data header / footer | demo | 🟡 | DataHeader 8 · DataFooter 0<!--n:DataHeaderBand,DataFooterBand--> | P2 | ตัวแปลงแมปเป็น groupHeader ที่ repeat ทุกหน้า และ `KeepWithData` → `keepTogether` (ไม่ทิ้งหัวตารางไว้ท้ายหน้าโดยไม่มีแถวตาม; 2026-12-04) — ทั้ง 8 template ตั้ง RepeatOnEveryPage + KeepWithData; template ที่แปลงไว้แล้วต้องแปลงใหม่ |
| Group header / footer | demo | ✅ `R/engine/reportRenderer.ts:201-232, 364-456` | GroupHeader 25 · GroupFooter 23<!--n:GroupHeaderBand,GroupFooterBand--> | — | แก้แล้ว (#536): `groupExpression` ที่ไม่ซ้ำกันแต่ละตัวคือหนึ่งชั้น (เรียงตามลำดับ band), header/footer พิมพ์ต่อ group ของชั้นตัวเอง, เงื่อนไขเป็นชื่อ field หรือสูตร `=…` ได้; **header/footer ที่ไม่มี expression นับเป็นชั้นนอกสุด** |
| Repeat group header on new page | demo | ✅ `R/engine/reportRenderer.ts:700-712` | 26<!--a:RepeatOnEveryPage--> | — | |
| Child band | demo | 🟡 | 3<!--n:ChildBand--> | P2 | ตัวแปลงแปลง ChildBand ใต้ GroupHeader เป็น group header ตัวถัดไปของกลุ่มเดียวกัน (พิมพ์หลัง parent ครั้งเดียวต่อกลุ่ม, PrintIfParentInvisible ทำงาน); ใต้ band อื่นยังเตือน; designer ไม่มี band type child |
| Column header / footer | demo | ❌ | ColumnHeader 23 · ColumnFooter 0<!--n:ColumnHeaderBand,ColumnFooterBand--> | P2 | multi-column มีแล้ว (B2) แต่ยังไม่มี band type นี้ (`R/types/index.ts:21-31`); ตัวแปลง map ColumnHeaderBand เป็น groupHeader ที่ repeat ทุกหน้า (`R/convert/frx/bands.ts:107-110`) จึงไม่หาย |
| Overlay (watermark band) | demo | ✅ `R/engine/pdf/index.ts:211-219` | 0<!--n:OverlayBand--> | — | วาดใน PDF + canvas + มี UI แล้ว (B3, #537) |
| Multi-column | demo | ✅ `R/engine/reportRenderer.ts:584-690, 740-820` | 0<!--a:Columns.Count--> | — | แก้แล้ว (B2, #535): data/detail/group band ไหลเป็นคอลัมน์, keepTogether/split ต่อคอลัมน์; band อื่นเต็มความกว้าง |
| Keep together | demo | 🟡 `R/engine/reportRenderer.ts:802-809, 895-903` | 1<!--a:KeepTogether--> | P2 | band: คุมได้แค่ band ถัดไป 1 ตัว; **group: เสร็จแล้ว** — `keepGroupTogether` บน group header ขึ้นหน้าใหม่ก่อน group ที่จะถูกตัดแต่ใส่หน้าเดียวได้ (เก็บเป็น `<Extra>`, FRX GroupHeader KeepTogether แปลงให้); ถ้า group ยาวเกินหนึ่งหน้าก็ตัดตามปกติ; designer มีสวิตช์ในพาเนลของ band (`R/lib/components/PropertyPanel/BandConditions.tsx`) |
| Start new page | demo | ✅ `R/engine/reportRenderer.ts:737, 834` | 3<!--a:StartNewPage--> | — | ตัวแปลง map group header เป็น `newPageBefore` แล้ว แต่ data band ยัง warning และทิ้ง (`R/convert/frx/bands.ts:121, 151`) → P1 ฝั่ง Interop |
| Can grow | demo | ✅ `R/engine/reportRenderer.ts:1279-1305` | 48<!--a:CanGrow--> | — | |
| Grow to bottom / Shift mode | demo | ✅ `R/engine/reportRenderer.ts` (`stretchToBottom`, `shiftsWith`) | GrowToBottom 32 · ShiftMode 5<!--a:GrowToBottom,ShiftMode--> | — | 2026-12-04: element `growToBottom` ยืดถึงขอบล่างของ band หลังรู้ความสูงสุดท้าย (แถวที่ช่องหนึ่งยืด ช่องอื่นสูงเท่ากัน เส้นกรอบไม่ขาด) และ `shiftMode` always/never/whenOverlapped; ตัวแปลง FRX แปลงทั้งคู่ (GrowToBottom 265 ช่องใน 32 template), designer มีสวิตช์/dropdown, golden `grow-to-bottom` และ `shift-mode`; template ที่แปลงไว้แล้วต้องแปลงใหม่ |
| Can shrink | demo | 🟡 `R/engine/reportRenderer.ts` | 1<!--a:CanShrink--> | P2 | text `canShrink` (ข้อความว่าง → ถูกถอด ไม่วาดอะไร) และ band `canShrink` (band หดเหลือถึง element ล่างสุดที่เหลือ, 0 ถ้าไม่เหลือ) เสร็จแล้ว; ตัวแปลง FRX CanShrink (band, TextObject) แปลงให้; designer มีสวิตช์ใน TextProperties/BandConditions. ที่ยังไม่ทำ: CanShrink บน element ชนิดอื่น และดัน element ข้างล่างขึ้นเมื่อตัวบนหด. **ShiftMode ตอนยืด เสร็จแล้ว** (2026-12-04): element มี `shiftMode` always/never/whenOverlapped (`R/engine/reportRenderer.ts` `shiftsWith`, เก็บเป็น `<Extra>`), ตัวแปลง FRX แปลง ShiftMode (5 template: Recipe_Card ×3, Deviation_by_Item, Vendor_Detail — 80 element), designer มี dropdown ในพาเนล, golden `shift-mode`; ส่วนที่ table/subreport ถูกตัดข้ามหน้ายังดันทุกตัวข้างล่างเหมือนเดิม |
| Can break (band แตกข้ามหน้า) | demo | 🟡 `R/engine/reportRenderer.ts:520-582` | 0<!--a:CanBreak--> | P2 | table และ subreport ต่อแถวแตกข้ามหน้าได้ที่ขอบแถว/ส่วน (`splitBand`); band ทั่วไปยังไม่ได้ |
| Print on bottom | demo | 🟡 `R/engine/reportRenderer.ts` | 2<!--a:PrintOnBottom--> | P2 | `printOnBottom` เฉพาะ report summary band (`reportFooter`) — ปักชิดล่างหน้าเหนือ page footer, ไม่พอก็ย้ายไปหน้าใหม่; ตัวแปลง FRX รับเฉพาะ ReportSummaryBand (band อื่น → info). ยังไม่ทำ PrintOnBottom บน band ชนิดอื่น (เช่น group footer) |
| Print-if / Visible expression (band) | demo | ✅ `R/engine/reportRenderer.ts:253-259, 421-433` | 20<!--a:VisibleExpression--> | P1 | engine ทำได้ ตัวแปลง FRX map VisibleExpression ของ band เป็น `expressions.visible` แล้ว (`R/convert/frx/bands.ts:49-59`, #533) designer ตั้งได้แล้วที่ช่อง Print if ในพาเนลของ band (`R/lib/components/PropertyPanel/BandConditions.tsx`; พิมพ์เองหรือเปิด expression editor) |
| Reset page number / StartOnOddPage | demo | ❌ | 0<!--a:ResetPageNumber--> | P2 | |
| Multiple design pages | demo | ✅ `R/lib/components/Designer/PageTabs.tsx` | — | — | ตัวแปลง FRX แปลงแค่หน้าแรก (เตือนเมื่อมี ReportPage > 1) |
| Page size, orientation, margins, ต่อหน้าคนละกระดาษ | demo | ✅ `R/engine/pdf/index.ts:202-209, 269-276` | — | — | |
| Mirror margins, duplex, unlimited height/width | demo | ❌ | MirrorMargins 0 · UnlimitedHeight 0<!--a:MirrorMargins,UnlimitedHeight--> | P2 | |

### 2.3 Data & parameters

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| Data source (json/api/database/host/dataset) | demo (XML/CSV/JSON); .NET + SQL drivers | ✅ `R/utils/dataRegistry.ts:61-86` | 56<!--d:TableDataSource--> | — | Carmen ดึงผ่าน backend ไม่ต่อ DB ตรง (ถูกต้องสำหรับ SaaS); มี source `role:"main"` และชนิด `dataset` (`datasetTemplateId`) แล้ว (`R/types/index.ts:279-300`) |
| Relations / master-detail | demo (New Relation) | 🟡 `R/engine/reportRenderer.ts:275-283, 369-399, 1391-1408` | 0<!--d:Relation--> | P1 | key field เดียว ชั้นเดียว ไม่มี Relation object (subreport ต่อแถวจาก B14 ก็ใช้ key เดียว) |
| Calculated column | demo | 🟡 `R/engine/reportRenderer.ts:941-965` | 0<!--a:Calculated--> | P2 | ไม่มี UI ให้แก้ variables |
| Parameters (ชนิด, default, options, required) | demo | 🟡 `R/engine/params.ts:9-46`, `R/lib/host.tsx:29-33` | 0<!--d:Parameter--> | P1 | engine รับแค่ string map (`[Param.X]`, `[BU.X]`); แท็บ Data แสดงชื่อ param จาก host แบบอ่านอย่างเดียว ไม่มี parameter editor — **ตัดออกโดยผู้ใช้ 2026-12-03**: parameter มาจาก Dialog XML ของ template ซึ่ง Dialog layout editor ของ backstage แก้ได้อยู่แล้ว (SubreportProperties มีตาราง name/value ส่ง param ลง child ซึ่งไม่ใช่ตัวนิยาม param) |
| Totals (Sum/Min/Max/Avg/Count + condition) | demo | ✅ `R/utils/formulaEngine.ts:518-575` | 40<!--d:Total--> | — | เป็นฟังก์ชัน inline ไม่ใช่ Total object; scope group/report/page; `Sum('={a}+{b}')` คิดต่อแถวได้; ไม่มี conditional total; ตัวแปลง FRX แปลง computed total แล้ว (`R/convert/frx/elements.ts:285-310`, #533) |
| Running total / count | demo | ✅ `R/utils/formulaEngine.ts:483-501` | — | — | |
| Filter / sort ต่อ band | demo | ✅ `R/engine/reportRenderer.ts:128-196` | Filter 0 · Sort 30<!--a:Filter,Sort--> | P1 | engine มี, sort ด้วยสูตร `=…` / `-=…` ได้ (#536); ตัวแปลง FRX map data-band Filter → `filterExpression` และ Sort → `sortExpressions` แล้ว (`R/convert/frx/bands.ts:60-76, 141-149`, #533); designer ตั้งได้แล้วในพาเนลของ band — Filter rows (เฉพาะ data band — engine กรอง/เรียงเฉพาะ data band แรก; detail band ไม่ถูกกรอง/เรียง) และ Sort list (field หรือ `=สูตร`, asc/desc, ย้ายขึ้น/ลง, ลบ, เพิ่ม; มี field suggestion จาก source ของ band) ที่ `R/lib/components/PropertyPanel/BandConditions.tsx` |
| Dialog form (หน้าถามเงื่อนไขก่อนรัน) | .NET | 🟡 host เป็นคนทำ `R/lib/host.tsx:29-33` | 0<!--n:DialogPage--> | — | backstage/micro-report สร้าง dialog เอง — ไม่จำเป็นต้องทำใน designer |
| System variables (Page, TotalPages, Row#, PageNofM, …) | demo | 🟡 `R/utils/formulaEngine.ts` (`rowNumberOf`), `R/engine/reportRenderer.ts` | — | P2 | มี PageNumber, TotalPages, RowIndex, **RowNumber** (นับใหม่ทุกกลุ่มชั้นในสุด = Row#) และ **AbsRowNumber** (= AbsRow#); ตัวแปลง FRX แปลง `[Row#]`/`[AbsRow#]` แล้ว (Slow_Moving_Report); PageN/PageNofM เป็นข้อความสำเร็จรูปใน tree ของกล่องแก้สูตร (`=Concat('Page ', PageNumber, ' of ', TotalPages)`) ไม่ใช่ตัวแปร; ยังไม่มี CopyName#, Hierarchy*, Page#/TotalPages# แบบ print-group; `[PageNumber]` ในข้อความธรรมดาพิมพ์ออกมาตรง ๆ (ต้องใช้ในสูตร `=`) |
| Hierarchy (tree) data band | OS | ❌ | 0<!--a:IdColumn--> | P2 | |

### 2.4 Expressions & formatting

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| ภาษา expression | OS: C#/VB เต็มรูป | 🟡 evaluator ของตัวเอง sandbox `R/utils/formulaEngine.ts` | — | — | ตั้งใจไม่รันโค้ด C# (ปลอดภัยกว่า); มี `??`, `&&`, `\|\|` และเทียบข้อความผ่าน `compareValues` |
| ฟังก์ชัน Text (Substring, Trim, Replace, Length, PadLeft…) | demo (Text) | 🟡 `R/utils/formulaEngine.ts:446-466` | 8<!--a:Text uses function call--> | P2 | มี Upper, Lower, Concat, Trim, Replace, Substring, Length, ToString (#533); ขาด PadLeft/PadRight, IndexOf, Contains, StartsWith, Split |
| ฟังก์ชัน Date (Year, Month, AddDays, DateDiff…) | demo (Date & Time) | ✅ `R/utils/formulaEngine.ts:463-545` | (รวมข้างบน) | — | แก้แล้ว (#539): `Now`, `Today`, `Date(y,m,d)`, `ToDate(text, mask?)`, `Year`/`Month`/`Day`/`Hour`/`Minute`/`Second`/`DayOfWeek`, `AddDays`/`AddMonths`/`AddYears`, `DateDiff`; วันที่ในฟังก์ชันข้อความพิมพ์เป็นข้อความวันที่; บวกลบ Date ด้วย `+`/`-` ได้ค่าว่าง (ใช้ AddDays/DateDiff แทน) |
| ฟังก์ชัน Math (Pow, Sqrt, Truncate, Max/Min สองค่า) | demo (Mathematical) | 🟡 Abs/Round/Ceil/Floor | — | P2 | |
| Conversion (ToInt, ToDecimal, ToWords, ThaiBahtText) | demo (Conversion) | 🟡 `R/utils/formulaEngine.ts:464-473` | — | P1 | มี `ToNumber` (ตัด comma, NaN → 0) และ `ToString` (#533); ไม่มี ToInt/ToDecimal (ตัวแปลง FRX แปลงเป็น `ToNumber`), ToWords, **ThaiBahtText** ซึ่งสำคัญกับเอกสารการเงินไทย |
| Program flow (IIf, Choose, Switch, IsNull) | demo | 🟡 If/IIf, `??` | — | P2 | |
| Number format (#,##0.00) | demo (Format…) | ✅ `R/utils/formulaEngine.ts` `formatNumberSection` | 47<!--a:Format=Number--> | — | mask แบบ `pos;neg;zero` ใช้ได้แล้ว เช่น `#,##0.00;(#,##0.00)` พิมพ์ (5.00) (#533); `%`, ข้อความรอบตัวเลข (`฿#,##0.00`, `#,##0.00 บาท`) และ `0` นำหน้าใช้ได้แล้ว (P1 #14); ตัวคั่นหลัก/ทศนิยมใช้ `,` `.` เสมอ |
| Date format | demo | ✅ `R/utils/formulaEngine.ts:658-710` | 56<!--a:Format=Date--> | — | แก้แล้ว (#539): token `yyyy yy bbbb bb` (พ.ศ.) `MMMM MMM MM M dddd ddd dd d HH H hh h mm ss tt`, ป้าย `[th]`/`[en]` เลือกภาษาชื่อเดือน/วัน/AM-PM, ข้อความในเครื่องหมาย `'…'`; วันที่เกินช่วงถูกปฏิเสธ |
| Currency / percent / time / custom format | demo | 🟡 `R/convert/frx/elements.ts` | Format=Currency 0 · Format=Percent 0 · Format=Time 0 · Format=Custom 0<!--a:Format=Currency,Format=Percent,Format=Time,Format=Custom--> | P2 | ตัวแปลงแปลง Currency/Percent (th-TH หรือตาม symbol/pattern) และ Custom (mask ตรง ๆ หรือ date mask) แล้ว (P1 #14); Time ยังไม่แปลง; 0 จาก 56 template ใช้ |
| Format dialog | demo | ❌ | n/a | P2 | |
| Conditional highlight | demo (Highlight) | ✅ `R/engine/reportRenderer.ts:970-1008, 1367` | 2<!--a:Highlight (conditional style)--> | — | แก้แล้ว (B1, #535): สีพื้น + สี/ตัวหนา/เอน/ขีดเส้นใต้; `borders` รายด้านวาดแล้ว + ตั้งได้ใน panel ของเงื่อนไข (#18, 2026-12-04); ตัวแปลง FRX แปลง Highlight เป็น property expression ของ `font.color`/`font.bold` (`R/convert/frx/elements.ts:118-155`, #533) — สีพื้นของ Highlight ยังไม่แปลง |
| Visible expression (element) | demo | ✅ `R/engine/reportRenderer.ts:1220-1248, 1366` | 20<!--a:VisibleExpression--> | — | ตัวแปลง FRX map แล้ว (`R/convert/frx/elements.ts:95-106, 177`, #533; ติดธง "check it") |
| Styles (named) | demo (Styles…) | 🟡 `R/engine/xml/parse.ts:441, 464-468` | 0<!--a:Styles collection--> | P2 | เก็บได้แต่ไม่ apply และไม่มี editor |
| Fonts | demo | ✅ `R/engine/fontFamilies.ts:24-34` | n/a | — | แก้แล้ว (B4, #537): 9 family + glyph fallback |
| Thai wrap / สระลอย | — | ✅ `R/engine/pdf/text.ts:27-98`, `R/engine/pdf/thai.ts` | — | — | จุดแข็งของ Carmen |
| Line spacing, text trimming, angle | demo | 🟡 `R/engine/pdf/text.ts:17, 184` | ParagraphFormat.LineSpacing 0 · Angle 0<!--a:ParagraphFormat.LineSpacing,Angle--> | P2 | หมุนทั้ง element ได้ (B8) แต่ไม่มี angle ต่อข้อความ; line height ตายตัว 1.15; ไม่มี trimming |
| Script events (BeforePrint, AfterData…) | OS (C#) | ❌ | 1<!--a:ScriptText (C# script)--> | Won't do | รันโค้ดผู้ใช้บน server = ความเสี่ยง; ให้ expression ครอบงานที่ script เคยทำ |

### 2.5 Export & output

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| PDF | .NET (OS = plugin) | ✅ `R/engine/pdf/index.ts:238` (`renderPdf`), `:221` (`paintBands`) | n/a | — | รวม B1–B13 แล้ว (columns, overlay, rotation ฯลฯ) |
| PDF bookmarks / hyperlink / password / PDF/A | .NET | ❌ | n/a | P2 | |
| Excel (XLSX) ตรงตาม layout | .NET | ✅ `R/utils/exportGrid.ts` (`pagesToLayoutGrid`, `pagesToDataTable`), `R/lib/export/writeWorkbook.ts` | n/a | — | Designer/Viewer มี 2 แบบ: ตาม layout (คอลัมน์จากขอบ element, merge, style, ตัวเลขเป็นตัวเลข) และเฉพาะข้อมูล (หัวคอลัมน์จาก band ที่ตรงคอลัมน์ที่สุด) + ชีตข้อมูลดิบต่อ data source; **server ส่งออก Excel ได้แล้ว (2026-12-04)** — micro-report #124 (`POST /api/:buCode/report/export-excel`, template list v2, ต้องมีสิทธิ์ allow_run), gateway #1150, carmen-frontend #797 (ปุ่ม "ส่งออก Excel"), CLI `--format xlsx` (backstage #560); อยู่บน DEV ยังไม่ขึ้น prod; template FRX ยังไม่มี Excel |
| CSV | .NET | ✅ `R/utils/exportGrid.ts` (`dataTableToCsv`) | n/a | — | แถวข้อมูลของ data band, UTF-8 BOM, CRLF, กันสูตร (`=`,`+`,`-`,`@`); Designer/Viewer เท่านั้น **server/CLI ยังไม่มี CSV** |
| Word (DOCX/RTF) | .NET | ❌ | n/a | P2 | |
| HTML, image (PNG หลายหน้า), XML, ODS/ODT, PPTX, text… | OS/.NET | 🟡 PNG หน้าแรกเท่านั้น `useFileActions.ts:235-256` | n/a | P2 | |
| Print (ถาด, duplex, จำนวนชุด) | .NET | 🟡 print ผ่าน PDF iframe | n/a | P2 | |
| Email / FTP / cloud | .NET | ❌ | n/a | Won't do | ระบบหลักส่ง email เองอยู่แล้ว |
| Node CLI render (server-side) | — | ✅ `R/cli/report-render.ts:8, 43, 308` | n/a | — | PDF และ Excel (`--format xlsx`, #560); รับ `--params`, `--locale`, `--tz`, `--now`, `--fonts` และจำกัดการดึงรูป; `data.json` ใส่ `__subreports` เพื่อส่ง template ลูกได้ (#538) |
| Prepared report (FPX) | OS | ❌ | n/a | Won't do | |

### 2.6 Designer UX

| Feature | FastReport (demo) | Carmen | Priority | Note |
|---|---|---|---|---|
| Undo/redo, copy/paste | ✅ | ✅ `R/store/designerState.ts:687, 696, 737, 755` | — | |
| Cut, select all, nudge ด้วยลูกศร | ✅ | ✅ `R/lib/components/Designer/Designer.tsx` (keydown), `R/store/designerState.ts` (`cutSelected`, `selectAllOnPage`, `nudgeSelected`, `deleteSelected`) | — | แก้แล้ว: Ctrl/⌘+X, Ctrl/⌘+A (ทุก element ในหน้าที่เปิด), ลูกศร 1px / Shift 10px / ตาม grid เมื่อ snap; กดรัวนับเป็น undo ครั้งเดียว; Delete หลายตัว undo ครั้งเดียว (เดิมทีละตัว); ไม่ทำงานในช่องกรอก, dialog, preview; ยังไม่มีหน้ารวม shortcut |
| Group / ungroup elements | ✅ | ❌ | P2 | |
| Align / distribute / same size | ✅ | 🟡 `R/store/designerState.ts:817` | P2 | มี align ซ้าย/กลาง/ขวา/บน/ล่าง + distribute H/V; ไม่มี same-size, size-to-grid |
| Grid, snap, guides, rulers, zoom | ✅ | ✅ `R/lib/hooks/useDragEngine.ts:19-21, 396` | — | |
| Report tree / layer panel | ✅ | ✅ `R/lib/components/LayerPanel/LayerPanel.tsx` | — | |
| Property grid + search + events | ✅ | 🟡 ไม่มี events (ไม่มี script) | — | |
| Format painter | ✅ | ❌ | P2 | |
| Expression editor (รายการฟังก์ชัน + ตรวจ syntax) | ✅ (Functions tree) | ✅ `R/lib/components/PropertyPanel/TextEditorDialog.tsx`, `R/utils/formulaCatalog.ts` | — | แก้แล้ว: รายการแทรกเป็น tree พับ/กางได้แบบ FastReport (ข้อมูล → source → field, Parameters, Business unit, ตัวแปรระบบ, ฟังก์ชัน → หมวด) ค้นหาแล้วกางเฉพาะที่ตรง; dialog แก้ข้อความมีกลุ่ม Functions แยกตามหมวด (42 ฟังก์ชัน/ตัวระบุ), กดแทรกตรงตำแหน่ง caret, แผงช่วยเหลือ TH/EN (คำอธิบาย + ตัวอย่าง) และบรรทัดแจ้งปัญหาสดจาก `validateExpressionText`; catalog มี drift guard ใน `bun run check:report-engine`; **dialog ไม่ตรวจชื่อ field** (แท็บ Check ยังรายงาน unknownField) |
| Validate report (Messages panel) | ✅ | ✅ `R/utils/validateReport.ts`, `R/lib/components/ValidatePanel/ValidatePanel.tsx`, `R/utils/attachReviewNotes.ts` | — | แท็บ dock "ตรวจสอบ / Check" มี badge: error/warning จากการตรวจแบบ static (syntax, unknownFunction, unknownField, unknownParam, unknownName) + กลุ่ม Converter notes จาก `report.reviewNotes` (ติ๊ก "ตรวจแล้ว" ได้) + ปุ่ม Attach notes จาก FRX ต้นฉบับ (host `loadFrxSourceOptions`/`loadFrxSource`) สำหรับ template ที่แปลงไว้ก่อนหน้า; ตรวจ 56 template บน DEV ไม่มี syntax/unknownFunction ผิดพลาด, พบ `unknownField` จริง 10 จุดใน EOP_Adjustment_Report (`LocationName` ใน groupExpression ที่ main source ไม่ประกาศ) |
| Data wizard / new-report wizard | ✅ | ❌ | P2 | |
| Parameter / variable / style editor | ✅ | ❌ `R/lib/components/PropertyPanel/DataSourcePanel.tsx:239` | P1 | ไปคู่กับ 2.3 Parameters; ส่วน parameter ตัดออกโดยผู้ใช้ 2026-12-03 (แก้ผ่าน Dialog XML) แต่ variable/style editor ยังไม่มี จึงยัง ❌; แท็บ Data แสดง param แบบอ่านอย่างเดียว |
| Hotkeys dialog, ภาษา UI | ✅ (29 ภาษา) | 🟡 th/en | — | |
| Open XML template จาก UI | ✅ | 🟡 `useFileActions.ts:4`, `Ribbon.tsx:370` รับแค่ .json | P2 | File > Open ของ designer รับ `.json`/`.rpt.json`; หน้า host นำเข้า/แปลง XML เอง (`src/plugins/reporting/pages/reportTemplates/ReportTemplateImportDialog.tsx`) |

### 2.7 Preview / Viewer

| Feature | FastReport | Carmen | Priority | Note |
|---|---|---|---|---|
| Preview ใน designer | demo (แท็บ Preview แสดงผลว่างใน demo วันที่ตรวจ) | ✅ `R/lib/components/Canvas/Canvas.tsx:96-131` | — | preview วาด overlay (#537), band หลายคอลัมน์ (#535) และ subreport (#538) แล้ว |
| Zoom / fit width | ✅ | ✅ `R/lib/CarmenReportViewer.tsx:30-45` | — | Viewer toolbar มีปุ่ม PDF, Print, Excel อยู่แล้ว |
| Parameter ใน Viewer | ✅ | ✅ `R/lib/CarmenReportViewer.tsx` (`parameters` prop) | — | แก้แล้ว: prop `parameters` ส่งเป็น `previewParameters` ของ host, เทียบตามค่า (object literal ใหม่ทุก render ไม่ re-paginate); ยังไม่มีหน้าไหนในระบบเรียก Viewer |
| Page navigation (หน้าถัดไป/ไปหน้า) | ✅ | ✅ `R/lib/components/Canvas/PageNavigator.tsx` | — | แก้แล้ว: ⏮ ◀ [n] / M ▶ ⏭ ใน Viewer toolbar และ preview ของ designer; หน้าปัจจุบันตามการเลื่อน (หน้าสั้นสุดท้ายนับเมื่อเลื่อนถึงล่างสุด), กระโดดวัดตำแหน่งจาก DOM จึงถูกทุก zoom; ซ่อนเมื่อมีหน้าเดียว |
| Search ใน preview | ยืนยันไม่ได้ | ❌ | P2 | |
| Outline / bookmarks / thumbnails | OS | ❌ | P2 | |
| Hyperlink / drill-down / interactive sort | OS | ❌ | P2 | |

### 2.8 Interop / FRX

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| แปลง FRX → Carmen | — | ✅ `R/convert/frx/convertFrx.ts:119` | 56/56<!--sample--> | — | ทางเดียว, หน้าแรกเท่านั้น; ใช้จริงในหน้า host: Duplicate dialog (`src/plugins/reporting/pages/reportTemplates/DuplicateTemplateDialog.tsx:13, 80`) และ bulk convert (`src/plugins/reporting/utils/reportTemplateBulkConvert.ts:72`) |
| Objects ที่แปลงได้ | — | 🟡 Text, Picture, Line, Shape (`R/convert/frx/elements.ts:396-404`) | ดู 2.1 | P2 | Table, Barcode, Matrix, Subreport, CheckBox และ object อื่นทุกตัวตกที่ default → "not converted"; จาก 56 template ใช้แค่ CheckBox 1 ตัว (เดิม P0 #3) |
| C# expression | — | 🟡 `R/convert/frx/csharp.ts:1-34, 254-272` | ดู `issues` ใน tally.json | P2 | แปลงแล้ว (#533): `.ToLower/.ToUpper/.Trim/.ToString/.Replace/.Substring/.Length`, `ToDouble/ToDecimal/ToSingle/ToInt32/ToInt64` (→ number), `Format("{0:mask}")`/`String.Format`; mask วันที่ใน `ToString("…")`/`Format` อ่านแบบ th-TH (#539); ยังไม่รับ method อื่น, cast, char literal, `Convert.ToDateTime`, date method (`.AddDays`, `.Year`, `DateTime.Now`) — ข้อความที่แปลงไม่ได้เก็บดิบพร้อม warning |
| Format (Currency/Percent/Custom) | — | 🟡 แปลงแค่ Number (+ NegativePattern 0 → mask `(n)`), Date `R/convert/frx/elements.ts:49-75`, `R/convert/frx/csharp.ts:60` | ดู 2.4 | P1 | Date แปลง .NET spec เป็น mask แบบ th-TH แล้ว (`yyyy` → `bbbb`, ชื่อเดือน/วันไทย, #539); spec ที่แปลงไม่ได้ตกเป็น `dd/MM/bbbb` พร้อม info |
| Band VisibleExpression / Filter / StartNewPage | — | 🟡 `R/convert/frx/bands.ts:49-62, 121, 151-154` | ดู 2.2 | P1 | VisibleExpression และ data-band Filter แปลงแล้ว (#533), group StartNewPage → `newPageBefore`; ที่ยังเปิด: data-band StartNewPage (warning แล้วทิ้ง; 0 จาก 56 template ใช้ → P2), CanBreak, RowCount; KeepTogether (GroupHeader), CanShrink, PrintOnBottom (ReportSummaryBand) แปลงแล้ว |
| Highlight, computed total, NegativePattern | — | ✅ `R/convert/frx/elements.ts:118-155, 285-310` | ดู 2.4 | — | แปลงแล้ว (#533): Highlight → property expression ของ `font.color`/`font.bold` (ไม่แปลงสีพื้น), computed total, NegativePattern |
| Import Crystal / SSRS / DevExpress | .NET | ❌ | n/a | Won't do | |

---

## 3. รายการช่องว่างเรียงลำดับ (roadmap)

ลำดับในแต่ละระดับเรียงจากผลกระทบต่อผู้ใช้ — ข้อที่มี **(FRX)** ดูจำนวน template ในคอลัมน์ FRX ของหัวข้อ 2 (56 template บน DEV)

**ปิดแล้ว (ตัดออกจากรายการ):** P0 รอบ 2026-12-02 #1 ฟังก์ชัน Date + พ.ศ./ชื่อเดือนไทย (#539) และ #2 Group หลายชั้น (#536) — ยังตรวจแค่ golden/unit test ไม่ได้ลองบนเบราว์เซอร์หรือพิมพ์จริง · P0 เดิม #1 B1–B14 (#535, #537, #538) · P1 เดิม #18 ตัวแปลง C# method call/Convert.*/string.Format/ToString (#533, เหลือเฉพาะ method อื่น/cast/Convert.ToDateTime) · ครึ่ง "ฟังก์ชัน Text" ของ P0 เดิม #2 (#533)
**งาน deploy (สถานะ 2026-12-04):** micro-report vendor `report-render` ล่าสุดจาก `carmen-backstage@475cc56a` (#126, ขึ้น DEV แล้ว) — ยังไม่มีการปัดเศษแบบ .NET Framework; ทุกครั้งที่ engine เปลี่ยนต้อง `bun run build:report-render` แล้ว vendor ใหม่ · backstage บน DEV: `deploy-dev.yml` ที่ `475cc56a` · prod (`vercel`) อยู่ที่ #557

### P0 — ทำก่อน
ว่าง — #3 (ตัวแปลง FRX Table/Barcode/Matrix) ลดเป็น P2 เมื่อ 2026-12-03 หลังนับได้ 0 จาก 56 template (ผู้ใช้ตัดสินข้าม); ยกกลับขึ้นมาเมื่อพบ template ที่ใช้ เช่นบน prod หรือ .frx จากลูกค้า

### P1 — ถัดไป
| # | งาน | สถานะ / ขอบเขตที่เหลือ |
|---|---|---|
| 4 | Expression editor + Validate report | **เสร็จ** — Validate (#547); function list + help + ตรวจสดใน `TextEditorDialog` (PR นี้) |
| 5 | UI ตั้ง filter/sort/visible/keep-together/print-if ของ band | **เสร็จ** — `R/lib/components/PropertyPanel/BandConditions.tsx` (Print if, Filter rows, Sort list, Keep together; แถวใน band list คลิกเลือก band ที่ไม่มี element ได้; แก้ band ในพาเนล undo ได้ผ่าน `editBand`). **Parameter editor ตัดออก** (ผู้ใช้ตัดสิน 2026-12-03: parameter มาจาก Dialog XML ที่ backstage แก้ได้อยู่แล้ว). CanShrink/PrintOnBottom/keep group together เสร็จแล้ว (#15); Keep together ของ band ยังคุมได้แค่ band ถัดไป 1 ตัว |
| 6 | หลาย data band ต่อหน้า + Child band (FRX) | **เสร็จ** — data band ทุกตัวพิมพ์ต่อกันตามลำดับ band แต่ละตัววน source ของตัวเอง; group header เป็นของ data band ตัวถัดลงไป, group footer/detail เป็นของ data band ตัวก่อนหน้า (มี data band ตัวเดียว = ทุกอย่างเป็นของมันเหมือนเดิม); allData/RowNumber/AbsRowNumber นับในชุดของตัวเอง, report footer ยังเห็นแถวของ data band แรก; data band ที่ผูก source ที่ไม่มีใน template ไม่นับ (`R/engine/reportRenderer.ts` `dataSectionsOf`); designer เลือก dataset เป็น source ของ data band ได้และวาง data band ใหม่ไว้ใต้ชุดเดิม; ตัวแปลง FRX เลิกเตือน DataBand ตัวที่สอง. ยังไม่ทำ: Excel/CSV แบบ data-only หาคอลัมน์จาก data band แรก แถวของ data band อื่นถูกจัดลงคอลัมน์เหล่านั้น (`R/utils/exportGrid.ts` `pagesToDataTable`). `renderReportProgressive` ลบทิ้งแล้ว (2026-12-04: ไม่มีใครเรียก); golden `multi-data-band` คุมลำดับ band, AbsRowNumber ต่อ band, group header/footer เป็นของ data band แรก และ report footer รวมเฉพาะ data band แรก. Child band **เสร็จฝั่งตัวแปลง** (`R/convert/frx/bands.ts` `childBands`) |
| 7 | ThaiBahtText + Conversion functions | **ย้ายเป็น P2** (2026-12-04) — มี `ToNumber`/`ToString` แล้ว; ThaiBahtText ไม่จำเป็นสำหรับ FRX: PO ทั้ง 2 ตัวอ่าน field `BahtText` จาก backend |
| 8 | Viewer page navigation + ส่ง parameter ให้ Viewer | **เสร็จ** — `PageNavigator` ใน Viewer และ preview ของ designer; Viewer prop `parameters` |
| 9 | Excel ตาม layout + CSV | **เสร็จ** — Excel ตาม layout, Excel เฉพาะข้อมูล, CSV ใน Designer/Viewer; server ส่งออก Excel แล้ว 2026-12-04 (micro-report #124, gateway #1150, carmen-frontend #797, CLI `--format xlsx` #560) อยู่บน DEV ยังไม่ขึ้น prod; template FRX ยังไม่มี Excel; CSV จาก server ยังไม่มี |
| 10 | Cut / select all / nudge ด้วยลูกศร | **เสร็จ** — Ctrl/⌘+X, Ctrl/⌘+A, ลูกศร/Shift+ลูกศร, Delete หลายตัว undo ครั้งเดียว |
| 11 | ตัวแปลง FRX: data-band StartNewPage (+ KeepTogether, CanBreak) | **ย้ายเป็น P2** (2026-12-03) — 0 จาก 56 template ใช้ data-band StartNewPage; VisibleExpression/Filter แปลงแล้ว (#533), GroupHeader KeepTogether แปลงแล้ว |
| 12 | Chart ผูก data source + series editor (FRX) | **เสร็จ** (2026-12-04) — chart ผูกกับแถวใน scope ของ element (group footer = แถวของกลุ่มนั้น, ที่อื่น = ทั้งชุด): `categoryField` ให้ค่าไม่ซ้ำตามลำดับที่เจอเป็นหมวดหมู่, series ละ `valueField` + `aggregate` sum/count/avg/min/max ความหมายตรงกับฟังก์ชัน Sum/Avg/Min/Max/Count ของสูตร (`R/engine/chartData.ts`, `R/engine/reportRenderer.ts`); property panel มี series editor + ข้อมูลคงที่. ยังไม่ทำ: source อื่น, stacked/ชนิดกราฟเพิ่ม, ตัวแปลง FRX MSChartObject; การพิมพ์จาก server ต้องรอ vendor report-render อัปเดต |
| 13 | CheckBox element (FRX) | **ทำบางส่วน** — ตัวแปลง: CheckBox + HideIfUnchecked → ข้อความ ✓ ที่ visible ตาม Expression (1 ใน 56 template); element CheckBox จริง (กล่องว่างตอนไม่ติ๊ก) → P2. ปิดพร้อมกัน: **HideZeros** → text `hideZeros` (เก็บเป็น `<Extra>`; Credit_Note 3 ช่อง) และ **script bool flag** (`public bool X;` + กำหนดค่าครั้งเดียวที่ไม่อยู่ใต้เงื่อนไข → แทนในสูตร; Stock_Card_Detailed `IsAvg` 4 จุด) |
| 14 | Number format: percent, currency ตาม locale; Currency/Percent/Custom ในตัวแปลง (FRX) | **เสร็จ** — mask ของ `Format()` แบบ .NET: `%` คูณ 100 (`0.0%`), ข้อความรอบตัวเลขพิมพ์ตามนั้น (`฿#,##0.00`, `#,##0.00 บาท`, ข้อความในเครื่องหมายคำพูด/`\x` เป็นตัวอักษรเสมอ), `0` นำหน้าเติมศูนย์, `#` หลังจุดเป็นทศนิยมที่ไม่บังคับ, ค่าติดลบใส่ `-` หน้าทั้งก้อน (`-฿5.00`; เดิม `$-5.00`) (`R/utils/formulaEngine.ts` `formatNumberSection`); format ของ table cell ใช้ตัวเดียวกัน; ตัวแปลง FRX: Currency/Percent ตาม th-TH เมื่อ UseLocale (฿n/-฿n, n%/-n%) หรือตาม CurrencySymbol/PositivePattern/NegativePattern, Custom ส่ง mask ตรง ๆ หรือเป็น date mask (0 จาก 56 template ใช้ — ทุกตัวเป็น Number/Date); Excel data-only อ่าน `฿1,234.50`/`1,234.50 บาท`/`12.5 %` เป็นตัวเลข. ยังไม่ทำ: สัญลักษณ์เปอร์เซ็นต์อื่นนอกจาก `%`, ตัวคั่นหลัก/ทศนิยมตาม locale (ใช้ `,` `.` เสมอ), PDF ยังไม่ใช้ `format` ของ table cell |
| 15 | Print on bottom, Can shrink, Keep group together | **เสร็จ** — engine (`R/engine/reportRenderer.ts`, `R/types/index.ts`) + ตัวแปลง FRX + สวิตช์ใน designer; เก็บเป็น `<Extra>` จึงไม่มีลำดับ deploy กับ micro-report (report-render เก่าเมิน key เหล่านี้) แต่ **ต้อง rebuild/vendor `report-render` ใน micro-report** ก่อนพิมพ์ฝั่งเซิร์ฟเวอร์จะได้พฤติกรรมนี้ และ template ที่แปลงไว้บน DEV แล้วต้องแปลงใหม่หรือแก้ใน designer. ยังไม่ทำ: PrintOnBottom บน band อื่นนอกจาก report summary, CanShrink บน element ที่ไม่ใช่ text, ShiftMode ตอนหด (ShiftMode ตอนยืดเสร็จ 2026-12-04) |
| 16 | Master-detail หลาย key / หลายชั้น (FRX) | **ย้ายเป็น P2** (2026-12-04: Relation 0 · Subreport 0 จาก 56 template) — subreport ต่อแถวใช้ key เดียวได้แล้ว (#538); เหลือหลาย key/หลายชั้น |
| 17 | Crosstab หลายมิติ + subtotal (FRX) | **ย้ายเป็น P2** (2026-12-04: Matrix 0 · AdvMatrix 0 จาก 56 template) |
| 18 | ช่องว่างใน PDF ที่ยังเหลือหลัง B1–B14 | **เสร็จ** (2026-12-04; เดิมผู้ใช้ตัดสินข้ามเมื่อ 2026-12-03 แล้วกลับมาทำ) — table cell `verticalAlign`/borders/wordWrap ใน PDF + preview + panel (`R/engine/pdf/table.ts` `drawTable`, `R/lib/components/Elements/TableContent.tsx`), conditional format `borders` รายด้าน (`applyConditionalFormatting` + panel), golden `cell-style`. **subreport ซ้อนชั้นที่ 2 ย้ายไป P2** (ต้องให้ host ส่ง source ชั้นหลาน; 0 จาก 56 template ใช้ Subreport); ต้อง vendor `report-render` ใหม่ให้ micro-report |
| 19 | ตัวแปลง C#: date method (FRX) | **ย้ายเป็น P2** (ผู้ใช้เห็นชอบ 2026-12-03: 0 จาก 56 template ใช้) — `Convert.ToDateTime` → `ToDate`, `.AddDays/.AddMonths/.AddYears` → `AddDays/…`, `.Year/.Month/.Day` → `Year()/…`, `DateTime.Now/Today` → `Now()/Today()` ใน `R/convert/frx/csharp.ts`; ปลายทางมีครบตั้งแต่ #539 |
| 20 | ตัวแปลง FRX: AutoShrink + Total ที่กลายเป็น Count (FRX: 9 / 5) | **เสร็จ** — Total แบบ `[x] != "" ? 1 : 0` แปลงเป็น `Sum('=If(({x} ?? "") != "", 1, 0)')` (#544); AutoShrink=FontSize → text `autoShrink` + `autoShrinkMinSize` ย่อตอนวาดทั้ง PDF (`R/engine/pdf/text.ts` `fitFontSize`) และ preview — ข้อความตัดบรรทัดที่มีคำยาวเกินกล่องยังถูกหักกลางคำแทนการย่อ; template ที่แปลงไปแล้วต้องแปลงใหม่ |
| 21 | ตัวแปลง FRX: TextRenderType HtmlTags (FRX: 3) | **เสร็จ** — `<br>` → ขึ้นบรรทัดใหม่, `<b>/<i>/<u>` ถอดออก (info: ตัวหนาบางส่วนหาย — designer ไม่มี rich text ในช่องเดียว), `.Replace("&", "&amp;")` ที่ template ใส่ไว้ escape ก็ถอดด้วย, แท็กอื่นเตือน (`R/convert/frx/htmlTags.ts`) |

ลำดับที่แนะนำตอนนี้ (2026-12-04): P1 ว่าง — งานถัดไปคือ vendor `report-render` ให้ micro-report, deploy DEV และตรวจในเบราว์เซอร์ของที่ค้าง (ดูข้อ 2 ใน "สิ่งที่ยังขาดมากที่สุด") แล้ววัด template บน prod เพื่อหา gap ใหม่; ที่เหลือ: CSV จาก server (ถ้าลูกค้าต้องการ; Excel จาก server เสร็จแล้ว 2026-12-04) (ThaiBahtText ไม่ต้องทำสำหรับ FRX: PO ทั้ง 2 ตัวอ่าน field `BahtText` จาก backend; ทุก template มี data band ตัวเดียว) (ตัวแปลง C# date method และ FRX data-band StartNewPage ย้ายไป P2 เพราะ 0 จาก 56 template ใช้)

### P2 — เมื่อมีเวลา
ThaiBahtText (เดิม P1 #7), Master-detail หลาย key/หลายชั้น (เดิม P1 #16), Crosstab หลายมิติ + subtotal (เดิม P1 #17), ตัวแปลง FRX Table/Barcode/Matrix/Subreport (0 จาก 56 template — เดิม P0 #3), Subreport ซ้อนชั้นที่ 2 (เดิมส่วนหนึ่งของ P1 #18), ตัวแปลง C# date method (เดิม P1 #19), FRX data-band StartNewPage (เดิม P1 #11), PrintOnBottom บน band อื่น/CanShrink บน element อื่น/ShiftMode ตอนหด, Shapes เพิ่ม (ellipse, polygon), หัวลูกศรของ Line, SVG/WebP-alpha ใน Picture, barcode symbology อื่น + PDF417/DataMatrix, Rich text/HTML, Column header/footer, Can break ของ band ทั่วไป, Reset page number, Mirror margins/duplex, Calculated column UI, Hierarchy band, System variables ที่เหลือ, Text functions ที่เหลือ (PadLeft, IndexOf, Contains, …), Math/Program-flow functions ที่เหลือ, Format dialog, Named styles, Line spacing/trimming, PDF bookmarks/hyperlink/password, Word/HTML/PNG หลายหน้า, Print options, Group/ungroup, same-size, Format painter, Wizards, Open XML จาก UI, Search/outline/thumbnails/drill-down ใน Viewer, Gauge/Map/Sparkline/SVG/Signature (ดูคอลัมน์ FRX ก่อน)

## 4. Won't do

| Feature | เหตุผล |
|---|---|
| Script C#/VB (event BeforePrint ฯลฯ) | รันโค้ดผู้ใช้บน server เป็นความเสี่ยงด้านความปลอดภัย; ขยาย expression ให้ครอบงานแทน |
| Email / FTP / cloud export | ระบบหลักของ Carmen ส่งเอกสารเองอยู่แล้ว |
| Prepared report (FPX), import Crystal/SSRS/DevExpress | ไม่มีผู้ใช้ Carmen ที่ต้องการ |
| Cellular Text, ZipCode | รูปแบบเอกสารเฉพาะต่างประเทศ |
| Dialog form ใน designer | host (backstage/micro-report) สร้าง dialog เงื่อนไขเองแล้ว |

## 5. ภาคผนวก — วิธีทำและข้อจำกัด

**แหล่งข้อมูล**
- Carmen: อ่านโค้ด `src/plugins/reporting/carmenReportDesigner` ณ commit `20ec8a4f` ครั้งแรก ตรวจซ้ำทุกแถว + path เทียบ main `851bc9c3` เมื่อ 2026-12-02 (หลัง #533, #535, #537, #538) — ตรวจซ้ำครบทั้ง B1–B14; และเทียบ main `123f4f68` เมื่อ 2026-12-03 เฉพาะแถวที่ #536/#539 แตะ (group, filter/sort, ฟังก์ชันและ format วันที่, ตัวแปลง Date/C#); แถวที่เป็นของ designer UX/Viewer/Export อ้างจากการอ่านโค้ดและ grep ไม่ได้รันบน UI
- FastReport demo: https://demo.fast-report.com/net-core/designer อ่าน DOM ของ designer (อยู่ใน iframe same-origin) วันที่ 2026-12-02 — แท็บ Preview แสดงผลว่าง จึงยืนยันฟีเจอร์ viewer จาก demo ไม่ได้
- FastReport docs: https://fastreports.github.io/FastReport.Documentation/ (หน้า COMPARISON, Bands, ReportObjects, Script, Totals, Exporting) — เว็บ fastreport.com ขึ้นหน้า parked domain ใช้ไม่ได้ ฟีเจอร์เฉพาะ .NET จึงอ้างจากตาราง COMPARISON เท่านั้น; รายชื่อฟังก์ชันย่อยแต่ละหมวดยืนยันจากเอกสารไม่ได้

**คอลัมน์ FRX (วัดแล้วจาก DEV, prod ยังไม่วัด)** — รอบ 2026-12-03 ใช้ snapshot `reports-backup/report-templates/dev` แทนการ `--fetch`: คัดไฟล์ `*.content.xml` ที่ขึ้นต้นด้วย `<Report ` ไปเป็น `<id>.frx` ในโฟลเดอร์นอก repo แล้วรัน `--tally` และ `--fill` วิธีดึงตรงจาก DEV:

**คำเตือน "Check it" ของตัวแปลง (2026-12-04)** — การแปลง C# ที่ให้ผลต่างจาก C# ไม่ได้บันทึกเป็น info แทน warning จึงไม่ขึ้นเป็น review note ในแท็บ ตรวจสอบ/Check — parser ใน `R/convert/frx/csharp.ts` ติดตามชนิด (ข้อความ/ตัวเลข/boolean) ของแต่ละส่วน: field ต้อง coalesce แล้ว (`?? ''`/`?? 0`; วันที่และ field ที่ไม่รู้ชนิดไม่นับ), `+` ต่อข้อความกับข้อความเท่านั้น, `== !=` ชนิดเดียวกัน, `< >` ตัวเลขเท่านั้น, `&& || !` boolean เท่านั้น, `?:` เงื่อนไข boolean และสองกิ่งชนิดเดียวกัน, ข้อความที่พิมพ์ boolean ไม่นับ; `.ToLower()` `.ToUpper()` `.Trim()` บนข้อความยังนับเป็นข้อความ; ฟังก์ชันอื่น/`??`/`- * / %` เป็น warning เสมอ เช่นเดียวกับ Total และ CheckBox. วัดบน 56 FRX ของ DEV: warning **374 → 119 → 78**, error 0, สูตรที่แปลงออกมาเหมือนเดิมทั้ง 56 template; template v2 ที่ attach โน้ตไว้แล้วต้องกด Attach ใหม่ถึงจะเห็นรายการที่สั้นลง
```
CARMEN_TOKEN=<DEV access token> bun scripts/frx-usage-tally.ts --fetch <dir นอก repo>
bun scripts/frx-usage-tally.ts --tally <dir>
bun scripts/frx-usage-tally.ts --fill <dir> docs/report-designer/fastreport-gap-matrix.md
```
ตัวเลขคือจำนวน template ที่มีฟีเจอร์นั้นอย่างน้อยหนึ่งครั้ง; template ที่ parse ไม่ได้นับแยกใน `tally.json` (`sample.unparseable`); `tally.json` มี `issues` จากตัวแปลงด้วย ใช้จัดลำดับงานตัวแปลงได้ เนื้อหา template ห้ามนำเข้า repo

**ผู้จัดทำตัดสินเอง** — การตัดฟีเจอร์ FastReport ที่ไม่เกี่ยวกับรายงานธุรกิจออก, ระดับ priority ทุกแถว, การจัด B1–B14 เป็น P0 ทั้งกลุ่ม, รายการ Won't do
