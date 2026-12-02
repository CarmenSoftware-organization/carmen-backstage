# Carmen Report Designer vs FastReport — Gap Matrix

> จัดทำ 2026-12-02 · เพื่อวาง roadmap ว่า Carmen Report Designer ต้องทำอะไรเพิ่ม
> Spec: `docs/superpowers/specs/2026-12-02-report-designer-fastreport-gap-matrix-design.md`
> path ในตารางนับจาก `src/carmenReportDesigner/` (ย่อ `R/`)

**สัญลักษณ์** — Carmen: ✅ มีและใช้ได้ · 🟡 มีบางส่วน / ตั้งค่าได้แต่ผลลัพธ์ไม่ตรง · ❌ ไม่มี
FastReport: **demo** = เห็นใน Online Designer demo · **OS** = มีใน FastReport Open Source · **.NET** = มีเฉพาะ FastReport .NET ตัวเต็ม (ตาม COMPARISON table)
**FRX** = จำนวน template FastReport จริงบน DEV ที่ใช้ฟีเจอร์นี้ (นับเป็น template ไม่ใช่จำนวนครั้ง) · `n/a` = ไม่ปรากฏในไฟล์ template (เช่นฟีเจอร์ของตัว designer)

---

## 1. สรุป

เทียบ Carmen Report Designer (`src/carmenReportDesigner`, ~19k บรรทัด) กับ FastReport Online Designer demo และ FastReport .NET รวม **98 แถวใน 8 หมวด** — Carmen ✅ 19 · 🟡 42 · ❌ 37 (ไม่รวมบั๊ก B1–B14)

| | P0 | P1 | P2 | Won't do |
|---|---|---|---|---|
| จำนวนงาน | B1–B14 + 4 งาน | 15 | 25 | 5 กลุ่ม |

**10 อันดับแรกที่ควรทำ**
1. แก้ B1–B14 ให้ PDF ทำตามค่าที่ตั้งใน designer (ฟอนต์, conditional format, multi-column, subreport, …)
2. ฟังก์ชัน Text + Date ใน expression (Substring, Trim, Replace, Year, Month, AddDays, DateDiff)
3. Date format ปีพุทธศักราช + ชื่อเดือน/วันภาษาไทย
4. Group ซ้อนหลายชั้นพร้อม footer ของแต่ละชั้น และเงื่อนไข group เป็น expression ได้
5. ตัวแปลง FRX แปลง TableObject, BarcodeObject, MatrixObject เป็น element ที่ Carmen มีอยู่แล้ว
6. ThaiBahtText + ฟังก์ชันแปลงชนิด (ToInt, ToDecimal)
7. หลาย data band ต่อหน้า + Child band
8. Expression editor ที่มีรายการฟังก์ชันและตรวจ syntax + Validate report
9. Parameter editor (ชนิด, default, options) + UI ตั้ง filter/sort/visible ของ band
10. Excel ตาม layout + CSV export

