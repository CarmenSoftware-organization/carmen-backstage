import { lazy } from 'react';
import { KeyRound, LayoutGrid, Tags, Inbox, HardDrive } from 'lucide-react';
import { SEAT_CONFIG, BU_QUOTA_CONFIG, INTERFACE_CONFIG } from './pages/licenses/licenseKindConfig';
import { SubscriptionEditRedirect, LegacyLicenseModuleRedirect } from './redirects';
import type { BackstagePlugin } from '../types';

/**
 * Licensing plugin — ถอดออกได้โดยลบบรรทัดใน `src/plugins/registry.ts` · ปิดชั่วคราวได้ที่ /backstage/features
 * Uninstall: drop it from `src/plugins/registry.ts`. Deactivate: /backstage/features.
 */
const LicenseCenter = lazy(() => import('./pages/licenses/LicenseCenter'));
const ClusterLicenseDetail = lazy(() => import('./pages/licenses/ClusterLicenseDetail'));
const SubscriptionForm = lazy(() => import('./pages/licenses/SubscriptionForm'));
const LicensePurchaseForm = lazy(() => import('./pages/licenses/LicensePurchaseForm'));
const StorageLicenseForm = lazy(() => import('./pages/licenses/StorageLicenseForm'));
const StorageUsageList = lazy(() => import('./pages/licenses/StorageUsageList'));
const LicenseCatalog = lazy(() => import('./pages/LicenseCatalog'));
const LicenseFeatureGroupEdit = lazy(() => import('./pages/LicenseFeatureGroupEdit'));
const LicenseIntakeManagement = lazy(() => import('./pages/LicenseIntakeManagement'));
const LicenseIntakeDetail = lazy(() => import('./pages/LicenseIntakeDetail'));

