# Report Designer in-tree, engine TS ล้วน — design

> 2026-11-30 · สถานะ: ร่าง รออนุมัติ · repo ที่แตะ: carmen-backstage, micro-report, carmen-report-designer (archive)

## 1. เจตนาและเหตุผล

ตอนนี้ backstage ใช้ `@carmen/report-designer` เป็น tarball ใน `vendor/` (`file:./vendor/carmen-report-designer-0.1.0.tgz`)
และ copy `report_wasm_bg.wasm` + ฟอนต์ไว้ที่ `public/report-designer/` มือ ส่วน micro-report (Go) render PDF จริงด้วย
binary Rust `report-render` v0.1.1 ที่ดาวน์โหลดด้วย token ตอน `docker build`

ปัญหาที่ผู้ใช้บอก:

1. แก้ designer ทีไรต้อง build → release tgz → ดาวน์โหลด → copy wasm ใหม่ทุกครั้ง ช้า
2. การ build ต้องมี Rust + wasm-pack
3. CI พัง (สาเหตุจริงคือ billing ของ GitHub Actions ใน repo private — ย้ายโค้ดไม่ได้แก้ข้อนี้ gate ยังรันในเครื่อง)

สิ่งที่ผู้ใช้ตัดสินแล้ว:

- **ย้าย source designer เข้ามาเป็นโค้ดของ backstage** ไม่ import เป็นแพ็กเกจ
- **engine เป็น TypeScript ล้วน ไม่มี WASM/Rust** (เลือกแม้รู้ว่าเสียคุณภาพที่ Rust ได้มา — ดูข้อ 4)
- **micro-report เลิกใช้ Rust ด้วย** ใช้ engine TS ตัวเดียวกัน เพื่อให้ preview ใน backstage ตรงกับ PDF ที่ลูกค้าพิมพ์
- **micro-report เรียก engine ผ่านสคริปต์ Node ไฟล์เดียว** ที่ backstage build ออกมา (แทน binary Rust)
- dependency: แทน `xlsx` ด้วย `exceljs` (มีอยู่แล้วใน backstage) และ `uuid` ด้วย `crypto.randomUUID()`

## 2. เป้าหมาย / ไม่ใช่เป้าหมาย / สิ่งที่ถือว่าล้มเหลว

**เป้าหมาย**

- แก้ designer/viewer/engine ใน backstage แล้วเห็นผลทันทีใน `bun run start:*` ไม่มีขั้น release
- `bun run build` ของ backstage และ build ของ Vercel ไม่ต้องมี Rust, wasm-pack หรือไฟล์ `.wasm`
- engine ชุดเดียว: preview/export ใน backstage กับ PDF จาก micro-report ใช้โค้ดเดียวกัน
- micro-report ฝั่ง Go แก้น้อยที่สุด: interface CLI เดิม (`<report.json> <data.json> -o <out.pdf> --now --tz --locale --fonts`)

**ไม่ใช่เป้าหมาย**

- ให้ PDF ตรงกับ Rust engine ทุก byte (เลิก Rust แล้ว ไม่มีอะไรให้เทียบ)
- monorepo / workspace package ข้าม repo
- ย้าย i18n ของ designer เข้า catalog `src/i18n/{en,th}.ts` ของ backstage (รอบนี้ไม่ทำ — ดูข้อ 7)
- ย้าย playground (`src/playground/`) ของ repo designer
- reskin designer ให้ใช้ shadcn/Tailwind

**ล้มเหลวแม้จะทำงานได้** ถ้า:

- build ของ backstage หรือ micro-report ยังต้องมี Rust อยู่ที่ไหนสักแห่ง
- preview ใน backstage กับ PDF ที่ micro-report ส่งออกมาไม่ตรงกัน (ตัดหน้า/ตัดบรรทัด/ตำแหน่ง)
- engine แอบใช้ DOM (`document`, `window`, canvas) จนรันบน Node ไม่ได้
- template designer ที่ลูกค้าใช้อยู่ render ไม่ได้ช่วงย้าย (micro-report ตอบ 503)

## 3. ข้อจำกัด

- micro-report เป็น **Go** เรียก renderer เป็น subprocess (`service/render/designer_renderer.go:114`, `REPORT_RENDER_BIN`)
  เช็กแค่ว่า output ขึ้นต้นด้วย `%PDF-` และมี timeout 60 วินาที
