# @carmen/backstage-plugin-sdk

แพ็กเกจกลางที่ plugin ใช้คุยกับ host (แอปหลัก) แบบเดียวกับ API ที่ WordPress เปิดให้ plugin เรียก
plugin import ได้แค่ 3 อย่าง:

1. `@carmen/backstage-plugin-sdk` และ subpath ของมัน
2. npm package
3. ไฟล์ในโฟลเดอร์ของตัวเอง

ห้าม import ไฟล์ภายในของ host ตรงๆ เช่น `../../../components/ui/button`

```mermaid
flowchart LR
  P[plugin] -->|import| SDK["@carmen/backstage-plugin-sdk"]
  SDK --> CORE[ไฟล์ภายใน host: components / hooks / services / utils / …]
  P -. ห้าม .-> CORE
```

**ทำไมต้องมี:** ถ้า plugin zip ผูกกับ path ภายในของ host การย้ายหรือเปลี่ยนชื่อไฟล์ใน core แค่ไฟล์เดียวจะทำให้ zip ที่ติดตั้งไว้แล้วพัง
พอมี SDK กั้นไว้ host จะย้ายไฟล์ภายในได้อิสระ ขอแค่ให้ SDK ยัง export ชื่อเดิมอยู่

## Subpath

| import จาก | มีอะไร |
|---|---|
| `@carmen/backstage-plugin-sdk` | type ของ manifest (`BackstagePlugin`, `PluginRoute`, `NavItem`, `FeatureDefinition`) และ `SDK_VERSION` |
| `…/ui` | design system (`Button`, `Card`, `Dialog`, `DataTable`, …), โครงหน้า (`Layout`, `PageHeader`, `Can`) และ widget ที่ใช้ร่วมกัน |
| `…/hooks` | `useI18n`, `useAuth`, `useUnsavedChanges`, context ต่างๆ |
| `…/api` | HTTP client `api` และ service ที่หลาย plugin ใช้ร่วมกัน |
| `…/utils` | `getErrorDetail`, `cn`, permissions, CSV, docVersion, licence, … |
| `…/tenancy` | widget/hook ของ BU, cluster และ licence ที่ Organization, Licensing และ Cluster Admin ใช้ร่วมกัน |
| `…/types` | type ของโดเมน เช่น `Cluster`, `BusinessUnit`, `AiProvider` (export ทั้งหมดจาก `src/types`) |
| `…/i18n` | `Lang`, `TFunction`, `TKey`, `translate` |
| `…/pages` | ตัวโหลดหน้า core ที่ plugin เอาไปผูก route ได้ เช่น `lazy(loadProfilePage)` |

ซอร์สอยู่ที่ `src/sdk/` ซึ่ง `tsconfig.json`, `vite.config.mts` และ `vitest.config.mts` ชี้ชื่อแพ็กเกจมาที่โฟลเดอร์นี้

```ts
import type { BackstagePlugin } from '@carmen/backstage-plugin-sdk';
import { Layout, PageHeader, Button } from '@carmen/backstage-plugin-sdk/ui';
import { useI18n } from '@carmen/backstage-plugin-sdk/hooks';
import { api } from '@carmen/backstage-plugin-sdk/api';
import { getErrorDetail } from '@carmen/backstage-plugin-sdk/utils';
import type { AiProvider } from '@carmen/backstage-plugin-sdk/types';
```

**ชื่อที่ต่างจากใน core:** default export ทุกตัวใช้ชื่อแบบ named แทน (`Layout`, `Can`, `api`, …)
และมีฟังก์ชันที่ชื่อชนกันจึงตั้งชื่อใหม่:

| core | SDK |
|---|---|
| `utils/buLicense` `licenseStatus` / `isExpiringSoon` | `buLicenseStatus` / `isBuLicenseExpiringSoon` |
| `utils/clusterLicense` `licenseStatus` / `isExpiringSoon` | `clusterLicenseStatus` / `isClusterLicenseExpiringSoon` |

