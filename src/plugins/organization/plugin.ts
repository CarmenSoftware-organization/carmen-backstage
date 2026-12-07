import { lazy } from 'react';
import { Network, Building2, Receipt } from 'lucide-react';
import type { BackstagePlugin } from '../types';

/**
 * Organization plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const ClusterManagement = lazy(() => import('./pages/ClusterManagement'));
const ClusterEdit = lazy(() => import('./pages/ClusterEdit'));
const BusinessUnitManagement = lazy(() => import('./pages/BusinessUnitManagement'));
const BusinessUnitEdit = lazy(() => import('./pages/BusinessUnitEdit'));
const CustomerManagement = lazy(() => import('./pages/CustomerManagement'));
const CustomerEdit = lazy(() => import('./pages/CustomerEdit'));

const plugin: BackstagePlugin = {
  id: 'organization',
  name: 'Organization',
  version: '1.0.0',
  routes: [
    {
      path: '/clusters',
      component: ClusterManagement,
      requiredPermission: 'cluster.read',
      feature: 'clusters',
    },
    {
      path: '/clusters/new',
      component: ClusterEdit,
      requiredPermission: 'cluster.create',
      feature: 'clusters',
    },
    {
      path: '/clusters/:id/edit',
      component: ClusterEdit,
      requiredPermission: 'cluster.update',
      feature: 'clusters',
    },
    {
      path: '/business-units',
      component: BusinessUnitManagement,
      requiredPermission: 'cluster.read',
      feature: 'business_units',
    },
    {
      path: '/business-units/new',
      component: BusinessUnitEdit,
      requiredPermission: 'cluster.create',
      feature: 'business_units',
    },
    {
      path: '/business-units/:id/edit',
      component: BusinessUnitEdit,
      requiredPermission: 'cluster.update',
      feature: 'business_units',
    },
    {
      path: '/customers',
      component: CustomerManagement,
      requiredPermission: 'customer.read',
      feature: 'customers',
    },
    {
      path: '/customers/new',
      component: CustomerEdit,
      requiredPermission: 'customer.manage',
      feature: 'customers',
    },
    {
      path: '/customers/:id/edit',
      component: CustomerEdit,
      requiredPermission: 'customer.read',
      feature: 'customers',
    },
  ],
  nav: [
    { path: '/clusters', labelKey: 'nav.clusters', icon: Network, permission: 'cluster.read', groupKey: 'navGroup.organization', feature: 'clusters', order: 10 },
    { path: '/business-units', labelKey: 'nav.businessUnits', icon: Building2, permission: 'cluster.read', groupKey: 'navGroup.organization', feature: 'business_units', order: 20 },
    { path: '/customers', labelKey: 'nav.customers', icon: Receipt, permission: 'customer.read', groupKey: 'navGroup.organization', feature: 'customers', order: 40 },
  ],
  features: [
    { key: 'clusters', labelKey: 'nav.clusters', groupKey: 'navGroup.organization', defaultState: 'active', order: 10 },
    { key: 'business_units', labelKey: 'nav.businessUnits', groupKey: 'navGroup.organization', defaultState: 'active', order: 20 },
    { key: 'customers', labelKey: 'nav.customers', groupKey: 'navGroup.organization', defaultState: 'active', order: 40 },
  ],
};

export default plugin;
