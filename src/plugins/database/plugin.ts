import { lazy } from 'react';
import { DatabaseBackup, Database, Layers, Server } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Database plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const plugin: BackstagePlugin = {
  id: 'database',
  name: 'Database',
  version: '1.0.0',
  routes: [
    {
      path: '/backstage/migrations',
      component: lazy(() => import('./pages/BackstageMigrationManagement')),
      requireSuperAdmin: true,
      feature: 'backstage_migrations',
    },
    {
      path: '/sql-workbench',
      component: lazy(() => import('./pages/sqlWorkbench/SqlWorkbench')),
      requiredPermission: 'sql_workbench.read',
      feature: 'sql_workbench',
    },
    {
      path: '/db-objects',
      component: lazy(() => import('./pages/dbObjectFleet/DbObjectFleet')),
      requiredPermission: 'sql_workbench.read',
      feature: 'sql_workbench',
    },
    {
      path: '/backstage/database-pools',
      component: lazy(() => import('./pages/DatabasePoolManagement')),
      requiredPermission: 'database_pool.read',
      feature: 'database_pools',
    },
    {
      path: '/backstage/database-pools/new',
      component: lazy(() => import('./pages/DatabasePoolEdit')),
      requiredPermission: 'database_pool.read',
      feature: 'database_pools',
    },
    {
      path: '/backstage/database-pools/:id/edit',
      component: lazy(() => import('./pages/DatabasePoolEdit')),
      requiredPermission: 'database_pool.read',
      feature: 'database_pools',
    },
  ],
  nav: [
    { path: '/backstage/migrations', labelKey: 'nav.backstageMigrations', icon: DatabaseBackup, superAdminOnly: true, groupKey: 'navGroup.database', feature: 'backstage_migrations' },
    { path: '/sql-workbench', labelKey: 'nav.sqlWorkbench', icon: Database, permission: 'sql_workbench.read', groupKey: 'navGroup.database', feature: 'sql_workbench' },
    { path: '/db-objects', labelKey: 'nav.dbObjectFleet', icon: Layers, permission: 'sql_workbench.read', groupKey: 'navGroup.database', feature: 'sql_workbench' },
    { path: '/backstage/database-pools', labelKey: 'nav.databasePools', icon: Server, permission: 'database_pool.read', groupKey: 'navGroup.database', feature: 'database_pools' },
  ],
  features: [
    { key: 'backstage_migrations', labelKey: 'nav.backstageMigrations', groupKey: 'navGroup.database', defaultState: 'active' },
    { key: 'sql_workbench', labelKey: 'nav.sqlWorkbench', groupKey: 'navGroup.database', defaultState: 'active' },
    { key: 'database_pools', labelKey: 'nav.databasePools', groupKey: 'navGroup.database', defaultState: 'active' },
  ],
};

export default plugin;
