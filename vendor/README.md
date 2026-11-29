# vendor/

## `carmen-report-designer-0.1.0.tgz` (@carmen/report-designer)

Report designer/viewer สำหรับ React จากรีโป `CarmenSoftware-organization/carmen-report-designer`
แพ็กเกจนี้เป็น private ไม่ได้อยู่บน npm registry จึงเก็บ tarball จาก GitHub Release
[`v0.1.0`](https://github.com/CarmenSoftware-organization/carmen-report-designer/releases/tag/v0.1.0)
ไว้ในรีโป แล้ว pin เป็น `file:./vendor/carmen-report-designer-0.1.0.tgz`
bun และ npm จะบันทึก `sha512-` ไว้ใน `bun.lock` และ `package-lock.json` ให้

```
sha256  93b5b5ddff27b059b6c0276cd1de3618779cd9a27f96f156bd9fedf79f43a80c
```

### Assets

แพ็กเกจไม่ได้ bundle WASM engine กับฟอนต์มาด้วย ไฟล์เหล่านี้ copy มาไว้ที่
`public/report-designer/` (`report_wasm_bg.wasm`, `fonts/sarabun/`) ตอนใช้งานให้ส่ง
`assetBaseUrl="/report-designer/"`:

```tsx
import { ReportDesigner } from '@carmen/report-designer'
import '@carmen/report-designer/style.css'

<ReportDesigner assetBaseUrl="/report-designer/" dataSources={sources} onSave={save} />
```

### วิธีอัปเกรดเวอร์ชัน

```bash
gh release download v<new> -R CarmenSoftware-organization/carmen-report-designer -p '*.tgz' -D vendor
shasum -a 256 vendor/carmen-report-designer-<new>.tgz   # เทียบกับ release notes แล้วจดลง README นี้
rm vendor/carmen-report-designer-0.1.0.tgz
bun add @carmen/report-designer@file:./vendor/carmen-report-designer-<new>.tgz
npm install --package-lock-only                          # ให้ package-lock.json ตรงกัน (job verify-npm ใช้ npm ci)
rm -rf public/report-designer && mkdir -p public/report-designer
cp -R node_modules/@carmen/report-designer/dist/lib/assets/ public/report-designer/   # wasm ต้องตรงกับเวอร์ชันแพ็กเกจ
```
