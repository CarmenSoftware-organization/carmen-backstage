import { lazy } from 'react';
import { DatabaseZap, Sprout, FileSpreadsheet } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Tenant Operations plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const plugin: BackstagePlugin = {
  id: 'tenant_ops',
  name: 'Tenant Operations',
  version: '1.0.0',
  routes: [
    {
      path: '/tenant-migrations',
      component: lazy(() => import('./pages/TenantMigrationManagement')),
      requiredPermission: 'tenant_migration.read',
      feature: 'tenant_migrations',
    },
    {
      path: '/tenant-seeds',
      component: lazy(() => import('./pages/TenantSeedManagement')),
      requiredPermission: 'tenant_seed.read',
      feature: 'tenant_seeds',
    },
    {
      path: '/tenant-imports',
      component: lazy(() => import('./pages/TenantImportWizard')),
      requiredPermission: 'data_import.manage',
      feature: 'tenant_imports',
    },
  ],
  nav: [
    { path: '/tenant-migrations', labelKey: 'nav.tenantMigrations', icon: DatabaseZap, permission: 'tenant_migration.read', groupKey: 'navGroup.organization', feature: 'tenant_migrations', parentPath: '/business-units', before: '/users' },
    { path: '/tenant-seeds', labelKey: 'nav.tenantSeeds', icon: Sprout, permission: 'tenant_seed.read', groupKey: 'navGroup.organization', feature: 'tenant_seeds', parentPath: '/business-units', before: '/users' },
    { path: '/tenant-imports', labelKey: 'nav.dataImport', icon: FileSpreadsheet, permission: 'data_import.manage', groupKey: 'navGroup.organization', feature: 'tenant_imports', parentPath: '/business-units', before: '/users' },
  ],
  features: [
    { key: 'tenant_migrations', labelKey: 'nav.tenantMigrations', groupKey: 'navGroup.organization', defaultState: 'active', before: 'users' },
    { key: 'tenant_seeds', labelKey: 'nav.tenantSeeds', groupKey: 'navGroup.organization', defaultState: 'active', before: 'users' },
    { key: 'tenant_imports', labelKey: 'nav.dataImport', groupKey: 'navGroup.organization', defaultState: 'active', before: 'users' },
  ],
};

export default plugin;
