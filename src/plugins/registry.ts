import type { NavItem } from '../components/Sidebar';
import type { FeatureDefinition } from '../constants/featureFlags';
import type { BackstagePlugin, PluginRoute } from './types';
import organizationPlugin from './organization/plugin';
import tenantOpsPlugin from './tenantOps/plugin';
import usersAccessPlugin from './usersAccess/plugin';
import licensingPlugin from './licensing/plugin';
import reportingPlugin from './reporting/plugin';
import communicationsPlugin from './communications/plugin';
import analyticsPlugin from './analytics/plugin';
import schedulingPlugin from './scheduling/plugin';
import settingsPlugin from './settings/plugin';
import applicationsPlugin from './applications/plugin';
import aiProvidersPlugin from './aiProviders/plugin';
import databasePlugin from './database/plugin';
import clusterAdminPlugin from './clusterAdmin/plugin';

/**
 * Plugin ที่ติดตั้งอยู่ — เพิ่ม manifest ที่นี่เพื่อติดตั้ง ลบบรรทัดเพื่อถอด
 * ลำดับในอาร์เรย์ไม่มีผลกับเมนู (เมนูเรียงตาม `groupKey` + `order`)
 * Installed plugins. Array order does not affect the menu: rows sort by group, then `order`.
 */
export const INSTALLED_PLUGINS: readonly BackstagePlugin[] = [
  organizationPlugin,
  tenantOpsPlugin,
  usersAccessPlugin,
  licensingPlugin,
  reportingPlugin,
  communicationsPlugin,
  analyticsPlugin,
  schedulingPlugin,
  settingsPlugin,
  applicationsPlugin,
  aiProvidersPlugin,
  databasePlugin,
  clusterAdminPlugin,
];

function assertUnique(kind: string, values: string[]): void {
  const seen = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) throw new Error(`[plugins] duplicate ${kind}: ${v}`);
    seen.add(v);
  }
}

assertUnique('plugin id', INSTALLED_PLUGINS.map((p) => p.id));
assertUnique('plugin route', INSTALLED_PLUGINS.flatMap((p) => [...p.routes.map((r) => r.path), ...(p.redirects ?? []).map((r) => r.from)]));

export const pluginRoutes = (): PluginRoute[] => INSTALLED_PLUGINS.flatMap((p) => p.routes);
export const pluginRedirects = (): { from: string; to: string }[] => INSTALLED_PLUGINS.flatMap((p) => p.redirects ?? []);
export const pluginNavItems = (): NavItem[] => INSTALLED_PLUGINS.flatMap((p) => p.nav ?? []);
export const pluginFeatures = (): FeatureDefinition[] => INSTALLED_PLUGINS.flatMap((p) => p.features ?? []);
