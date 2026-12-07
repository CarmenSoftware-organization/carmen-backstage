import { lazy } from 'react';
import { Users, ShieldCheck, UserCog, ShieldAlert } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Users & Access plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const plugin: BackstagePlugin = {
  id: 'users_access',
  name: 'Users & Access',
  version: '1.0.0',
  routes: [
    {
      path: '/users',
      component: lazy(() => import('./pages/UserManagement')),
      requiredPermission: 'user.read',
      feature: 'users',
    },
    {
      path: '/users/new',
      component: lazy(() => import('./pages/UserEdit')),
      requiredPermission: 'user.create',
      feature: 'users',
    },
    {
      path: '/users/:id/edit',
      component: lazy(() => import('./pages/UserEdit')),
      requiredPermission: 'user.update',
      feature: 'users',
    },
    {
      path: '/backstage/roles',
      component: lazy(() => import('./pages/RoleManagement')),
      requiredPermission: 'backstage_role.read',
      feature: 'backstage_roles',
    },
    {
      path: '/backstage/roles/new',
      component: lazy(() => import('./pages/RoleEdit')),
      requiredPermission: 'backstage_role.create',
      feature: 'backstage_roles',
    },
    {
      path: '/backstage/roles/:id/edit',
      component: lazy(() => import('./pages/RoleEdit')),
      requiredPermission: 'backstage_role.update',
      feature: 'backstage_roles',
    },
    {
      path: '/backstage/category-permissions',
      component: lazy(() => import('./pages/PermissionCatalog')),
    },
    {
      path: '/backstage/super-admins',
      component: lazy(() => import('./pages/SuperAdminManagement')),
      requireSuperAdmin: true,
      feature: 'super_admins',
    },
    {
      path: '/backstage/user-backstage',
      component: lazy(() => import('./pages/UserBackstageManagement')),
      requiredPermission: 'user_backstage.read',
      feature: 'user_backstage',
    },
    {
      path: '/backstage/user-backstage/:userId',
      component: lazy(() => import('./pages/UserBackstageEdit')),
      requiredPermission: 'user_backstage.read',
      feature: 'user_backstage',
    },
  ],
  nav: [
    { path: '/users', labelKey: 'nav.users', icon: Users, permission: 'user.read', groupKey: 'navGroup.organization', feature: 'users', order: 30 },
    { path: '/backstage/roles', labelKey: 'nav.backstageRoles', icon: ShieldCheck, permission: 'backstage_role.read', groupKey: 'navGroup.backstage', feature: 'backstage_roles', dividerBefore: true, order: 40 },
    { path: '/backstage/user-backstage', labelKey: 'nav.userBackstage', icon: UserCog, permission: 'user_backstage.read', groupKey: 'navGroup.backstage', feature: 'user_backstage', order: 50 },
    { path: '/backstage/super-admins', labelKey: 'nav.superAdmins', icon: ShieldAlert, superAdminOnly: true, groupKey: 'navGroup.backstage', feature: 'super_admins', dividerBefore: true, order: 60 },
  ],
  features: [
    { key: 'users', labelKey: 'nav.users', groupKey: 'navGroup.organization', defaultState: 'active', order: 30 },
    { key: 'backstage_roles', labelKey: 'nav.backstageRoles', groupKey: 'navGroup.backstage', defaultState: 'active', order: 40 },
    { key: 'super_admins', labelKey: 'nav.superAdmins', groupKey: 'navGroup.backstage', defaultState: 'active', order: 45 },
    { key: 'user_backstage', labelKey: 'nav.userBackstage', groupKey: 'navGroup.backstage', defaultState: 'active', order: 50 },
  ],
};

export default plugin;