const plugin: BackstagePlugin = {
  id: 'licensing',
  name: 'Licensing',
  version: '1.0.0',
  routes: [
    {
      path: '/licenses',
      component: LicenseCenter,
      requiredPermission: 'subscription.read',
      feature: 'licenses',
    },
    {
      path: '/licenses/:clusterId',
      component: ClusterLicenseDetail,
      requiredPermission: 'subscription.read',
      feature: 'licenses',
    },
    {
      path: '/licenses/subscriptions/new',
      component: SubscriptionForm,
      requiredPermission: 'subscription.manage',
      feature: 'licenses',
    },
    {
      path: '/licenses/subscriptions/:id/edit',
      component: SubscriptionForm,
      requiredPermission: 'subscription.read',
      feature: 'licenses',
    },
    {
      path: '/licenses/seats/new',
      component: LicensePurchaseForm,
      props: { config: SEAT_CONFIG, mode: 'create' },
      requiredPermission: 'subscription.manage',
      feature: 'licenses',
    },
    {
      path: '/licenses/seats/:id/edit',
      component: LicensePurchaseForm,
      props: { config: SEAT_CONFIG, mode: 'edit' },
      requiredPermission: 'subscription.read',
      feature: 'licenses',
    },
    {
      path: '/licenses/bu-quota/new',
      component: LicensePurchaseForm,
      props: { config: BU_QUOTA_CONFIG, mode: 'create' },
      requiredPermission: 'subscription.manage',
      feature: 'licenses',
    },
    {
      path: '/licenses/bu-quota/:id/edit',
      component: LicensePurchaseForm,
      props: { config: BU_QUOTA_CONFIG, mode: 'edit' },
      requiredPermission: 'subscription.read',
      feature: 'licenses',
    },
    {
      path: '/licenses/interface/new',
      component: LicensePurchaseForm,
      props: { config: INTERFACE_CONFIG, mode: 'create' },
      requiredPermission: 'subscription.manage',
      feature: 'licenses',
    },
    {
      path: '/licenses/interface/:id/edit',
      component: LicensePurchaseForm,
      props: { config: INTERFACE_CONFIG, mode: 'edit' },
      requiredPermission: 'subscription.read',
      feature: 'licenses',
    },
    {
      path: '/licenses/storage/new',
      component: StorageLicenseForm,
      props: { mode: 'create' },
      requiredPermission: 'subscription.manage',
      feature: 'licenses',
    },
    {
      path: '/licenses/storage/:id/edit',
      component: StorageLicenseForm,
      props: { mode: 'edit' },
      requiredPermission: 'subscription.read',
      feature: 'licenses',
    },
    {
      path: '/storage-usage',
      component: StorageUsageList,
      requiredPermission: 'storage_quota.read',
      widePermission: true,
    },
    {
      path: '/license-features',
      component: LicenseCatalog,
      props: { tab: 'features' },
      requiredPermission: 'license_feature.read',
      feature: 'license_features',
    },
    {
      path: '/license-modules',
      component: LicenseCatalog,
      props: { tab: 'bundles' },
      requiredPermission: 'license_feature_group.read',
      feature: 'license_feature_groups',
    },
    {
      path: '/license-modules/new',
      component: LicenseFeatureGroupEdit,
      requiredPermission: 'license_feature_group.manage',
      feature: 'license_feature_groups',
    },
    {
      path: '/license-modules/:id/edit',
      component: LicenseFeatureGroupEdit,
      requiredPermission: 'license_feature_group.read',
      feature: 'license_feature_groups',
    },
    {
      path: '/license-intakes',
      component: LicenseIntakeManagement,
      requiredPermission: 'subscription.read',
      feature: 'license_intakes',
    },
    {
      path: '/license-intakes/:id',
      component: LicenseIntakeDetail,
      requiredPermission: 'subscription.read',
      feature: 'license_intakes',
    },
    // บุ๊กมาร์กเดิม · legacy bookmarks
    {
      path: '/subscriptions/:id/edit',
      component: SubscriptionEditRedirect,
      guard: 'public',
    },
    {
      path: '/license-feature-groups/*',
      component: LegacyLicenseModuleRedirect,
      guard: 'public',
    },
  ],
  redirects: [
    { from: '/subscriptions', to: '/licenses' },
    { from: '/subscriptions/new', to: '/licenses/subscriptions/new' },
  ],
  nav: [
    { path: '/licenses', labelKey: 'nav.licenses', icon: KeyRound, permission: 'subscription.read', groupKey: 'navGroup.licenseManagement', feature: 'licenses', order: 10 },
    { path: '/license-modules', labelKey: 'nav.licenseFeatureGroups', icon: LayoutGrid, permission: 'license_feature_group.read', groupKey: 'navGroup.licenseManagement', feature: 'license_feature_groups', order: 20 },
    { path: '/license-features', labelKey: 'nav.licenseFeatures', icon: Tags, permission: 'license_feature.read', groupKey: 'navGroup.licenseManagement', feature: 'license_features', order: 30 },
    { path: '/license-intakes', labelKey: 'nav.licenseIntakes', icon: Inbox, permission: 'subscription.read', groupKey: 'navGroup.licenseManagement', feature: 'license_intakes', countKey: 'licenseIntakesPending', order: 40 },
    { path: '/storage-usage', labelKey: 'nav.storageUsage', icon: HardDrive, permission: 'storage_quota.read', widePermission: true, groupKey: 'navGroup.licenseManagement', order: 50 },
  ],
  features: [
    { key: 'licenses', labelKey: 'nav.licenses', groupKey: 'navGroup.licenseManagement', defaultState: 'active', order: 10 },
    { key: 'license_feature_groups', labelKey: 'nav.licenseFeatureGroups', groupKey: 'navGroup.licenseManagement', defaultState: 'active', order: 20 },
    { key: 'license_features', labelKey: 'nav.licenseFeatures', groupKey: 'navGroup.licenseManagement', defaultState: 'active', order: 30 },
    { key: 'license_intakes', labelKey: 'nav.licenseIntakes', groupKey: 'navGroup.licenseManagement', defaultState: 'active', order: 40 },
    // ไม่มีเมนูหรือเส้นทางของตัวเอง — คุมการ์ด/แท็บ/ฟิลด์ AI credit ที่กระจายอยู่หลายหน้า
    { key: 'license_ai_credit', labelKey: 'nav.licenseAiCredit', groupKey: 'navGroup.licenseManagement', defaultState: 'hide', order: 60 },
    // คุมเฉพาะส่วน "โควตา DB" ของใบ STQ (ขนาด DB ที่ใช้ไปยังโชว์) — gateway ก็อ่านคีย์นี้เพื่อปิดผลของโควตา DB ด้วย (core: DB_QUOTA_FLAG)
    { key: 'license_storage_quota', labelKey: 'nav.licenseStorageQuota', groupKey: 'navGroup.licenseManagement', defaultState: 'hide', order: 70 },
  ],
};

export default plugin;
