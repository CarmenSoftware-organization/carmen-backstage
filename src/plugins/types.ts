import type { ComponentType, LazyExoticComponent } from 'react';
import type { NavItem } from '../components/Sidebar';
import type { FeatureDefinition } from '../constants/featureFlags';
import type { Anchor } from './mergeByGroup';

/**
 * เส้นทางหนึ่งเส้นที่ plugin ลงทะเบียน — core ห่อด้วย `<PrivateRoute>` ให้เอง
 * One route a plugin registers. Core wraps it in `<PrivateRoute>`; a plugin never builds its own guard.
 */
export interface PluginRoute {
  path: string;
  /** โหลดแบบ lazy เสมอ เพื่อให้ plugin ที่ไม่ได้เปิดไม่เพิ่มขนาด bundle แรก */
  component: LazyExoticComponent<ComponentType>;
  requiredPermission?: string;
  widePermission?: boolean;
  requireSuperAdmin?: boolean;
  /** คีย์ใน feature catalog — ใช้เปิด/ปิด plugin จากหน้า /backstage/features */
  feature?: string;
}

/**
 * Manifest ของ plugin หนึ่งตัว — คล้าย header ของ WordPress plugin + hook ที่มันเกาะ
 * A plugin's manifest: what it adds to each extension point of the core.
 *
 * Manifest ต้องไม่ import โค้ด runtime ของ core ที่อ่าน registry (backstageNav, featureFlags)
 * ใช้ได้แค่ `import type` — ไม่อย่างนั้น registry กับ core จะ import วนกัน
 * A manifest may only `import type` from core modules that read the registry, or the two import in a cycle.
 */
export interface BackstagePlugin {
  /** snake_case เฉพาะตัว เช่น `analytics` */
  id: string;
  /** ชื่อสำหรับนักพัฒนาอ่าน (หน้าจอใช้ labelKey ของ nav/feature) */
  name: string;
  version: string;
  routes: PluginRoute[];
  /** เส้นทางเก่าที่ต้องพาไปเส้นทางใหม่ (บุ๊กมาร์กเดิม) · Legacy paths redirected with `<Navigate replace>` */
  redirects?: { from: string; to: string }[];
  /** รายการเมนู sidebar — core แทรกเข้ากลุ่มตาม `groupKey` หรือตาม `after`/`before` (path ของแถว core) */
  nav?: (NavItem & Anchor)[];
  /** สวิตช์ฟีเจอร์ที่ plugin นำมาเอง — แสดงในหน้า /backstage/features · `after`/`before` อ้าง key ของ core */
  features?: (FeatureDefinition & Anchor)[];
}
