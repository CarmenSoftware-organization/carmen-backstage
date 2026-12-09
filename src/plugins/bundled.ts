/**
 * โหมด `bundled` — ลงทะเบียน plugin จาก submodule ใน checkout นี้ (dev, test, typecheck)
 * โหมด `runtime` (production) ไม่ import ไฟล์นี้เลย จึงไม่มีโค้ด plugin ใน bundle ของ host
 *
 * `bundled` mode: registers the plugins checked out as submodules. Production (`runtime` mode) never
 * imports this file, so no plugin code ships in the host bundle. Order here does not affect menus.
 */
import organizationPlugin from './organization/plugin';
import * as organizationI18n from './organization/i18n';
import tenantOpsPlugin from './tenantOps/plugin';
import * as tenantOpsI18n from './tenantOps/i18n';
import usersAccessPlugin from './usersAccess/plugin';
import * as usersAccessI18n from './usersAccess/i18n';
import licensingPlugin from './licensing/plugin';
import * as licensingI18n from './licensing/i18n';
import storageUsagePlugin from './storageUsage/plugin';
import reportingPlugin from './reporting/plugin';
import * as reportingI18n from './reporting/i18n';
import dashboardTemplatesPlugin from './dashboardTemplates/plugin';
import * as dashboardTemplatesI18n from './dashboardTemplates/i18n';
import communicationsPlugin from './communications/plugin';
import * as communicationsI18n from './communications/i18n';
import analyticsPlugin from './analytics/plugin';
import * as analyticsI18n from './analytics/i18n';
import schedulingPlugin from './scheduling/plugin';
import * as schedulingI18n from './scheduling/i18n';
import settingsPlugin from './settings/plugin';
import * as settingsI18n from './settings/i18n';
import applicationsPlugin from './applications/plugin';
import aiProvidersPlugin from './aiPurchaseRequestPriceFinder/plugin';
import * as aiProvidersI18n from './aiPurchaseRequestPriceFinder/i18n';
import databasePlugin from './database/plugin';
import * as databaseI18n from './database/i18n';
import clusterAdminPlugin from './clusterAdmin/plugin';
import * as clusterAdminI18n from './clusterAdmin/i18n';
import { registerPlugin } from './registry';

/**
 * @param options.catalogs - false เมื่อคำแปลถูกลงทะเบียนไปแล้ว (ชุด test ลงคำแปลใน setup ก่อน)
 *   Pass false when `registerBundledCatalogs()` (`./bundledCatalogs.ts`) already ran — the test setup does.
 */
export function registerBundledPlugins(options: { catalogs?: boolean } = {}): void {
  const withCatalogs = options.catalogs ?? true;
  registerPlugin(organizationPlugin, withCatalogs ? organizationI18n : undefined);
  registerPlugin(tenantOpsPlugin, withCatalogs ? tenantOpsI18n : undefined);
  registerPlugin(usersAccessPlugin, withCatalogs ? usersAccessI18n : undefined);
  registerPlugin(licensingPlugin, withCatalogs ? licensingI18n : undefined);
  registerPlugin(storageUsagePlugin);
  registerPlugin(reportingPlugin, withCatalogs ? reportingI18n : undefined);
  registerPlugin(dashboardTemplatesPlugin, withCatalogs ? dashboardTemplatesI18n : undefined);
  registerPlugin(communicationsPlugin, withCatalogs ? communicationsI18n : undefined);
  registerPlugin(analyticsPlugin, withCatalogs ? analyticsI18n : undefined);
  registerPlugin(schedulingPlugin, withCatalogs ? schedulingI18n : undefined);
  registerPlugin(settingsPlugin, withCatalogs ? settingsI18n : undefined);
  registerPlugin(applicationsPlugin);
  registerPlugin(aiProvidersPlugin, withCatalogs ? aiProvidersI18n : undefined);
  registerPlugin(databasePlugin, withCatalogs ? databaseI18n : undefined);
  registerPlugin(clusterAdminPlugin, withCatalogs ? clusterAdminI18n : undefined);
}

