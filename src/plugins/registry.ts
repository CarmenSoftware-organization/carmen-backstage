import type { NavItem } from '../components/Sidebar';
import type { FeatureDefinition } from '../constants/featureFlags';
import type { BackstagePlugin, PluginRoute } from './types';
import analyticsPlugin from './analytics/plugin';
import aiProvidersPlugin from './aiProviders/plugin';
import schedulingPlugin from './scheduling/plugin';
import applicationsPlugin from './applications/plugin';
import communicationsPlugin from './communications/plugin';
import settingsPlugin from './settings/plugin';
import databasePlugin from './database/plugin';
import tenantOpsPlugin from './tenantOps/plugin';
import reportingPlugin from './reporting/plugin';
import type { Anchor } from './mergeByGroup';

/**
 * Plugin ที่ติดตั้งอยู่ — ลำดับในอาร์เรย์คือลำดับที่แทรกเข้ากลุ่ม (กรณีหลาย plugin ใช้กลุ่มเดียวกัน)
 * Installed plugins. Add a manifest here to install it; remove the line to uninstall.
 */
export const INSTALLED_PLUGINS: readonly BackstagePlugin[] = [
  tenantOpsPlugin,
  // reporting before communications: both fill the Content group, report rows first
  reportingPlugin,
  analyticsPlugin,
  aiProvidersPlugin,
  schedulingPlugin,
  // settings → communications → applications: all three sit before /backstage/roles, in this order
  settingsPlugin,
  communicationsPlugin,
  applicationsPlugin,
  databasePlugin,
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
export const pluginNavItems = (): (NavItem & Anchor)[] => INSTALLED_PLUGINS.flatMap((p) => p.nav ?? []);
export const pluginFeatures = (): (FeatureDefinition & Anchor)[] => INSTALLED_PLUGINS.flatMap((p) => p.features ?? []);
