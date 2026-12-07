import type { NavItem } from '../components/Sidebar';
import type { FeatureDefinition } from '../constants/featureFlags';
import { registerCatalogs } from '../i18n/translate';
import type { BackstagePlugin, PluginCatalogs, PluginRoute } from './types';

/**
 * Plugin ที่ติดตั้งอยู่ — เติมตอนบูตก่อน render (`bootPlugins()` ใน `./boot.ts`) แล้วไม่เปลี่ยนอีก
 * - โหมด `bundled` (dev/test): มาจาก submodule ใน `src/plugins/<folder>` ผ่าน `./bundled.ts`
 * - โหมด `runtime` (production): มาจากไฟล์ zip ที่อัปโหลดขึ้น backend ผ่าน `./runtime/loader.ts`
 *
 * Installed plugins. Filled once at boot, before the first render, then sealed. Every reader
 * (routes, sidebar, feature catalog, translations) reads it after boot. Menu order comes from
 * `groupKey` + `order`, never from registration order.
 */
const installed: BackstagePlugin[] = [];
let sealed = false;

/** Plugin ที่โหลดไม่สำเร็จ — แสดงในหน้า Plugins แทนที่จะทำให้ทั้งแอปพัง · A plugin that failed to load */
export interface PluginLoadFailure {
  id: string;
  version?: string;
  reason: string;
}
const failures: PluginLoadFailure[] = [];

function assertNoClash(plugin: BackstagePlugin): void {
  if (installed.some((p) => p.id === plugin.id)) throw new Error(`[plugins] duplicate plugin id: ${plugin.id}`);
  const taken = new Set(installed.flatMap((p) => [...p.routes.map((r) => r.path), ...(p.redirects ?? []).map((r) => r.from)]));
  const own = new Set<string>();
  for (const path of [...plugin.routes.map((r) => r.path), ...(plugin.redirects ?? []).map((r) => r.from)]) {
    if (taken.has(path) || own.has(path)) throw new Error(`[plugins] duplicate plugin route: ${path}`);
    own.add(path);
  }
}

/**
 * ลงทะเบียน plugin หนึ่งตัว พร้อมคำแปลของมัน · Registers one plugin and its translations.
 * @throws เมื่อ id/route ซ้ำ, คีย์คำแปลซ้ำ หรือเรียกหลังบูตเสร็จ
 */
export function registerPlugin(plugin: BackstagePlugin, i18n?: PluginCatalogs): void {
  if (sealed) throw new Error(`[plugins] ${plugin.id}: registry is sealed after boot`);
  assertNoClash(plugin);
  if (i18n) registerCatalogs(i18n.en, i18n.th);
  installed.push(plugin);
}

/** บันทึก plugin ที่โหลดไม่ขึ้น · Records a plugin that could not be loaded. */
export function recordPluginFailure(failure: PluginLoadFailure): void {
  failures.push(failure);
}

/** ปิดรับการลงทะเบียน — เรียกครั้งเดียวหลังโหลดครบ · Freezes the registry once boot is done. */
export function sealRegistry(): void {
  sealed = true;
}

export const installedPlugins = (): readonly BackstagePlugin[] => installed;
export const pluginLoadFailures = (): readonly PluginLoadFailure[] => failures;
export const pluginRoutes = (): PluginRoute[] => installed.flatMap((p) => p.routes);
export const pluginRedirects = (): { from: string; to: string }[] => installed.flatMap((p) => p.redirects ?? []);
export const pluginNavItems = (): NavItem[] => installed.flatMap((p) => p.nav ?? []);
export const pluginFeatures = (): FeatureDefinition[] => installed.flatMap((p) => p.features ?? []);