**สิ่งที่ Carmen ทำได้ดีกว่า:** ตัดคำภาษาไทยและวางสระวรรณยุกต์ถูกตำแหน่ง, expression แบบ sandbox (ไม่รันโค้ด C# บน server), render ฝั่ง server ด้วย engine ตัวเดียวกับ designer ผ่าน Node CLI, มี golden test 21 ชุดคุม pagination

> คอลัมน์ **FRX** ยังเป็น "–" เพราะรอบนี้ยังไม่ได้ดึง template จริงจาก DEV — priority ด้านล่างจึงเป็นการตัดสินจากความรู้เรื่องรายงานธุรกิจของ Carmen ดูวิธีเติมตัวเลขในภาคผนวก

### ข้อค้นพบที่สำคัญที่สุด: "ตั้งค่าได้ แต่ PDF ไม่ทำตาม"

ก่อนจะไล่ฟีเจอร์ที่ยังไม่มี มีกลุ่มหนึ่งที่อันตรายกว่า — **UI ให้ตั้งค่าได้และ preview บน canvas ดูถูก แต่ engine/PDF ไม่อ่านค่านั้น** ผู้ใช้จะเห็นว่าตั้งแล้ว แต่ไฟล์ที่พิมพ์ออกมาไม่เป็นอย่างนั้น ทุกข้อในกลุ่มนี้จัดเป็น **P0** โดยไม่ขึ้นกับจำนวน template เพราะเป็นบั๊กที่ผู้ใช้เจอได้ทันที

| # | ค่าที่ตั้งได้ | สิ่งที่เกิดจริงใน PDF | หลักฐาน |
|---|---|---|---|
| B1 | Conditional format (สีพื้น/สีตัวอักษรตามเงื่อนไข) | ไม่มีผล — `applyConditionalFormatting` ไม่มีใครเรียก | `R/engine/reportRenderer.ts:622`, UI `R/lib/components/PropertyPanel/ElementProperties.tsx:54-122` |
| B2 | Multi-column (columns, columnGap) | engine ไม่ layout เป็นคอลัมน์ | UI `R/lib/components/PropertyPanel/PropertyPanel.tsx:314-318`; engine ไม่อ่าน `pageSettings.columns` |
| B3 | Overlay / watermark | เก็บใน XML แต่ไม่วาด และไม่มี UI | `R/engine/xml/parse.ts:473` |
| B4 | Font family (12 ตัวใน dropdown) | PDF ฝังแค่ Sarabun ทุกตัว | `R/lib/components/PropertyPanel/TextProperties.tsx:12-15`, `R/engine/pdf/fonts.ts:13` |
| B5 | Text vertical align | PDF จัดกลางเสมอ | `R/engine/pdf/text.ts:8` |
| B6 | Text underline | PDF ไม่ขีดเส้นใต้ | `R/engine/pdf/text.ts:167` |
| B7 | Text borders | PDF ไม่วาดกรอบ text | `R/engine/pdf/index.ts:124-139` |
| B8 | Text / element rotation | หมุนเฉพาะบน canvas | `R/engine/pdf/index.ts:107` |
| B9 | Rounded rectangle radius | PDF วาดมุมฉาก | `R/engine/pdf/shapes.ts:125-136` |
| B10 | Line style dashed/dotted | PDF เป็นเส้นทึบ | `R/engine/pdf/index.ts:116-123` |
| B11 | Image fit (contain/cover) | PDF ยืดเต็มกรอบ | `R/engine/pdf/image.ts:4` |
| B12 | QR error level L/M/Q/H | PDF ใช้ M ตายตัว | `R/engine/pdf/barcode.ts:377` |
| B13 | Table repeat header | engine ไม่อ่าน | `R/types/index.ts:228` |
| B14 | Subreport (เลือกรายงานย่อย) | ใช้ template ตัวอย่างในโค้ดเสมอ ไม่โหลดรายงานจริง | `R/engine/reportRenderer.ts:1050` |

---

## 2. ตารางเทียบรายหมวด

### 2.1 Elements

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| Text (font, สี, กรอบ, padding, wrap, can-grow) | demo | 🟡 `R/types/index.ts:161-176` | –<!--n:TextObject--> | — | ดู B4–B8 |
| Picture / Image | demo | 🟡 `R/engine/pdf/image.ts` | –<!--n:PictureObject--> | P0 | B11; SVG/WebP-alpha ถูกข้าม |
| Line | demo | 🟡 `R/engine/pdf/index.ts:116-123` | –<!--n:LineObject--> | P0 | B10; ไม่มีหัวลูกศร |
| Rectangle / Round rectangle | demo | 🟡 `R/engine/pdf/shapes.ts:125-136` | –<!--n:ShapeObject--> | P0 | B9 |
| Shapes อื่น (ellipse, triangle, diamond, polygon) | demo | ❌ `R/types/index.ts:8-18` | –<!--n:PolygonObject,PolyLineObject--> | P2 | ตัวแปลงลดเป็นสี่เหลี่ยม `R/convert/frx/elements.ts:219` |
| Table (merge, header row, ต่อ cell style) | demo | 🟡 `R/engine/pdf/table.ts:50-82` | –<!--n:TableObject--> | P1 | B13; table ไม่วนตามแถวข้อมูล; ตัวแปลง FRX ยังไม่แปลง TableObject (P0 ใน 3) |
| Matrix / Crosstab | demo (+ Advanced Matrix) | 🟡 `R/engine/reportRenderer.ts:649-690` | –<!--n:MatrixObject,AdvMatrixObject--> | P1 | มิติเดียวต่อแกน, ไม่มี nested header/subtotal |
| Subreport | demo | 🟡 `R/engine/reportRenderer.ts:941-975` | –<!--n:SubreportObject--> | P0 | B14 |
| Barcode (1D) | demo (~34 แบบ) | 🟡 `R/engine/pdf/barcode.ts:294-303` | –<!--n:BarcodeObject--> | P2 | มีแค่ CODE128, EAN13, CODE39 |
| QR / 2D barcode | demo (QR, PDF417, DataMatrix, Aztec, MaxiCode) | 🟡 `R/engine/pdf/barcode.ts:377` | (รวมใน BarcodeObject) | P0/P2 | B12 = P0; PDF417/DataMatrix = P2 |
| Chart | .NET (MS Chart) | 🟡 `R/types/index.ts:37` | –<!--n:MSChartObject--> | P1 | bar/line/pie/area เท่านั้น, **ข้อมูล static ไม่ผูก data source**, ไม่มี series editor |
| CheckBox | demo | ❌ | –<!--n:CheckBoxObject--> | P1 | ใช้บ่อยในเอกสารฟอร์ม |
| Rich Text / HTML | .NET / demo | ❌ | –<!--n:RichObject,HtmlObject--> | P2 | |
| Cellular Text, ZipCode | demo / OS | ❌ | –<!--n:CellularTextObject,ZipCodeObject--> | Won't do | ไม่ใช้กับเอกสารไทย |
| Gauge, Map, Sparkline, SVG, Digital signature, Container | demo / .NET | ❌ | –<!--n:GaugeObject,MapObject,SparklineObject,SVGObject,DigitalSignatureObject,ContainerObject--> | P2 / Won't do | ดูจำนวน FRX ก่อนตัดสิน |

### 2.2 Bands & layout

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| Report title / summary, page header/footer | demo | ✅ `R/engine/reportRenderer.ts:259-262, 435-470` | –<!--n:ReportTitleBand,ReportSummaryBand,PageHeaderBand,PageFooterBand--> | — | |
| Data band | demo | 🟡 `R/engine/reportRenderer.ts:263` | –<!--n:DataBand--> | P1 | **ได้ data band เดียวต่อหน้า** — FR ซ้อน/เรียงหลาย data band ได้ |
| Data header / footer | demo | 🟡 | –<!--n:DataHeaderBand,DataFooterBand--> | P1 | ตัวแปลงแมปเป็น groupHeader ที่ repeat |
| Group header / footer | demo | 🟡 `R/engine/reportRenderer.ts:339-405` | –<!--n:GroupHeaderBand,GroupFooterBand--> | P0 | group ซ้อนได้ ~1 ชั้น, footer ไม่ซ้อน, เงื่อนไขต้องเป็นชื่อ field ตรงๆ |
| Repeat group header on new page | demo | ✅ `R/engine/reportRenderer.ts:503-508` | –<!--a:RepeatOnEveryPage--> | — | |
| Child band | demo | ❌ | –<!--n:ChildBand--> | P1 | ตัวแปลงทิ้ง |
| Column header / footer | demo | ❌ | –<!--n:ColumnHeaderBand,ColumnFooterBand--> | P2 | ผูกกับ multi-column |
| Overlay (watermark band) | demo | 🟡 | –<!--n:OverlayBand--> | P0 | B3 |
| Multi-column | demo | 🟡 | –<!--a:Columns.Count--> | P0 | B2 |
| Keep together | demo | 🟡 `R/engine/reportRenderer.ts:553-562` | –<!--a:KeepTogether--> | P1 | คุมได้แค่ band ถัดไป 1 ตัว, ไม่มี UI |
| Start new page | demo | ✅ `R/engine/reportRenderer.ts:527` | –<!--a:StartNewPage--> | — | ตัวแปลงยังไม่ map (warning) → P1 ฝั่ง Interop |
| Can grow | demo | ✅ `R/engine/reportRenderer.ts:909-916` | –<!--a:CanGrow--> | — | |
| Can shrink | demo | ❌ | –<!--a:CanShrink--> | P1 | |
| Can break (band แตกข้ามหน้า) | demo | ❌ | –<!--a:CanBreak--> | P2 | |
| Print on bottom | demo | ❌ | –<!--a:PrintOnBottom--> | P1 | footer ของ group ชิดล่างหน้า — ใช้ในใบกำกับ/ใบเสร็จ |
| Print-if / Visible expression (band) | demo | 🟡 `R/engine/reportRenderer.ts:245-251, 411-419` | –<!--a:VisibleExpression--> | P1 | engine ทำได้แต่ไม่มี UI ให้ตั้ง |
| Reset page number / StartOnOddPage | demo | ❌ | –<!--a:ResetPageNumber--> | P2 | |
| Multiple design pages | demo | ✅ `R/lib/components/Designer/PageTabs.tsx` | — | — | ตัวแปลง FRX แปลงแค่หน้าแรก |
| Page size, orientation, margins, ต่อหน้าคนละกระดาษ | demo | ✅ `R/engine/pdf/index.ts:213-220` | — | — | |
| Mirror margins, duplex, unlimited height/width | demo | ❌ | –<!--a:MirrorMargins,UnlimitedHeight--> | P2 | |

### 2.3 Data & parameters

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| Data source (json/api/database/host/dataset) | demo (XML/CSV/JSON); .NET + SQL drivers | ✅ `R/utils/dataRegistry.ts:61-86` | –<!--d:TableDataSource--> | — | Carmen ดึงผ่าน backend ไม่ต่อ DB ตรง (ถูกต้องสำหรับ SaaS) |
| Relations / master-detail | demo (New Relation) | 🟡 `R/engine/reportRenderer.ts:268-283` | –<!--d:Relation--> | P1 | key field เดียว ชั้นเดียว ไม่มี Relation object |
| Calculated column | demo | 🟡 `R/engine/reportRenderer.ts:599-615` | –<!--a:Calculated--> | P2 | ไม่มี UI ให้แก้ variables |
| Parameters (ชนิด, default, options, required) | demo | 🟡 `R/engine/params.ts:9-46` | –<!--d:Parameter--> | P1 | engine รับแค่ string map; ไม่มี parameter editor |
| Totals (Sum/Min/Max/Avg/Count + condition) | demo | ✅ `R/utils/formulaEngine.ts:471-535` | –<!--d:Total--> | — | เป็นฟังก์ชัน inline ไม่ใช่ Total object; ไม่มี conditional total |
| Running total / count | demo | ✅ `R/utils/formulaEngine.ts:452-469` | — | — | |
| Filter / sort ต่อ band | demo | 🟡 `R/engine/reportRenderer.ts:125-161` | –<!--a:Filter,Sort--> | P1 | engine มี แต่ไม่มี UI และตัวแปลงไม่ map |
| Dialog form (หน้าถามเงื่อนไขก่อนรัน) | .NET | 🟡 host เป็นคนทำ `R/lib/host.tsx:26-29` | –<!--n:DialogPage--> | — | backstage/micro-report สร้าง dialog เอง — ไม่จำเป็นต้องทำใน designer |
| System variables (Page, TotalPages, Row#, PageNofM, …) | demo | 🟡 `R/utils/formulaEngine.ts:326-337` | — | P2 | มี PageNumber, TotalPages, RowIndex; ไม่มี AbsRow#, CopyName#, Hierarchy* |
| Hierarchy (tree) data band | OS | ❌ | –<!--a:IdColumn--> | P2 | |

### 2.4 Expressions & formatting

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| ภาษา expression | OS: C#/VB เต็มรูป | 🟡 evaluator ของตัวเอง sandbox `R/utils/formulaEngine.ts` | — | — | ตั้งใจไม่รันโค้ด C# (ปลอดภัยกว่า) |
| ฟังก์ชัน Text (Substring, Trim, Replace, Length, PadLeft…) | demo (Text) | ❌ | –<!--a:Text uses function call--> | P0 | มีแค่ Upper, Lower, Concat |
| ฟังก์ชัน Date (Year, Month, AddDays, DateDiff…) | demo (Date & Time) | ❌ | (รวมข้างบน) | P0 | มีแค่ Now |
| ฟังก์ชัน Math (Pow, Sqrt, Truncate, Max/Min สองค่า) | demo (Mathematical) | 🟡 Abs/Round/Ceil/Floor | — | P2 | |
| Conversion (ToInt, ToDecimal, ToWords, ThaiBahtText) | demo (Conversion) | ❌ | — | P1 | **ThaiBahtText** สำคัญกับเอกสารการเงินไทย |
| Program flow (IIf, Choose, Switch, IsNull) | demo | 🟡 If/IIf, `??` | — | P2 | |
| Number format (#,##0.00) | demo (Format…) | 🟡 `R/utils/formulaEngine.ts:554-577` | –<!--a:Format=Number--> | P1 | ไม่มี percent, currency ตาม locale, ค่าติดลบในวงเล็บ |
| Date format | demo | 🟡 `R/utils/formulaEngine.ts:540-551` | –<!--a:Format=Date--> | P0 | **ไม่มีปีพุทธศักราช**, ชื่อเดือน, ชื่อวัน |
| Currency / percent / time / custom format | demo | ❌ | –<!--a:Format=Currency,Format=Percent,Format=Time,Format=Custom--> | P1 | ตัวแปลงทิ้ง |
| Format dialog | demo | ❌ | n/a | P2 | |
| Conditional highlight | demo (Highlight) | 🟡 | –<!--a:Highlight (conditional style)--> | P0 | B1; ทางอ้อมใช้ property expression ได้ (✅ `R/engine/reportRenderer.ts:855-883`) |
| Visible expression (element) | demo | ✅ `R/engine/reportRenderer.ts:855-883` | –<!--a:VisibleExpression--> | — | ตัวแปลงยังไม่ map |
| Styles (named) | demo (Styles…) | 🟡 `R/engine/xml/parse.ts:441-470` | –<!--a:Styles collection--> | P2 | เก็บได้แต่ไม่ apply และไม่มี editor |
| Fonts | demo | 🟡 | n/a | P0 | B4 |
| Thai wrap / สระลอย | — | ✅ `R/engine/pdf/text.ts:4-35`, `R/engine/pdf/thai.ts` | — | — | จุดแข็งของ Carmen |
| Line spacing, text trimming, angle | demo | ❌ | –<!--a:ParagraphFormat.LineSpacing,Angle--> | P2 | |
| Script events (BeforePrint, AfterData…) | OS (C#) | ❌ | –<!--a:ScriptText (C# script)--> | Won't do | รันโค้ดผู้ใช้บน server = ความเสี่ยง; ให้ expression ครอบงานที่ script เคยทำ |

### 2.5 Export & output

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| PDF | .NET (OS = plugin) | ✅ `R/engine/pdf/index.ts:182-222` | n/a | — | |
| PDF bookmarks / hyperlink / password / PDF/A | .NET | ❌ | n/a | P2 | |
| Excel (XLSX) ตรงตาม layout | .NET | 🟡 `R/lib/components/Ribbon/useFileActions.ts:158-227` | n/a | P1 | ตอนนี้เป็นแค่ dump ข้อความ ไม่มีตำแหน่ง/format |
| CSV | .NET | ❌ | n/a | P1 | export ข้อมูลดิบที่ผู้ใช้ขอบ่อย |
| Word (DOCX/RTF) | .NET | ❌ | n/a | P2 | |
| HTML, image (PNG หลายหน้า), XML, ODS/ODT, PPTX, text… | OS/.NET | 🟡 PNG หน้าแรกเท่านั้น `useFileActions.ts:234-254` | n/a | P2 | |
| Print (ถาด, duplex, จำนวนชุด) | .NET | 🟡 print ผ่าน PDF iframe | n/a | P2 | |
| Email / FTP / cloud | .NET | ❌ | n/a | Won't do | ระบบหลักส่ง email เองอยู่แล้ว |
| Node CLI render (server-side) | — | ✅ `R/cli/report-render.ts` | n/a | — | PDF อย่างเดียว |
| Prepared report (FPX) | OS | ❌ | n/a | Won't do | |

### 2.6 Designer UX

| Feature | FastReport (demo) | Carmen | Priority | Note |
|---|---|---|---|---|
| Undo/redo, copy/paste | ✅ | ✅ `R/store/designerState.ts:104-120, 652-690` | — | |
| Cut, select all, nudge ด้วยลูกศร | ✅ | ❌ `R/lib/components/Designer/Designer.tsx:91-121` | P1 | ถูกถามหาบ่อยในเครื่องมือออกแบบ |
| Group / ungroup elements | ✅ | ❌ | P2 | |
| Align / distribute / same size | ✅ | 🟡 ไม่มี same-size, size-to-grid | P2 | |
| Grid, snap, guides, rulers, zoom | ✅ | ✅ `R/lib/hooks/useDragEngine.ts:13-20` | — | |
| Report tree / layer panel | ✅ | ✅ `R/lib/components/LayerPanel/LayerPanel.tsx` | — | |
| Property grid + search + events | ✅ | 🟡 ไม่มี events (ไม่มี script) | — | |
| Format painter | ✅ | ❌ | P2 | |
| Expression editor (รายการฟังก์ชัน + ตรวจ syntax) | ✅ (Functions tree) | ❌ `R/lib/components/PropertyPanel/TextEditorDialog.tsx` แทรกได้แค่ field/param | P1 | ไปคู่กับการเพิ่มฟังก์ชัน |
| Validate report (Messages panel) | ✅ | ❌ | P1 | จับ field ที่สะกดผิด / expression พังก่อนพิมพ์ |
| Data wizard / new-report wizard | ✅ | ❌ | P2 | |
| Parameter / variable / style editor | ✅ | ❌ | P1 | ไปคู่กับ 2.3 Parameters |
| Hotkeys dialog, ภาษา UI | ✅ (29 ภาษา) | 🟡 th/en | — | |
| Open XML template จาก UI | ✅ | 🟡 `useFileActions.ts:3-4` รับแค่ .json | P2 | |

### 2.7 Preview / Viewer

| Feature | FastReport | Carmen | Priority | Note |
|---|---|---|---|---|
| Preview ใน designer | demo (แท็บ Preview แสดงผลว่างใน demo วันที่ตรวจ) | ✅ `R/lib/components/Canvas/Canvas.tsx:76-131` | — | |
| Zoom / fit width | ✅ | ✅ | — | |
| Page navigation (หน้าถัดไป/ไปหน้า) | ✅ | ❌ เลื่อนยาวทุกหน้า | P1 | รายงานหลายร้อยหน้าใช้ยาก |
| Search ใน preview | ยืนยันไม่ได้ | ❌ | P2 | |
| Outline / bookmarks / thumbnails | OS | ❌ | P2 | |
| Hyperlink / drill-down / interactive sort | OS | ❌ | P2 | |

### 2.8 Interop / FRX

| Feature | FastReport | Carmen | FRX | Priority | Note |
|---|---|---|---|---|---|
| แปลง FRX → Carmen | — | ✅ `R/convert/frx/convertFrx.ts` | –<!--sample--> | — | ทางเดียว, หน้าแรกเท่านั้น |
| Objects ที่แปลงได้ | — | 🟡 Text, Picture, Line, Shape (`R/convert/frx/elements.ts:300-304`) | ดู 2.1 | P0 | object อื่นทุกตัว "not converted" |
| C# expression | — | 🟡 `R/convert/frx/csharp.ts` | ดู `issues` ใน tally.json | P1 | method call, Convert.*, string.Format, .ToString() ไม่แปลง |
| Format (Currency/Percent/Custom) | — | 🟡 แปลงแค่ Number, Date | ดู 2.4 | P1 | |
| Band VisibleExpression / Filter / StartNewPage | — | 🟡 warning | ดู 2.2 | P1 | engine มีความสามารถแล้ว ขาดแค่ตัวแปลง |
| Import Crystal / SSRS / DevExpress | .NET | ❌ | n/a | Won't do | |

---

## 3. รายการช่องว่างเรียงลำดับ (roadmap)

ลำดับในแต่ละระดับเรียงจากผลกระทบต่อผู้ใช้ — ข้อที่มี **(FRX)** ควรเลื่อนขึ้น/ลงตามคอลัมน์ FRX เมื่อเติมตัวเลขแล้ว

### P0 — ทำก่อน
| # | งาน | ขอบเขตโดยย่อ |
|---|---|---|
| 1 | B1–B14 "ตั้งค่าได้แต่ PDF ไม่ทำตาม" | ให้ engine/PDF อ่านค่าที่ UI เก็บไว้ หรือซ่อน control ที่ยังทำไม่ได้; เพิ่ม fixture + golden ต่อข้อ; re-vendor report-render ไป micro-report |
| 2 | ฟังก์ชัน Text + Date | เพิ่มใน `R/utils/formulaEngine.ts` พร้อมเอกสารฟังก์ชัน |
| 3 | ปีพุทธศักราช / ชื่อเดือนไทย ใน date format | token ใหม่ใน formatter + locale |
| 4 | Group หลายชั้น (FRX) | footer ต่อชั้น, เงื่อนไข group เป็น expression |
| 5 | ตัวแปลง FRX: Table, Barcode, Matrix (FRX) | map ไปยัง element ที่ Carmen มีอยู่แล้ว; CheckBox ต้องรอ element (#12), Subreport ต้องรอแก้ B14 |

### P1 — ถัดไป
| # | งาน | ขอบเขตโดยย่อ |
|---|---|---|
| 6 | ThaiBahtText + Conversion functions | ToInt/ToDecimal/ToString/ThaiBahtText |
| 7 | หลาย data band ต่อหน้า + Child band (FRX) | engine + ตัวแปลง |
| 8 | Expression editor + Validate report | รายการฟังก์ชัน, ตรวจ syntax, รายการ field ที่หาไม่เจอ |
| 9 | Parameter editor + UI ตั้ง filter/sort/visible/keep-together/print-if ของ band | engine รองรับแล้ว ขาด UI |
| 10 | Excel ตาม layout + CSV | export ใน Viewer และ CLI |
| 11 | Chart ผูก data source + series editor (FRX) | |
| 12 | CheckBox element (FRX) | engine + PDF + UI + ตัวแปลง FRX |
| 13 | Number format: percent, currency, ค่าติดลบในวงเล็บ; Currency/Percent/Custom ในตัวแปลง (FRX) | |
| 14 | Print on bottom, Can shrink (FRX) | |
| 15 | Master-detail หลาย key / หลายชั้น (FRX) | |
| 16 | Crosstab หลายมิติ + subtotal (FRX) | |
| 17 | Viewer page navigation | ไปหน้า/หน้าถัดไป/จำนวนหน้า |
| 18 | ตัวแปลง C#: method call, Convert.*, string.Format, ToString (FRX) | |
| 19 | ตัวแปลง: band VisibleExpression, Filter, StartNewPage (FRX) | engine มีแล้ว |
| 20 | Cut / select all / nudge ด้วยลูกศร | shortcut ใน designer |

### P2 — เมื่อมีเวลา
Shapes เพิ่ม (ellipse, polygon), barcode symbology อื่น + PDF417/DataMatrix, Rich text/HTML, Column header/footer, Can break, Reset page number, Mirror margins/duplex, Calculated column UI, Hierarchy band, System variables ที่เหลือ, Math/Program-flow functions ที่เหลือ, Format dialog, Named styles, Line spacing/trimming, PDF bookmarks/hyperlink/password, Word/HTML/PNG หลายหน้า, Print options, Group/ungroup, same-size, Format painter, Wizards, Open XML จาก UI, Search/outline/thumbnails/drill-down ใน Viewer, Gauge/Map/Sparkline/SVG/Signature (ดูคอลัมน์ FRX ก่อน)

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
- Carmen: อ่านโค้ด `src/carmenReportDesigner` ณ commit `20ec8a4f` (main 2026-12-02); ทุก ✅/🟡 มี path อ้างอิง; reviewer ตรวจซ้ำครบทั้ง B1–B14 และ path อ้างอิงตรงกับโค้ด
- FastReport demo: https://demo.fast-report.com/net-core/designer อ่าน DOM ของ designer (อยู่ใน iframe same-origin) วันที่ 2026-12-02 — แท็บ Preview แสดงผลว่าง จึงยืนยันฟีเจอร์ viewer จาก demo ไม่ได้
- FastReport docs: https://fastreports.github.io/FastReport.Documentation/ (หน้า COMPARISON, Bands, ReportObjects, Script, Totals, Exporting) — เว็บ fastreport.com ขึ้นหน้า parked domain ใช้ไม่ได้ ฟีเจอร์เฉพาะ .NET จึงอ้างจากตาราง COMPARISON เท่านั้น; รายชื่อฟังก์ชันย่อยแต่ละหมวดยืนยันจากเอกสารไม่ได้

**คอลัมน์ FRX (ยังไม่วัด)** — วิธีเติมตัวเลข (GET อย่างเดียว เก็บไฟล์ template นอก repo):
```
CARMEN_TOKEN=<DEV access token> bun scripts/frx-usage-tally.ts --fetch <dir นอก repo>
bun scripts/frx-usage-tally.ts --tally <dir>
bun scripts/frx-usage-tally.ts --fill <dir> docs/report-designer/fastreport-gap-matrix.md
```
ตัวเลขคือจำนวน template ที่มีฟีเจอร์นั้นอย่างน้อยหนึ่งครั้ง; template ที่ parse ไม่ได้นับแยกใน `tally.json` (`sample.unparseable`); `tally.json` มี `issues` จากตัวแปลงด้วย ใช้จัดลำดับงานตัวแปลงได้ เนื้อหา template ห้ามนำเข้า repo

**ผู้จัดทำตัดสินเอง** — การตัดฟีเจอร์ FastReport ที่ไม่เกี่ยวกับรายงานธุรกิจออก, ระดับ priority ทุกแถว, การจัด B1–B14 เป็น P0 ทั้งกลุ่ม, รายการ Won't do
