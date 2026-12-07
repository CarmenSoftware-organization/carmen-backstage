import type { TKey } from '../i18n/types';
import { installedPlugins, pluginFeatures } from '../plugins/registry';
import { orderRows } from '../plugins/orderRows';

/**
 * สถานะของฟีเจอร์หนึ่งตัว
 * - `active`   ใช้งานได้ตามปกติ
 * - `inactive` เห็นเมนูแต่กดไม่ได้ เข้าทาง URL ตรงจะเจอหน้า "กำลังพัฒนา"
 * - `hide`     ไม่เห็นเลย ทั้งเมนูและเส้นทาง (เข้า URL ตรงจะเจอ 404)
 *
 * สะกดตรงกับ enum ฝั่ง backend (FeatureFlagsConfigSchema ใน micro-cluster) เป๊ะ ๆ
 * These three strings are the wire contract with the backend enum — do not rename them.
 */
export type FeatureState = 'active' | 'inactive' | 'hide';

export const FEATURE_STATES: readonly FeatureState[] = ['active', 'inactive', 'hide'];

/**
 * นิยามฟีเจอร์หนึ่งรายการในแค็ตตาล็อก
 * One catalog entry.
 */
export interface FeatureDefinition {
  /** คีย์ที่ส่งขึ้น backend — snake_case ตรงกับ regex ฝั่ง server `/^[a-z][a-z0-9_]*$/` */
  key: string;
  /** ป้ายชื่อที่หน้าตั้งค่าแสดง ใช้คีย์ nav เดิมซ้ำเพื่อไม่ให้ชื่อในเมนูกับในหน้าตั้งค่าเพี้ยนกัน */
  labelKey: TKey;
  /** กลุ่มเดียวกับ sidebar เพื่อให้หน้าตั้งค่าเรียงตามลำดับที่ผู้ดูแลเพิ่งเห็นในเมนู */
  groupKey: TKey;
  /** ค่าที่ใช้เมื่ออ่านจาก backend ไม่สำเร็จหรือ backend ยังไม่มีคีย์นี้ */
  defaultState: FeatureState;
  /** ลำดับภายในกลุ่มบนหน้าสวิตช์ฟีเจอร์ (น้อยมาก่อน) · Position inside the group, lower first */
  order?: number;
}

/**
 * แหล่งความจริงเดียวว่ามีฟีเจอร์อะไรให้เปิด/ปิดได้บ้าง — เป็นของ frontend ทั้งหมด backend เก็บแค่
 * แมป key→state แบบฟรีฟอร์ม การเพิ่มฟีเจอร์ใหม่จึงไม่ต้อง deploy backend ก่อน
 * The single source of truth for what can be gated. The backend stores a free-form map only.
 *
 * ค่าตั้งต้นเป็น `active` ทุกตัวโดยเจตนา: การ deploy ต้องไม่ซ่อนอะไรเองโดยไม่มีคนสั่ง
 * All default to active on purpose: a deploy must never hide anything on its own.
 *
 * ข้อยกเว้นเดียวคือ `license_ai_credit` (`hide`) — เจ้าของสั่งให้ซ่อนไว้ตั้งแต่ deploy แรก (2026-11-19)
 * เพราะ backend ยังไม่มีผู้ใช้เครดิตจริง (OCR ยังไม่เรียก reserve) เปิดได้ที่ /backstage/features
 * The one exception is `license_ai_credit`, hidden by the owner's call until an OCR feature consumes it.
 *
 * `license_storage_quota` (`hide`) ก็เป็นคำสั่งเจ้าของ (2026-11-19): โควตา DB ยังไม่พร้อมขายและยังไม่กำหนดขนาด
 * ระหว่างที่ไม่ใช่ `active` หน้าจอซ่อนโควตา DB (ขนาดที่ใช้ยังโชว์) และ gateway ถือว่าโควตา DB ไม่จำกัด
 * — flag ตัวแรกที่มีผลกับ backend ด้วย · spec docs/superpowers/specs/2026-11-19-hide-db-quota-design.md
 * `license_storage_quota` is the owner's call too: while not active the DB quota is hidden and unlimited.
 *
 * หน้าที่จงใจไม่มี flag เพราะปิดแล้วแอปเข้าไม่ถึงหรือปิดตัวเอง:
 * /dashboard · /backstage/features · /profile · /changelog · /login · / · /403 · /404
 * Deliberately ungated: closing any of them would lock the app or the switch itself.
 *
 * แถวเรียงตามกลุ่ม (`CATALOG_GROUP_ORDER`) แล้วตาม `order` — กลุ่มเดียวกันจึงอยู่ติดกันเสมอ
 *
 * ฟีเจอร์ที่ core เป็นเจ้าของเอง — ตอนนี้ว่าง: ทุกฟีเจอร์มากับ plugin (`src/plugins/<id>/plugin.ts`)
 * Features core owns itself. Empty today: every feature ships with a plugin.
 */