- repo private ทุกตัว Actions ใช้ไม่ได้ (billing) — ทุก gate ต้องรันในเครื่อง
- กฎของ backstage (`CLAUDE.md`): ห้าม `alert()`/`window.confirm()` (โค้ด designer มี `alert(t.menu.imageFailed)` ที่ `useFileActions.ts`),
  ห้ามแก้ `src/components/ui/`, dependency ใหม่ต้องได้รับอนุญาต (อนุญาตแล้ว: ดูข้อ 6)
- `.npmrc` + `verify-npm` ใช้ `npm ci` → `package-lock.json` ต้องตรงกับ `bun.lock` ทุกครั้งที่เพิ่ม/ลบ dependency
  (`npm install --package-lock-only`)
- template ที่ใช้อยู่เก็บ report JSON ในคอลัมน์ `content` เดิมของ `tb_report_template` — schema ของ report JSON ห้ามเปลี่ยนแบบเข้ากันไม่ได้

## 4. แนวทางที่พิจารณา

| | แนวทาง | ผล |
|---|---|---|
| A | ย้าย source TS เข้ามา + commit `.wasm` ที่ build แล้ว, Rust อยู่ใน repo designer | build backstage ไม่ต้องใช้ Rust แต่ต้องใช้ตอนแก้ engine — **ผู้ใช้ไม่เลือก** อยากให้ไม่มี Rust เลย |
| **B** | **ย้ายเข้ามา + engine TS ล้วน + Node CLI ให้ micro-report** | **เลือก** — ไม่มี Rust ที่ไหน engine ชุดเดียว |
| C | ย้ายทั้ง Rust เข้ามาด้วย | ทำให้ปัญหาหนักขึ้น (Vercel ไม่มี Rust) |

ทางเลือกฝั่ง micro-report ภายใต้ B:

| | วิธี | ผล |
|---|---|---|
| **B1** | **bundle engine เป็น `report-render.mjs` แล้วรันด้วย Node** | **เลือก** — Go แก้แค่คำสั่ง + เพิ่ม Node ใน image |
| B2 | headless Chrome เปิดหน้า viewer | image ใหญ่ ช้า |
| B3 | render ในเบราว์เซอร์ของ carmen-frontend | ต้องยก engine ไป repo ที่สาม + ย้อน micro-report #103 |

**สิ่งที่ยอมเสียไปเมื่อเลิก Rust** (จาก `carmen-report-designer/docs/JSPDF_COMPARISON.md`) — engine TS ใหม่ต้อง
**ทำให้ได้อย่างน้อยเท่า Rust** ในข้อเหล่านี้ ไม่ใช่ถอยกลับไปเท่า jsPDF เดิม:

1. ตัดบรรทัดไทยที่ขอบคำ (jsPDF เดิมตัดกลางคำ) → ใช้ `Intl.Segmenter('th', { granularity: 'word' })` (มีใน Node ≥16 และทุกเบราว์เซอร์)
2. GIF/PNG โปร่งใสต้องไม่กลายเป็นกล่องทึบ
3. barcode, QR, chart วาดเป็น vector (ไม่ฝัง PNG) — ทำให้ไม่ต้องใช้ canvas ซึ่งจำเป็นอยู่แล้วเพื่อรันบน Node
4. ฟอนต์ Sarabun ทุกภาษา (Helvetica ถูกเลิกใช้ตาม spec ข้อ 6.8 ของ engine Rust)
5. bug fix ที่ Rust ทำหลังแยกจาก TS: `a42e4d2` (numeric strings, flipped negative rects, bar chart NaN max, JS truthiness fonts,
   legacy date parse), `dc8504a` (wrap token ยาว near-linear, CODE128 AB), `4fecd8f` (จำกัดความลึก formula AST),
   `f996e9b` (จำกัด byte รูปที่โหลดพร้อมกัน), `7ca94b7` (นโยบายโหลดรูป URL ภายนอก: บล็อก host ภายใน/6to4/Teredo, จำกัดขนาด `data:` URI)

## 5. การออกแบบ

### 5.1 โครงใน backstage

