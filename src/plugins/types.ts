import type { ComponentType } from 'react';
import type { NavItem } from '../components/Sidebar';
import type { FeatureDefinition } from '../constants/featureFlags';

/**
 * ตัวคุมทางเข้าที่ core ห่อให้ route ของ plugin
 * - `private` (ค่าเริ่มต้น) — `<PrivateRoute>` ตรวจสิทธิ์ backstage + feature
 * - `clusterAdmin` — `<ClusterAdminRoute>` สำหรับหน้าฝั่งผู้ดูแล cluster (`/cluster-admin/:clusterId/*`)
 * - `authed` — `<AuthedRoute>` แค่ต้องล็อกอิน
 * - `public` — ไม่ห่อเลย (ใช้กับ redirect ของ path เก่า)
 *
 * The guard core wraps a plugin route in. A plugin never builds its own guard.
 */
export type PluginRouteGuard = 'private' | 'clusterAdmin' | 'authed' | 'public';

/**
 * เส้นทางหนึ่งเส้นที่ plugin ลงทะเบียน · One route a plugin registers.
 */
export interface PluginRoute {
  path: string;
  /** ควรเป็น `lazy()` เพื่อให้ plugin ไม่เพิ่มขนาด bundle แรก · Prefer `lazy()` so a plugin adds nothing to the first bundle */
  component: ComponentType<any>;
  /** props ที่ส่งให้ component เช่น `{ mode: 'edit' }` · Props passed to the component */
  props?: Record<string, unknown>;
  /** ค่าเริ่มต้น `private` · Defaults to `private` */
  guard?: PluginRouteGuard;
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
  /**
   * รายการเมนู sidebar — วางตาม `groupKey` แล้วเรียงตาม `order` ในกลุ่ม (ต้องระบุ)
   * Sidebar rows, placed by `groupKey` and sorted by `order` (required) within the group.
   */
  nav?: (NavItem & { order: number })[];
  /** สวิตช์ฟีเจอร์ที่ plugin นำมาเอง — แสดงในหน้า /backstage/features เรียงตาม `order` */
  features?: (FeatureDefinition & { order: number })[];
}

/**
 * คำแปลที่ plugin นำมาเอง (โครงซ้อนแบบเดียวกับ catalog ของ core) · The translations a plugin ships.
 * `th` ต้องมีคีย์ครบเท่า `en` — แต่ละ plugin บังคับเองด้วย `th: typeof en`
 */
export interface PluginCatalogs {
  en: Record<string, unknown>;
  th: Record<string, unknown>;
}

/**
 * สิ่งที่ไฟล์ entry ของ plugin (`plugin.js` ใน zip) export ออกมา · What a runtime plugin's entry module exports.
 */
export interface PluginModule {
  plugin: BackstagePlugin;
  i18n?: PluginCatalogs;
}
