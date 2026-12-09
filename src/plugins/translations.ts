import type { en as aiProvidersEn } from './aiPurchaseRequestPriceFinder/i18n';
import type { en as analyticsEn } from './analytics/i18n';
import type { en as clusterAdminEn } from './clusterAdmin/i18n';
import type { en as communicationsEn } from './communications/i18n';
import type { en as dashboardTemplatesEn } from './dashboardTemplates/i18n';
import type { en as databaseEn } from './database/i18n';
import type { en as licensingEn } from './licensing/i18n';
import type { en as organizationEn } from './organization/i18n';
import type { en as reportingEn } from './reporting/i18n';
import type { en as schedulingEn } from './scheduling/i18n';
import type { en as settingsEn } from './settings/i18n';
import type { en as tenantOpsEn } from './tenantOps/i18n';
import type { en as usersAccessEn } from './usersAccess/i18n';

/**
 * ชนิดของคำแปลทุก plugin — ใช้ตรวจคีย์ `t('…')` ตอน compile เท่านั้น (`import type` จึงไม่ลากโค้ด plugin เข้า bundle)
 * ค่าจริงลงทะเบียนตอนบูตผ่าน `registerPlugin(plugin, i18n)` — ดู `./bundled.ts` และ `./runtime/loader.ts`
 *
 * The type of every plugin's catalog, for compile-time key checking only. Type-only imports, so no
 * plugin code reaches the host bundle; the values are registered at boot by `registerPlugin()`.
 * A plugin that is not in this checkout still works at runtime; its keys just are not type-checked here.
 */
export type PluginCatalog = typeof aiProvidersEn & typeof analyticsEn & typeof clusterAdminEn & typeof communicationsEn & typeof dashboardTemplatesEn & typeof databaseEn & typeof licensingEn & typeof organizationEn & typeof reportingEn & typeof schedulingEn & typeof settingsEn & typeof tenantOpsEn & typeof usersAccessEn;

