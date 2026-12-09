/**
 * คำแปลของทุก plugin ใน checkout นี้ (ข้อมูลล้วน) — แยกจาก `./bundled.ts` เพื่อให้ test setup ลงคำแปลได้
 * โดยไม่ลาก manifest และ service เข้ามาก่อนที่ test จะ `vi.mock`
 *
 * Every checked-out plugin's translations, kept apart from `./bundled.ts` so the test setup can load them
 * without pulling in manifests and services ahead of a test's `vi.mock`.
 */
import * as organizationI18n from './organization/i18n';
import * as tenantOpsI18n from './tenantOps/i18n';
import * as usersAccessI18n from './usersAccess/i18n';
import * as licensingI18n from './licensing/i18n';
import * as reportingI18n from './reporting/i18n';
import * as dashboardTemplatesI18n from './dashboardTemplates/i18n';
import * as communicationsI18n from './communications/i18n';
import * as analyticsI18n from './analytics/i18n';
import * as schedulingI18n from './scheduling/i18n';
import * as settingsI18n from './settings/i18n';
import * as aiProvidersI18n from './aiPurchaseRequestPriceFinder/i18n';
import * as databaseI18n from './database/i18n';
import * as clusterAdminI18n from './clusterAdmin/i18n';
import { registerCatalogs } from '../i18n/translate';

export function registerBundledCatalogs(): void {
  registerCatalogs(organizationI18n.en, organizationI18n.th);
  registerCatalogs(tenantOpsI18n.en, tenantOpsI18n.th);
  registerCatalogs(usersAccessI18n.en, usersAccessI18n.th);
  registerCatalogs(licensingI18n.en, licensingI18n.th);
  registerCatalogs(reportingI18n.en, reportingI18n.th);
  registerCatalogs(dashboardTemplatesI18n.en, dashboardTemplatesI18n.th);
  registerCatalogs(communicationsI18n.en, communicationsI18n.th);
  registerCatalogs(analyticsI18n.en, analyticsI18n.th);
  registerCatalogs(schedulingI18n.en, schedulingI18n.th);
  registerCatalogs(settingsI18n.en, settingsI18n.th);
  registerCatalogs(aiProvidersI18n.en, aiProvidersI18n.th);
  registerCatalogs(databaseI18n.en, databaseI18n.th);
  registerCatalogs(clusterAdminI18n.en, clusterAdminI18n.th);
}
