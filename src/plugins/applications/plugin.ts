import { lazy } from 'react';
import { AppWindow } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Applications plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const plugin: BackstagePlugin = {
  id: 'applications',
  name: 'Applications',
  version: '1.0.0',
  routes: [
    {
      path: '/applications',
      component: lazy(() => import('./pages/ApplicationManagement')),
      requiredPermission: 'application.read',
      feature: 'applications',
    },
    {
      path: '/applications/new',
      component: lazy(() => import('./pages/ApplicationEdit')),
      requiredPermission: 'application.create',
      feature: 'applications',
    },
    {
      path: '/applications/:id/edit',
      component: lazy(() => import('./pages/ApplicationEdit')),
      requiredPermission: 'application.update',
      feature: 'applications',
    },
  ],
  nav: [
    { path: '/applications', labelKey: 'nav.applications', icon: AppWindow, permission: 'application.read', groupKey: 'navGroup.backstage', feature: 'applications', after: '/backstage/configs' },
  ],
  features: [
    { key: 'applications', labelKey: 'nav.applications', groupKey: 'navGroup.backstage', defaultState: 'active', before: 'backstage_config' },
  ],
};

export default plugin;
