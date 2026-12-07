import { lazy } from 'react';
import { Newspaper, Megaphone, Mail } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Communications plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const plugin: BackstagePlugin = {
  id: 'communications',
  name: 'Communications',
  version: '1.0.0',
  routes: [
    {
      path: '/news',
      component: lazy(() => import('./pages/NewsManagement')),
      requiredPermission: 'news.read',
      feature: 'news',
    },
    {
      path: '/news/new',
      component: lazy(() => import('./pages/NewsEdit')),
      requiredPermission: 'news.create',
      feature: 'news',
    },
    {
      path: '/news/:id/edit',
      component: lazy(() => import('./pages/NewsEdit')),
      requiredPermission: 'news.update',
      feature: 'news',
    },
    {
      path: '/broadcasts',
      component: lazy(() => import('./pages/BroadcastManagement')),
      requiredPermission: 'broadcast.read',
      feature: 'broadcasts',
    },
    {
      path: '/broadcasts/new',
      component: lazy(() => import('./pages/BroadcastCompose')),
      requiredPermission: 'broadcast.send',
      feature: 'broadcasts',
    },
    {
      path: '/broadcasts/:id/edit',
      component: lazy(() => import('./pages/BroadcastEdit')),
      requiredPermission: 'broadcast.read',
      feature: 'broadcasts',
    },
    {
      path: '/backstage/email-settings',
      component: lazy(() => import('./pages/EmailSettingManagement')),
      requiredPermission: 'email_setting.read',
      feature: 'email_settings',
    },
  ],
  nav: [
    { path: '/news', labelKey: 'nav.news', icon: Newspaper, permission: 'news.read', groupKey: 'navGroup.content', feature: 'news', dividerBefore: true },
    { path: '/broadcasts', labelKey: 'nav.broadcasts', icon: Megaphone, permission: 'broadcast.read', groupKey: 'navGroup.content', feature: 'broadcasts' },
    { path: '/backstage/email-settings', labelKey: 'nav.emailSettings', icon: Mail, permission: 'email_setting.read', groupKey: 'navGroup.backstage', feature: 'email_settings', after: '/backstage/configs' },
  ],
  features: [
    { key: 'news', labelKey: 'nav.news', groupKey: 'navGroup.content', defaultState: 'active' },
    { key: 'broadcasts', labelKey: 'nav.broadcasts', groupKey: 'navGroup.content', defaultState: 'active' },
    { key: 'email_settings', labelKey: 'nav.emailSettings', groupKey: 'navGroup.backstage', defaultState: 'active', before: 'backstage_config' },
  ],
};

export default plugin;
