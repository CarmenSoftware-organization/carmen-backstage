import {
  LayoutDashboard, Puzzle, ToggleLeft,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TKey } from '../../i18n/types';
import type { NavItem } from '../Sidebar';
import type { FeatureState } from '../../constants/featureFlags';
import { BACKSTAGE_SCOPED_RECORD } from '../../utils/permissions';
import { installedPlugins, pluginNavItems } from '../../plugins/registry';
import { orderRows } from '../../plugins/orderRows';

/**
 * ลำดับกลุ่มเมนู — กลุ่มที่ไม่อยู่ในรายการจะต่อท้ายสุด · Sidebar group order; unknown groups go last.
 */
export const NAV_GROUP_ORDER: readonly TKey[] = [
  'navGroup.organization',
  'navGroup.licenseManagement',
  'navGroup.content',
  'navGroup.analytics',
  'navGroup.scheduling',
  'navGroup.backstage',
  'navGroup.ai',
  'navGroup.database',
];

/**
 * เมนูที่ core เป็นเจ้าของเอง — ที่เหลือทั้งหมดมาจาก plugin (`src/plugins/<id>/plugin.ts`)
 * Rows core owns. Every other row comes from an installed plugin.
 */
const CORE_BACKSTAGE_NAV_ITEMS: NavItem[] = [
  { path: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  // ไม่มี feature โดยเจตนา — สวิตช์ที่ปิดตัวเองได้จะเปิดกลับไม่ได้อีกจากหน้าจอ
  // Deliberately ungated: a switch that could hide itself could never be restored from the UI.
  { path: '/backstage/features', labelKey: 'nav.featureFlags', icon: ToggleLeft, permission: 'feature_flag.manage', groupKey: 'navGroup.backstage', order: 70 },
  // core เหมือน Feature Flags: ถ้าอยู่ใน plugin จะถอด plugin ตัวที่ใช้เปิด plugin อื่นทิ้งได้
  // Core for the same reason: the page that turns plugins on cannot itself be a plugin.
  { path: '/backstage/plugins', labelKey: 'nav.plugins', icon: Puzzle, superAdminOnly: true, groupKey: 'navGroup.backstage', order: 75 },
];

/**
 * เมนูของ core + plugin เรียงตามกลุ่ม (`NAV_GROUP_ORDER`) แล้วตาม `order` ในกลุ่ม
 * Core rows plus every installed plugin's rows, sorted by group then `order`.
 */
/** เมนูทั้งหมด (core + plugin) — ฟังก์ชันเพราะ plugin ลงทะเบียนตอนบูต · Every row; plugins register at boot. */
let navMemo: { plugins: number; rows: NavItem[] } | null = null;
export function allBackstageNavItems(): NavItem[] {
  // same array every call once boot is done (stable identity for hook deps)
  const plugins = installedPlugins().length;
  if (!navMemo || navMemo.plugins !== plugins) {
    navMemo = { plugins, rows: orderRows([...CORE_BACKSTAGE_NAV_ITEMS, ...pluginNavItems()], NAV_GROUP_ORDER) };
  }
  return navMemo.rows;
}

/**
 * The order the sidebar puts resources in, derived from the nav itself so the two can
 * never drift: a role's permission list reads top-to-bottom in the same order as the menu
 * the reader just came from. Several nav items share one resource (Clusters and Business
 * Units are both `cluster.read`) — first appearance wins.
 */
const NAV_RESOURCE_ORDER: string[] = (() => {
  const order: string[] = [];
  for (const item of allBackstageNavItems()) {
    if (!item.permission) continue;
    const resource = item.permission.split('.')[0];
    if (!order.includes(resource)) order.push(resource);
  }
  return order;
})();

/**
 * Sort rank for a permission resource. Resources with no menu entry of their own
 * (`rbac`, `license`) rank after every menu-backed one and, because `Array.sort` is
 * stable, keep catalog order among themselves.
 */
export const resourceRank = (resource: string): number => {
  const i = NAV_RESOURCE_ORDER.indexOf(resource);
  return i === -1 ? NAV_RESOURCE_ORDER.length : i;
};

/** What the sidebar calls a permission resource: its section, its label, its icon. */
export interface ResourceNavMeta {
  groupKey?: TKey;
  labelKey: TKey;
  icon: LucideIcon;
}

/**
 * The menu entry that stands for a permission resource — first appearance wins, exactly as
 * in `resourceRank`, so a role's grant can be read in the sidebar's own words and sections
 * without a second mapping to keep in sync. `undefined` for a resource with no menu entry.
 */
export const resourceNavMeta = (resource: string): ResourceNavMeta | undefined => {
  const item = allBackstageNavItems().find((i) => i.permission?.split('.')[0] === resource);
  return item ? { groupKey: item.groupKey, labelKey: item.labelKey, icon: item.icon } : undefined;
};

/** The platform-administration navigation, filtered to what this user may reach. */
export function buildBackstageNav(opts: {
  hasPermission: (key: string, opts?: { clusterId?: string }) => boolean;
  isSuperAdmin: boolean;
  /** สถานะฟีเจอร์จาก FeatureFlagContext — ผู้เรียกต้องส่งมาเสมอ */
  flagOf: (key: string) => FeatureState;
}): NavItem[] {
  return allBackstageNavItems().filter(
    (item) =>
      (!item.permission ||
        opts.hasPermission(
          item.permission,
          item.widePermission ? { clusterId: BACKSTAGE_SCOPED_RECORD } : undefined,
        )) &&
      (!item.superAdminOnly || opts.isSuperAdmin) &&
      // `hide` เท่านั้นที่ตัดทิ้ง ส่วน `inactive` ต้องคงลำดับเดิมไว้ — Sidebar จัดกลุ่มจากแถวที่
      // groupKey ซ้ำกันติด ๆ การตัดรายการกลางกลุ่มออกจึงทำให้กลุ่มเดียวแตกเป็นสองหัวข้อได้
      // Only `hide` removes the row; dropping one mid-group would split its heading in two.
      (!item.feature || opts.flagOf(item.feature) !== 'hide'),
  ).map((item) =>
    item.feature && opts.flagOf(item.feature) === 'inactive'
      ? { ...item, comingSoon: true }
      : item,
  );
}
