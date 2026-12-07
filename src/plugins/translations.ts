import { mergeCatalogs } from '../i18n/mergeCatalogs';
import { en as aiProvidersEn, th as aiProvidersTh } from './aiProviders/i18n';
import { en as analyticsEn, th as analyticsTh } from './analytics/i18n';
import { en as clusterAdminEn, th as clusterAdminTh } from './clusterAdmin/i18n';
import { en as communicationsEn, th as communicationsTh } from './communications/i18n';
import { en as databaseEn, th as databaseTh } from './database/i18n';
import { en as licensingEn, th as licensingTh } from './licensing/i18n';
import { en as organizationEn, th as organizationTh } from './organization/i18n';
import { en as reportingEn, th as reportingTh } from './reporting/i18n';
import { en as schedulingEn, th as schedulingTh } from './scheduling/i18n';
import { en as settingsEn, th as settingsTh } from './settings/i18n';
import { en as tenantOpsEn, th as tenantOpsTh } from './tenantOps/i18n';
import { en as usersAccessEn, th as usersAccessTh } from './usersAccess/i18n';

/**
 * คำแปลที่ plugin แต่ละตัวนำมาเอง — core รวมเข้ากับคำแปลของตัวเองใน `src/i18n/en.ts` / `th.ts`
 * คีย์ยังเป็นชื่อเดิมทั้งหมด (เช่น `pages.users.title`) จึงไม่ต้องแก้ `t('…')` ที่จุดเรียกใช้
 *
 * Translations each plugin ships. Like `registry.ts`, this is the one place core imports
 * plugin files; a plugin's `i18n/` holds plain data only, so there is no import cycle.
 * Removing a plugin: drop its two lines here and its manifest from `registry.ts`.
 */
export type PluginCatalog = typeof aiProvidersEn & typeof analyticsEn & typeof clusterAdminEn & typeof communicationsEn & typeof databaseEn & typeof licensingEn & typeof organizationEn & typeof reportingEn & typeof schedulingEn & typeof settingsEn & typeof tenantOpsEn & typeof usersAccessEn;

export const pluginEn: PluginCatalog = mergeCatalogs(aiProvidersEn, analyticsEn, clusterAdminEn, communicationsEn, databaseEn, licensingEn, organizationEn, reportingEn, schedulingEn, settingsEn, tenantOpsEn, usersAccessEn);
export const pluginTh: PluginCatalog = mergeCatalogs(aiProvidersTh, analyticsTh, clusterAdminTh, communicationsTh, databaseTh, licensingTh, organizationTh, reportingTh, schedulingTh, settingsTh, tenantOpsTh, usersAccessTh);
