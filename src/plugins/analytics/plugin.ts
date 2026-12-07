import { lazy } from 'react';
import { BarChart3, MousePointerClick } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Analytics plugin — สถิติการใช้งานและรายการ activity event
 * Usage analytics and the activity-event log, packaged as one removable plugin.
 *
 * ถอดออกได้โดยลบบรรทัดนี้ใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const analyticsPlugin: BackstagePlugin = {
  id: 'analytics',
  name: 'Analytics',
  version: '1.0.0',
  routes: [
    {
      path: '/analytics',
      component: lazy(() => import('./pages/UsageAnalytics')),
      requiredPermission: 'activity_event.read',
      feature: 'usage_analytics',
    },
    {
      path: '/activity-events',
      component: lazy(() => import('./pages/ActivityEventManagement')),
      requiredPermission: 'activity_event.detail',
      feature: 'activity_events',
    },
  ],
  // ต้องอยู่ติดกันตามลำดับนี้ — mergeByGroup ต่อแถวที่สองท้ายแถวแรกในกลุ่มเดียวกัน
  nav: [
    { path: '/analytics', labelKey: 'nav.usageAnalytics', icon: BarChart3, permission: 'activity_event.read', groupKey: 'navGroup.analytics', feature: 'usage_analytics' },
    { path: '/activity-events', labelKey: 'nav.activityEvents', icon: MousePointerClick, permission: 'activity_event.detail', groupKey: 'navGroup.analytics', feature: 'activity_events' },
  ],
  features: [
    { key: 'usage_analytics', labelKey: 'nav.usageAnalytics', groupKey: 'navGroup.analytics', defaultState: 'active' },
    { key: 'activity_events', labelKey: 'nav.activityEvents', groupKey: 'navGroup.analytics', defaultState: 'active' },
  ],
};

export default analyticsPlugin;