```
src/reportDesigner/
  engine/        # TS ล้วน ห้ามแตะ DOM/React — รันได้ทั้งเบราว์เซอร์และ Node
    types.ts         # Report, elements, DataSource (มาจาก src/types ของ repo designer)
    paginate.ts      # report + data → RenderedReport (หน้า, band, ตำแหน่ง)
    pdf.ts           # RenderedReport → Uint8Array PDF (jsPDF)
    formula.ts, crosstab.ts, chart.ts, barcode.ts, qr.ts, textWrap.ts, images.ts, fonts.ts
  ui/            # React: ReportDesigner, ReportViewer, Canvas, Ribbon, PropertyPanel, TableEditor, store (zustand), i18n, css
  cli/
    report-render.ts  # entry ของ Node CLI (อ่านไฟล์ / args / เขียน PDF)
  index.ts       # export ReportDesigner, ReportViewer, types — ที่เดียวที่หน้าอื่น import
```

- `ReportDesignerOverlay.tsx` เปลี่ยน import จาก `@carmen/report-designer` เป็น `@/reportDesigner` (หรือ relative ตาม alias ที่มี)
- ขอบเขต `engine/` บังคับด้วย ESLint `no-restricted-globals`/`no-restricted-imports` (ห้าม `document`, `window`, `react`, `../ui`)
  เพื่อไม่ให้ใครเผลอทำให้ Node CLI พัง
- source ฝั่ง UI ยกมาจาก `carmen-report-designer@12814ad` (`src/lib`, `src/store`, `src/i18n`, `src/services`, `src/utils`, `src/types`)
  ส่วน engine เริ่มจาก renderer TS เดิมที่ `97e04ad` (`src/utils/reportRenderer.ts` 1032 บรรทัด, `pdfGenerator.ts` 496 บรรทัด,
  `chartRenderer.ts`, `formulaEngine.ts`, `reportPages.ts`) แล้วแก้ตามข้อ 4
- ลบ `src/core/reportCore.ts` (bridge WASM), `configureAssets`, prop `assetBaseUrl`
- ฟอนต์ Sarabun: เก็บที่ `public/report-designer/fonts/sarabun/` (มีอยู่แล้ว) — เบราว์เซอร์ fetch, Node อ่านจาก `--fonts <dir>`
  ผ่าน interface `FontSource` ตัวเดียวกันใน `engine/fonts.ts`

### 5.2 dependency

| เพิ่ม | ใช้ทำ |
|---|---|
| `jspdf` | สร้าง PDF (engine) |
| `qrcode` | สร้าง matrix ของ QR ด้วย `QRCode.create()` (ไม่ใช้ canvas) |
| `jsbarcode` | encode barcode เป็นแถบ (ใช้โหมด object ที่ไม่ต้องใช้ DOM แล้ววาด rect เอง) |
| `zustand` | store ของ designer |
| `html2canvas` | export PNG ใน designer เท่านั้น (lazy import ฝั่ง UI) |

| ไม่เพิ่ม | แทนด้วย |
|---|---|
| `xlsx` | `exceljs` (มีอยู่แล้ว) — export Excel ใน `useFileActions.ts` |
| `uuid` | `crypto.randomUUID()` (4 ไฟล์: `elementFactory.ts`, `ElementProperties.tsx`, `TableEditor.tsx`, `designerState.ts`) |

ลบ: `@carmen/report-designer`, `vendor/carmen-report-designer-0.1.0.tgz`, `vendor/README.md` (ส่วนที่พูดถึง designer),
`public/report-designer/report_wasm_bg.wasm`

### 5.3 Node CLI สำหรับ micro-report

- `bun run build:report-render` bundle `src/reportDesigner/cli/report-render.ts` เป็น **ไฟล์เดียว** `build-report-render/report-render.mjs`
  (deps ทั้งหมด inline ไม่ต้องมี `node_modules` ตอนรัน) — esbuild หรือ `vite build --ssr` แล้วแต่ builder
- argument เหมือน Rust CLI ทุกตัว: `report-render.mjs <report.json> <data.json> -o <out.pdf> [--now RFC3339] [--tz IANA] [--locale th|en] [--fonts <dir>] [--allow-image-host <host>]`
  exit code ≠ 0 และข้อความ error ทาง stderr เมื่อพัง (Go ตัด stderr ที่ `maxStderr` อยู่แล้ว)
- `--now` และ `--tz` ต้องมีผลจริง (วันที่ในรายงานใช้ค่านี้ ไม่ใช้นาฬิกาเครื่อง) เพื่อให้ผลซ้ำได้
- ส่งให้ micro-report: commit `report-render.mjs` + ฟอนต์ไว้ใน micro-report (`report-render/` (ที่ root ของ repo เพราะ `bin/` ถูก gitignore)) พร้อม sha256 ใน
  `report-render.version` เดิม — เลิกขั้นดาวน์โหลด tarball ด้วย token เมื่อแก้ engine ให้ build ใหม่แล้ว copy (สคริปต์ `bun run build:report-render -- --out ../micro-report/report-render`)

