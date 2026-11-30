# รวมแท็บ Dialog XML + Preview เป็นแท็บเดียว — design (short)

วันที่: 2026-11-30 · หน้า: Report Template Edit (`src/pages/ReportTemplateEdit.tsx`)

## เจตนา
ผู้ใช้พิมพ์ Dialog XML แล้วอยากเห็นผลใน Preview ทันที — ตอนนี้ต้องสลับแท็บไปมา

## เป้าหมาย / ไม่ใช่เป้าหมาย
- ✅ แท็บ "Dialog XML" แท็บเดียวแสดง editor + Preview พร้อมกัน; ถอดแท็บ Preview
- ✅ ระหว่างพิมพ์แล้ว XML พังชั่วคราว Preview ไม่กระพริบหาย
- ❌ ไม่แตะแท็บ Content / Export / Designer, ไม่เปลี่ยน layout สองคอลัมน์ของหน้า
- ❌ anti-goal: Preview เขียน XML ทับขณะที่ผู้ใช้กำลังพิมพ์ XML ที่ยังพังอยู่

## Approaches
- **A. คู่กันเมื่อจอกว้าง (Full HD/4K), ซ้อนบน-ล่างต่ำกว่านั้น (1366/tablet/มือถือ)** — ← เลือก (ผู้ใช้) · จุดแบ่งจริง = `2xl` 1536px (ดูแก้ไขข้อ 1)
- B. ซ้อนบน-ล่างทุกจอ — ง่ายสุด แต่จอใหญ่ยังต้องเลื่อนดูผล ขัดกับเจตนา
- C. ยุบคอลัมน์ฟอร์มซ้ายตอนอยู่แท็บนี้ — คู่กันได้ถึง 1366 แต่รื้อ layout ทั้งหน้าและซ่อนฟอร์ม

## Design
1. **Layout (ผู้ใช้เลือก A):** ใน panel `dialog` วาง `grid grid-cols-1 2xl:grid-cols-2 gap-4` — XmlEditor ซ้าย/บน, DialogPreview ขวา/ล่าง
   - **แก้ไขระหว่างลงมือ:** เดิมเขียนว่า `2xl` = 1400px — ผิด ค่า 1400px ใน `tailwind.config.js` อยู่ใต้ `container.screens` ไม่ใช่ breakpoint; `2xl:` จริงคือ default 1536px. วัดแล้วที่ 1400 แต่ละฝั่งเหลือ 322px (แคบเท่ากรณีที่ตั้งใจหลบ) จึงใช้ `2xl` 1536px (~390px/ฝั่ง; Full HD ~580px)
   - ต่ำกว่า `2xl`: editor สูง 240px แล้ว Preview ต่อด้านล่าง เลื่อนในตัวเอง ที่ `lg:max-h-[calc(100vh-33rem)]` (วัดที่ 1366×768 ให้ท้ายการ์ดที่ปักอยู่ในจอ)
   - ที่ `2xl`: Preview เลื่อนในตัวเองที่ความสูงเท่า editor (`EDITOR_MAX_HEIGHT`)
2. **ค้างภาพล่าสุด (ผู้ใช้เลือก):** เมื่อ XML parse ไม่ผ่าน แต่เคยมีผล parse ที่ผ่านมาก่อน → แสดงผลล่าสุดที่ถูกต้อง + ป้ายเตือนเล็ก "XML ไม่ถูกต้อง — แสดงผลล่าสุด" และ**ปิดการลากวาง/property panel** (render แบบอ่านอย่างเดียว) จนกว่า XML จะกลับมาถูกต้อง. ถ้าไม่เคยมีผลที่ผ่านเลย → กล่องแดงเดิม. XML ว่าง → EmptyState เดิม
3. **ถอดแท็บ Preview:** ลบ `'preview'` ออกจาก union ของ `activeTab` และ `XML_TABS`; key i18n `previewTab` ลบถ้าไม่มีที่อื่นใช้. แท็บรวมใช้ชื่อ/ตัวนับบรรทัด/จุดแดงเดิมของ Dialog XML
4. ทั้งสองฝั่งใช้ `formData.dialog` ก้อนเดียวกันอยู่แล้ว — ไม่เพิ่ม state; `onDragActiveChange` / `dialogDragActiveRef` คงเดิม

## ทิ้งให้ผู้ทำ (calls ของผม)
- ที่เก็บ "ผลล่าสุดที่ถูกต้อง" (ref ใน `DialogPreview` น่าจะพอ) และข้อความป้าย + คำแปล TH/EN
- ค่า minHeight จริงของ editor ตอนซ้อน — ปรับตอนตรวจเบราว์เซอร์ที่ 1366 / 1920 / 390
- ตรวจด้วยเบราว์เซอร์ทั้ง 5 ขนาด (skill `carmen-blue-backstage-ui-design`)