const CORE_FEATURE_CATALOG: readonly FeatureDefinition[] = [];

/**
 * ลำดับกลุ่มในหน้าสวิตช์ฟีเจอร์ (ต่างจาก sidebar เล็กน้อยโดยเจตนา: เป็นลำดับเดิมของหน้านี้)
 * Group order of the Feature Flags page.
 */
const CATALOG_GROUP_ORDER: readonly TKey[] = [
  'navGroup.organization',
  'navGroup.licenseManagement',
  'navGroup.content',
  'navGroup.ai',
  'navGroup.analytics',
  'navGroup.scheduling',
  'navGroup.backstage',
  'navGroup.database',
  'navGroup.clusterAdmin',
];

/**
 * แค็ตตาล็อกเต็ม: ของ core + ของ plugin ที่ติดตั้ง — เป็นฟังก์ชันเพราะ plugin ลงทะเบียนตอนบูต (ไม่ใช่ตอน import)
 * Core features plus every installed plugin's. A function, not a constant: plugins register at boot,
 * after this module is imported.
 */
let catalogMemo: { plugins: number; rows: readonly FeatureDefinition[] } | null = null;
export function getFeatureCatalog(): readonly FeatureDefinition[] {
  // same array every call once boot is done (stable identity for hook deps)
  const plugins = installedPlugins().length;
  if (!catalogMemo || catalogMemo.plugins !== plugins) {
    catalogMemo = { plugins, rows: orderRows([...CORE_FEATURE_CATALOG, ...pluginFeatures()], CATALOG_GROUP_ORDER) };
  }
  return catalogMemo.rows;
}

/**
 * คีย์นี้อยู่ในแค็ตตาล็อกหรือไม่ — ใช้แยก "คีย์กำพร้า" ที่ค้างใน DB ออกจากคีย์ที่ยังใช้อยู่
 * Whether the catalog knows this key; the Feature Flags page uses it to spot orphaned rows.
 * @param key - คีย์ที่ได้จาก backend
 * @returns true เมื่อคีย์อยู่ในแค็ตตาล็อก
 */
export function isFeatureKey(key: string): boolean {
  return getFeatureCatalog().some((f) => f.key === key);
}

/**
 * แมปค่าตั้งต้นของทุกฟีเจอร์ — ใช้เป็นฐานที่ค่าจาก backend มาทับทีละคีย์
 * The in-code baseline the backend map is layered on top of, key by key.
 */
export function getDefaultFeatureStates(): Record<string, FeatureState> {
  return Object.fromEntries(getFeatureCatalog().map((f) => [f.key, f.defaultState]));
}

/**
 * คีย์ flag ที่คุมโควตา DB ของใบ STQ — ต้องตรงกับ `DB_QUOTA_FLAG_KEY` ใน gateway (storage-quota.service.ts)
 * The flag gating the STQ database quota; must equal the gateway's `DB_QUOTA_FLAG_KEY`.
 */
export const DB_QUOTA_FLAG = 'license_storage_quota';