### 5.4 ฝั่ง micro-report

- `Dockerfile`: ถอด stage `report-render` (Rust tarball) ใส่ Node runtime (copy binary `node` จาก `node:22-bookworm-slim` หรือ apt) + copy `report-render/` (ที่ root ของ repo เพราะ `bin/` ถูก gitignore)
- `REPORT_RENDER_BIN` ชี้ไปที่ wrapper shell `report-render` ที่ `exec node /app/report-render/report-render.mjs "$@"`
  → `designer_renderer.go` **ไม่ต้องแก้** (args เดิม)
- rollback: image เก่ายังมี Rust binary — ย้อน deploy ได้ทันที ไม่ต้องแก้โค้ด

### 5.5 ลำดับการทำ (แต่ละเฟส merge ได้เองโดยไม่ทำอะไรพัง)

1. **เฟส 1 — backstage in-tree บน WASM เดิม**: ย้าย UI เข้า `src/reportDesigner/` ยังใช้ `reportCore.ts` + wasm ไปก่อน,
   แทน `xlsx`/`uuid`, `alert` → `toast`, ลบแพ็กเกจ vendor ผลที่ได้: ไม่มี release tgz แล้ว (เป้าหมายข้อแรกได้ทันที)
2. **เฟส 2 — engine TS**: เขียน `engine/` ตามข้อ 4–5.1, สลับ `Canvas` preview + export PDF ไปใช้ engine TS, ลบ wasm/bridge
   ตรวจเทียบกับ fixture ทั้ง 19 ชุด (ข้อ 5.6)
3. **เฟส 3 — Node CLI + micro-report**: build `report-render.mjs`, PR ใน micro-report, deploy DEV แล้วพิมพ์ template designer จริง
4. **เฟส 4 — archive repo designer**: README ชี้มาที่ backstage, archive บน GitHub หลัง micro-report production ใช้ CLI ใหม่

### 5.5.1 รายละเอียดที่ตัดสินหลัง review

- **สัญญาของการจัดหน้า = `fixtures/golden/*.json`** ซึ่ง freeze จาก renderer TS ที่ `97e04ad` และ Rust ผ่าน `golden_check` มาแล้ว
  ใน `JSPDF_COMPARISON.md` ตำแหน่งแนวตั้งคลาดกันไม่เกิน 0.1 pt เพราะ **Rust ก็ยังใช้สูตรความสูงแถวแบบ heuristic ตัวเดิม**
  (`measureTextHeight`: 0.55 em สำหรับอักขระ ≤ U+00FF, 1 em สำหรับอักขระที่เกินจากนั้น, line height 1.35) engine TS จึง**ต้องคงสูตรความสูงนี้ไว้**
  ส่วน metric จริงของ Sarabun (`getTextWidth`) กับ `Intl.Segmenter` ใช้แค่เลือกว่าจะตัดบรรทัดที่คำไหน และใช้จัดกลาง/ชิดขวาในแนวนอน
  ค่าคลาดที่ยอมได้คือตำแหน่งแนวตั้ง ≤ 0.1 pt และจำนวนหน้าต้องเท่ากันพอดี ถ้า fixture ไหนผ่านไม่ได้ ต้องอธิบายเหตุผลได้ทีละกรณี แล้วจึง regenerate golden
  แบบ commit แยก
- **preview ใช้ `RenderedReport` ก้อนเดียวกับ PDF** เหมือนตอนที่ใช้ Rust คือ `paginate()` คำนวณตำแหน่งครั้งเดียว แล้วเอาไปทั้ง Canvas (วาด DOM)
  และ `pdf.ts` (jsPDF) จุดตัดหน้า ตำแหน่ง และจุดตัดบรรทัดจึงตรงกันโดยโครงสร้าง ส่วนที่อาจต่างกันมีแค่การวาด glyph ซึ่งยอมรับได้
  และห้ามให้ DOM preview คำนวณ layout เอง *(การตัดสินของผม)*
