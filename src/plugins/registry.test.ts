import { describe, expect, it } from 'vitest';
import './testing/withBundledPlugins';
import { installedPlugins, pluginRoutes } from './registry';
import { allBackstageNavItems } from '../components/nav/backstageNav';
import { getFeatureCatalog } from '../constants/featureFlags';

// ลำดับก่อนแยก plugin — การย้ายฟีเจอร์ไปเป็น plugin ต้องไม่ขยับเมนูหรือหน้าสวิตช์ฟีเจอร์แม้แต่แถวเดียว
// The order before any plugin was extracted: moving a feature into a plugin must not move a single row.
const NAV_ORDER = [
  '/dashboard', '/clusters', '/business-units', '/tenant-migrations', '/tenant-seeds', '/tenant-imports', '/users', '/customers',
  '/licenses', '/license-modules', '/license-features', '/license-intakes', '/storage-usage',
  '/report-templates', '/report-form-groups', '/dashboard-templates', '/news', '/broadcasts',
  '/analytics', '/activity-events', '/cronjobs',
  '/backstage/configs', '/backstage/email-settings', '/applications', '/backstage/roles', '/backstage/user-backstage',
  '/backstage/super-admins', '/backstage/features', '/backstage/plugins', '/ai-purchase-request-price-finder',
  '/backstage/migrations', '/sql-workbench', '/db-objects', '/backstage/database-pools',
];

const CATALOG_ORDER = [
  'clusters', 'business_units', 'tenant_migrations', 'tenant_seeds', 'tenant_imports', 'users', 'customers',
  'licenses', 'license_feature_groups', 'license_features', 'license_intakes', 'license_ai_credit', 'license_storage_quota',
  'report_templates', 'report_form_groups', 'dashboard_templates', 'news', 'broadcasts', 'ai_purchase_request_price_finder',
  'usage_analytics', 'activity_events', 'cronjobs',
  // Backstage: Feature Flags page now follows the sidebar order (config, email, applications)
  'backstage_config', 'email_settings', 'applications', 'backstage_roles', 'super_admins', 'user_backstage',
  'backstage_migrations', 'sql_workbench', 'database_pools',
  'cluster_admin_cluster', 'cluster_admin_business_units', 'cluster_admin_licenses', 'cluster_admin_users',
];

describe('plugin registry', () => {
  it('keeps the sidebar order unchanged', () => {
    expect(allBackstageNavItems().map((i) => i.path)).toEqual(NAV_ORDER);
  });

  it('keeps the feature catalog order unchanged', () => {
    expect(getFeatureCatalog().map((f) => f.key)).toEqual(CATALOG_ORDER);
  });

  it('registers the analytics routes behind their permission and feature', () => {
    const byPath = Object.fromEntries(pluginRoutes().map((r) => [r.path, r]));
    expect(byPath['/analytics']).toMatchObject({ requiredPermission: 'activity_event.read', feature: 'usage_analytics' });
    expect(byPath['/activity-events']).toMatchObject({ requiredPermission: 'activity_event.detail', feature: 'activity_events' });
  });

  it('gates every plugin nav row and route on a feature the catalog knows', () => {
    const keys = new Set(getFeatureCatalog().map((f) => f.key));
    for (const p of installedPlugins()) {
      for (const r of p.routes) if (r.feature) expect(keys.has(r.feature)).toBe(true);
      for (const n of p.nav ?? []) if (n.feature) expect(keys.has(n.feature)).toBe(true);
    }
  });
});
