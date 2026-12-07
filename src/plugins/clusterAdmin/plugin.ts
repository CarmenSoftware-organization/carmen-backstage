import { lazy } from 'react';
import type { BackstagePlugin } from '../types';

/**
 * Cluster Admin plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
// หน้าฝั่งผู้ดูแล cluster (ลูกค้า) — เมนูของฝั่งนี้อยู่ใน core `components/nav/clusterAdminNav.ts`
const ClusterAdminEntry = lazy(() => import('./pages/clusterAdmin/ClusterAdminEntry'));
const ClusterProfile = lazy(() => import('./pages/clusterAdmin/ClusterProfile'));
const BusinessUnitList = lazy(() => import('./pages/clusterAdmin/BusinessUnitList'));
const BusinessUnitForm = lazy(() => import('./pages/clusterAdmin/BusinessUnitForm'));
const ClusterUsers = lazy(() => import('./pages/clusterAdmin/ClusterUsers'));
const ClusterAdminLicenses = lazy(() => import('./pages/clusterAdmin/ClusterAdminLicenses'));
const Profile = lazy(() => import('../../pages/Profile'));

const plugin: BackstagePlugin = {
  id: 'cluster_admin',
  name: 'Cluster Admin',
  version: '1.0.0',
  routes: [
    {
      path: '/cluster-admin',
      component: ClusterAdminEntry,
      guard: 'authed',
    },
    {
      path: '/cluster-admin/:clusterId/cluster',
      component: ClusterProfile,
      guard: 'clusterAdmin',
      feature: 'cluster_admin_cluster',
    },
    {
      path: '/cluster-admin/:clusterId/business-units',
      component: BusinessUnitList,
      guard: 'clusterAdmin',
      feature: 'cluster_admin_business_units',
    },
    {
      path: '/cluster-admin/:clusterId/business-units/:buId/edit',
      component: BusinessUnitForm,
      guard: 'clusterAdmin',
      feature: 'cluster_admin_business_units',
    },
    {
      path: '/cluster-admin/:clusterId/users',
      component: ClusterUsers,
      guard: 'clusterAdmin',
      feature: 'cluster_admin_users',
    },
    {
      path: '/cluster-admin/:clusterId/licenses',
      component: ClusterAdminLicenses,
      guard: 'clusterAdmin',
      feature: 'cluster_admin_licenses',
    },
    {
      path: '/cluster-admin/:clusterId/profile',
      component: Profile,
      guard: 'clusterAdmin',
    },
  ],
  features: [
    { key: 'cluster_admin_cluster', labelKey: 'nav.cluster', groupKey: 'navGroup.clusterAdmin', defaultState: 'active', order: 10 },
    { key: 'cluster_admin_business_units', labelKey: 'nav.businessUnits', groupKey: 'navGroup.clusterAdmin', defaultState: 'active', order: 20 },
    { key: 'cluster_admin_licenses', labelKey: 'nav.licenses', groupKey: 'navGroup.clusterAdmin', defaultState: 'active', order: 30 },
    { key: 'cluster_admin_users', labelKey: 'nav.users', groupKey: 'navGroup.clusterAdmin', defaultState: 'active', order: 40 },
  ],
};

export default plugin;