- **นโยบายโหลดรูปบน server ต้องตรงกับ Rust ทุกข้อ** (`crates/report-core` + `7ca94b7`, `f996e9b`) ให้ทำเป็น task แยกที่มี security review
  ใน Node CLI ใช้ `fetch` ได้ แต่ต้อง resolve DNS แล้วตรวจ IP ก่อนต่อ ค่า default คือไม่โหลด host ภายนอกถ้าไม่ได้ส่ง `--allow-image-host`
  *(การตัดสินของผม)*
- **performance**: ตอนจบเฟส 3 ให้จับเวลา CLI กับ fixture ที่ใหญ่ที่สุด และกับ template จริงบน DEV แล้วบันทึกผลไว้ ต้องจบภายใน timeout 60 วินาทีของ Go
  โดยเหลือเผื่ออย่างน้อย 5 เท่า ถ้าไม่ถึงต้องแก้ก่อน deploy production ส่วน concurrency ให้คงตามที่ Go มีอยู่ เพราะเรียก subprocess ทีละ request
  *(การตัดสินของผม)*
- เฟส 1 ลบ `vendor/*.tgz` กับ dependency `@carmen/report-designer` ส่วน `reportCore.ts` และ wasm อยู่ใน tree ต่อไปจนถึงเฟส 2

### 5.6 การตรวจว่าถูกต้อง

- ยก `fixtures/*.report.json` + `*.data.json` + `fixtures/golden/*.json` (pagination goldens ที่ freeze จาก renderer TS เดิม) มาไว้ที่
  `src/reportDesigner/engine/fixtures/` แล้วมีสคริปต์ `bun run check:report-engine` เทียบผล `paginate()` กับ golden
  (จำนวนหน้า, ตำแหน่ง band/element) — นี่คือหลักฐานเดียวว่า port ถูก (*การตัดสินของผม — ดูข้อ 7*)
- เทียบ PDF จาก CLI ใหม่กับ PDF จาก Rust `report-render` v0.1.1 ด้วยวิธีใน `JSPDF_COMPARISON.md` (PyMuPDF) ครั้งเดียวตอนจบเฟส 2:
  ต้องผ่านหัวข้อ 1–5 ในข้อ 4 ส่วนต่างอื่นต้องอธิบายได้
- เบราว์เซอร์: เปิด Report Template Edit → แท็บ Designer, preview, export PDF/Excel/PNG, ภาษา TH/EN
- gate ในเครื่อง: `bun run typecheck && bun run lint && bun run test && bun run build` + `npm ci` ผ่าน

## 6. สิ่งที่ผู้ใช้ตัดสินแล้ว

- ย้าย source เข้า backstage (ไม่ใช่แพ็กเกจ)
- engine TS ล้วน ไม่มี WASM/Rust ทั้งระบบ
- micro-report ใช้ engine TS ผ่าน Node CLI ไฟล์เดียว (B1)
- `exceljs` แทน `xlsx`, `crypto.randomUUID()` แทน `uuid`; อนุญาต `jspdf`, `zustand`, `jsbarcode`, `qrcode`, `html2canvas`

## 7. การตัดสินของผม (แก้ได้) และสิ่งที่ปล่อยให้ builder

**การตัดสินของผม**

- ทำเฟส 1 แยกก่อน เพื่อให้ปัญหา "ต้อง release" หายทันทีโดยยังไม่ต้องรอ engine ใหม่
- ตำแหน่ง `src/reportDesigner/` แยก `engine/`/`ui/`/`cli/` และบังคับขอบเขต engine ด้วย ESLint
- i18n และ CSS ของ designer (`rd-root`, `viewer.css`) อยู่ในโฟลเดอร์ตัวเองตามเดิม ไม่ merge เข้า catalog/Tailwind ของ backstage รอบนี้
- ใช้ golden fixtures เป็นสคริปต์ตรวจ (`check:report-engine`) — เป็นการตรวจแบบ test; ถ้าไม่อยากได้ ตัดออกได้ แต่จะไม่มีหลักฐานว่าการตัดหน้าตรงของเดิม
- ส่ง CLI ให้ micro-report ด้วยการ commit ไฟล์ build เข้า micro-report (ไม่ใช่ GitHub Release) เพราะ Actions ใช้ไม่ได้และไม่ต้องใช้ token

**ปล่อยให้ builder**

- bundler ของ CLI (esbuild vs `vite build --ssr`)
- รายละเอียดการ port แต่ละฟังก์ชันจาก Rust กลับเป็น TS
- วิธีแบ่ง commit ในแต่ละเฟส