## กฎและตัวบังคับ

| ตัวตรวจ | ทำงานตอน | ผล |
|---|---|---|
| ESLint `carmen/plugin-sdk-only` (`eslint.config.mjs`) | `bun run lint`, `bun run build`, editor | error เมื่อ plugin import ไฟล์ host ด้วย path (`../…` หรือ `@/…`) |
| `scripts/plugins/build-plugin.ts` | `plugin:build` / `plugin:pack` | build zip ล้มเมื่อเจอ import แบบเดียวกัน |

plugin ทั้ง 13 ตัวย้ายมาใช้ SDK ครบแล้ว รายการ `scripts/plugins/sdk-legacy.json` จึงว่าง
ไฟล์นี้มีไว้ใส่ชื่อ plugin ที่รับมาจากภายนอกและยังไม่ได้ย้าย ตัวตรวจทั้งสองจะยกเว้นให้ plugin ที่อยู่ในรายการนี้ชั่วคราว
`vi.mock('../../../services/api')` ในไฟล์เทสต์ยังใช้ได้ตามเดิม เพราะ mock ที่ไฟล์ host ซึ่งอยู่หลัง SDK ก็ยังได้ผล

## ย้าย plugin มาใช้ SDK

```bash
bun run plugin:migrate-sdk <folder>      # แปลง import ทุกไฟล์ใน src/plugins/<folder>
```

1. รันคำสั่งด้านบน สคริปต์จะคงชื่อตัวแปรเดิมไว้ (`import { buLicenseStatus as licenseStatus }`) จึงไม่ต้องแก้บรรทัดอื่น
2. ถ้าสคริปต์บอกว่า *the SDK does not export …* ให้เพิ่มชื่อนั้นในไฟล์ `src/sdk/<sub>.ts`, ขึ้น minor ของ `SDK_VERSION` แล้วรันอีกรอบ
3. ถ้าเป็น `import('../../pages/…')` แบบ dynamic ให้เปลี่ยนเป็นตัวโหลดใน `…/pages` เอง
4. ลบชื่อโฟลเดอร์ออกจาก `sdk-legacy.json`
5. รัน `bun run typecheck && bun run lint && bun run test && bun run plugin:build <folder>`
6. ขึ้นเวอร์ชัน plugin, commit/push ใน submodule ก่อน แล้วค่อย commit pointer ใน host

## เวอร์ชัน (`src/sdk/version.ts`)

| เปลี่ยนอะไร | ขึ้นเวอร์ชัน |
|---|---|
| ลบ / เปลี่ยนชื่อ / เปลี่ยนความหมายของ export | **major**: zip เก่าที่ต้องการ major เดิมจะไม่ถูกโหลด |
| เพิ่ม export | minor |
| แก้บั๊กที่ไม่เปลี่ยนสัญญา | patch |

`plugin:pack` เขียน `requires.sdk: ">=<major>.<minor>.0 <<major+1>.0.0"` ไว้ใน `plugin.json` ตอนบูต
host จะเทียบค่านี้กับ `SDK_VERSION` ของตัวเอง ถ้าไม่เข้ากันจะไม่โหลด plugin นั้นและแสดงว่า *incompatible* ในหน้า Plugins

## ตอน runtime

ใน plugin zip ทุก import ของ SDK จะถูกแปลงเป็น `await __carmen.load("sdk/ui")` (`sdk` สำหรับ root)
host ลงทะเบียนไฟล์ `src/sdk/*.ts` ไว้ภายใต้ id เหล่านี้ (`src/plugins/runtime/shared.ts`)
ดังนั้น `requires.shared` ของ plugin ที่ย้ายแล้วจะเหลือแค่ id ไม่กี่ตัว
เช่น Organization ลดจาก 116 id `core/…` เหลือไม่กี่ id `sdk/…` และ AI Purchase Request Price Finder ลดจาก 20 เหลือ 4
รายละเอียดอื่นของระบบ runtime ดู [runtime-plugins.md](runtime-plugins.md)
