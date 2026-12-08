/**
 * @carmen/backstage-plugin-sdk
 *
 * ทางเดียวที่ plugin ใช้คุยกับ host — เหมือน API ของ WordPress ที่ plugin เรียกได้
 * plugin import ได้เฉพาะจาก `@carmen/backstage-plugin-sdk` และ subpath ของมัน, npm package,
 * และไฟล์ในโฟลเดอร์ตัวเอง ห้าม import ไฟล์ภายในของ host ตรง ๆ (ESLint `carmen/plugin-sdk-only` จะล้ม)
 *
 * The one way a plugin talks to the host. A plugin imports only this package (and its subpaths),
 * npm packages and its own files — never a host file by path.
 *
 * | subpath     | what                                                     |
 * |-------------|----------------------------------------------------------|
 * | (root)      | manifest types (`BackstagePlugin`), `SDK_VERSION`        |
 * | `/ui`       | design system, page chrome, shared widgets               |
 * | `/hooks`    | hooks and React contexts (i18n, auth, feature flags)     |
 * | `/api`      | the `api` HTTP client and shared services                |
 * | `/utils`    | helpers (errors, permissions, CSV, licences, …)          |
 * | `/tenancy`  | BU / cluster / licence widgets shared by tenancy plugins |
 * | `/types`    | domain types (`Cluster`, `BusinessUnit`, …)              |
 * | `/i18n`     | translation types and helpers                            |
 * | `/pages`    | lazy loaders for core pages a plugin may route to        |
 *
 * See docs/plugin-sdk.md.
 */
export { SDK_VERSION } from './version';
export type {
  BackstagePlugin,
  PluginCatalogs,
  PluginModule,
  PluginRoute,
  PluginRouteGuard,
} from '../plugins/types';
export type { NavItem } from '../components/Sidebar';
export type { FeatureDefinition } from '../constants/featureFlags';
