# ตั้งค่าลายเซ็น plugin บนเครื่องใหม่ · Plugin signing setup on a new machine

คู่มือนี้ตอบคำถามเดียว: **ถ้าจะติดตั้งหรือ pack plugin บนเครื่องอื่น ต้องตั้งค่าลายเซ็นยังไง**
ภาพรวมของระบบ plugin ดูที่ [runtime-plugins.md](runtime-plugins.md)

- เครื่องที่ **ติดตั้ง** plugin (server backend) ใส่แค่ **public key**
- เครื่องที่ **pack** zip ต้องมี **private key**

```mermaid
flowchart LR
  A["เครื่อง pack zip<br/>(มี private key)"] -->|zip ที่เซ็นแล้ว| B["Server backend<br/>(มีแค่ public key)"]
  B -->|ตรวจลายเซ็นผ่าน| C["ติดตั้งที่ /backstage/plugins"]
```

## คีย์ที่ใช้อยู่ตอนนี้

| รายการ | ค่า |
|---|---|
| keyId | `carmen-2026` |
| อัลกอริทึม | Ed25519 |
| private key | `~/.carmen/plugin-signing-key.pem` บนเครื่องที่สร้างคีย์ (ห้าม commit) |
| key id file | `~/.carmen/plugin-signing-key.id` |
| public key | `~/.carmen/plugin-signing-key.pub.pem` (แชร์ได้) |

Public key ของ `carmen-2026`:

```
-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAYO1GNYFFSutq5T9euCM0P7lKSgzy6Y0NpPjbP9Pki0c=
-----END PUBLIC KEY-----
```

## 1. Server ใหม่ที่จะติดตั้ง plugin (UAT, Production ฯลฯ)

ทำครั้งเดียวต่อ server

1. **ใส่ public key ให้ gateway** ใน `apps/backend-gateway/.env` (repo `carmen-turborepo-backend`) เป็น JSON บรรทัดเดียว
   คีย์คือ `keyId` ค่าคือ PEM ที่แทนขึ้นบรรทัดด้วย `\n`:

   ```
   BACKSTAGE_PLUGIN_PUBLIC_KEYS='{"carmen-2026":"-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAYO1GNYFFSutq5T9euCM0P7lKSgzy6Y0NpPjbP9Pki0c=\n-----END PUBLIC KEY-----"}'
   ```

   - Production deploy ผ่าน Cloud Build: ใส่ค่านี้ในตัวแปรของ Cloud Run หรือ Secret Manager แทนไฟล์ `.env`
   - ถ้าไม่ตั้งค่านี้ backend จะปฏิเสธทุก zip ที่อัปโหลด

2. **รัน migration ของ backstage schema** (ตาราง `tb_backstage_plugin` และการเปลี่ยนชื่อสิทธิ์):

   ```sh
   cd packages/prisma-shared-schema-backstage
   npx prisma migrate deploy
   ```

3. **restart gateway** (บน DEV: `./scripts/start-dev.sh restart gateway`)

4. **build หน้า Backstage ในโหมด runtime**: ตั้ง `REACT_APP_PLUGIN_MODE=runtime` ตอน build
   (DEV ใช้ repo variable `DEV_PLUGIN_MODE`; ย้อนกลับได้ด้วย `bundled`)

5. **อัปโหลด zip** ที่ `/backstage/plugins` (super admin เท่านั้น) แล้วกด **Turn on**

ตรวจว่าใช้ได้: หน้า `/backstage/plugins` ต้องขึ้น **Active · Loaded** ทุกตัวที่เปิด และไม่มีกล่อง Failed

## 2. เครื่อง developer อีกเครื่องที่ต้อง pack zip

| ทาง | ทำยังไง | ข้อดี / ข้อควรระวัง |
|---|---|---|
| **สร้างคีย์ใหม่ (แนะนำ)** | `bun run plugin:keygen <keyId>` แล้วเพิ่ม public key ที่ได้ลงใน `BACKSTAGE_PLUGIN_PUBLIC_KEYS` ของทุก server | แต่ละคนมีคีย์ของตัวเอง ถ้าคีย์หลุดลบ keyId นั้นออกได้ทันทีโดยไม่กระทบคนอื่น |
| **ใช้คีย์เดิม** | copy `plugin-signing-key.pem` และ `plugin-signing-key.id` ไปไว้ที่ `~/.carmen/` ของเครื่องใหม่ | ไม่ต้องแก้ server แต่ต้องส่ง private key ผ่านช่องทางปลอดภัย (password manager) เท่านั้น |

ตัวอย่างหลายคีย์ใน server:

```
BACKSTAGE_PLUGIN_PUBLIC_KEYS='{"carmen-2026":"-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----","dev-somchai":"-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"}'
```

แล้ว pack ตามปกติ:

```sh
bun run plugin:pack aiPurchaseRequestPriceFinder   # ตัวเดียว
bun run plugin:pack --all                          # ทุกตัว → dist/plugins/*.zip
```

## 3. Pack ใน CI (GitHub Actions)

ไม่ต้องมีไฟล์ใน `~/.carmen` ตัว packer อ่านจาก env ได้:

| env | ค่า |
|---|---|
| `CARMEN_PLUGIN_SIGNING_KEY` | เนื้อหา PEM ของ private key (เก็บเป็น GitHub Secret) |
| `CARMEN_PLUGIN_KEY_ID` | keyId เช่น `carmen-2026` |

## 4. เปลี่ยนคีย์ (rotate)

1. สร้างคีย์ใหม่ด้วย `bun run plugin:keygen carmen-2027`
2. **เพิ่ม** public key ใหม่ลงใน `BACKSTAGE_PLUGIN_PUBLIC_KEYS` ของทุก server (เก็บของเก่าไว้ก่อน) แล้ว restart gateway
3. pack และอัปโหลด plugin ทุกตัวใหม่ด้วยคีย์ใหม่
4. เมื่อไม่มี plugin ที่เซ็นด้วยคีย์เก่าเหลือแล้ว ค่อยลบ keyId เก่าออก

## กฎความปลอดภัย

- **ห้าม** commit private key, ห้ามส่งทางแชทหรืออีเมล
- **Backup** `~/.carmen/plugin-signing-key.pem` ไว้ที่ปลอดภัย ถ้าหายต้อง rotate คีย์และ pack ใหม่ทุกตัว
- ถ้าสงสัยว่าคีย์หลุด: ลบ keyId นั้นออกจาก `BACKSTAGE_PLUGIN_PUBLIC_KEYS` แล้ว restart gateway ทันที

## แก้ปัญหา

| อาการ | สาเหตุที่พบบ่อย | วิธีแก้ |
|---|---|---|
| อัปโหลดแล้วขึ้น signature ไม่ผ่าน / unknown key | server ไม่มี keyId ที่ zip ใช้ | เพิ่ม public key ของ keyId นั้นแล้ว restart gateway |
| `plugin:pack` บอกไม่มี signing key | ไม่มีไฟล์ใน `~/.carmen` และไม่ได้ตั้ง env | ทำข้อ 2 หรือ 3 |
| ขึ้น Active แต่ Not loaded | หน้าเว็บยังเป็นโหมด `bundled` หรือยังไม่ได้ reload | ตรวจ `REACT_APP_PLUGIN_MODE=runtime` แล้ว reload |
| ขึ้น Failed: host version | plugin ต้องการ host คนละช่วงเวอร์ชัน | build host ให้ตรง `requires.host` หรือ pack plugin ใหม่ |
