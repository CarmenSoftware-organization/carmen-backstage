import type { PluginModule } from '../types';
import type { ActivePlugin } from '../../services/pluginService';
import { carmenShared } from './shared';
import { satisfies } from './semver';

/**
 * โหลด plugin หนึ่งตัวจากไฟล์ที่ backend เสิร์ฟ (โหมด `runtime`)
 * Loads one uploaded plugin: checks it against this host, injects its CSS, imports its entry.
 *
 * Signatures are checked by the backend on upload; files are served from a versioned path, so the
 * code a browser imports is the code that was signed.
 */

/** เวอร์ชัน host ที่ plugin เทียบ `requires.host` · Host version plugins check `requires.host` against. */
export const HOST_VERSION: string = import.meta.env.REACT_APP_HOST_VERSION ?? '0.0.0';

export class PluginIncompatibleError extends Error {}

/** `base_url` ของ backend → URL เต็ม (relative กับ API base) · Resolves a plugin file URL. */
export function pluginFileUrl(entry: ActivePlugin, file: string): string {
  const apiBase = import.meta.env.REACT_APP_API_BASE_URL || window.location.origin;
  const base = new URL(entry.base_url, new URL(apiBase, window.location.origin));
  return new URL(file, base).href;
}

/**
 * @returns เหตุผลที่ใช้ไม่ได้ หรือ null ถ้าเข้ากันได้ · Why the plugin cannot run here, or null.
 */
export function incompatibility(entry: ActivePlugin, hostVersion = HOST_VERSION): string | null {
  if (!satisfies(hostVersion, entry.requires?.host ?? '*')) {
    return `needs host ${entry.requires.host}, this host is ${hostVersion}`;
  }
  if (entry.requires?.sdk && !satisfies(carmenShared.sdkVersion, entry.requires.sdk)) {
    return `needs plugin SDK ${entry.requires.sdk}, this host has ${carmenShared.sdkVersion}`;
  }
  const missing = (entry.requires?.shared ?? []).filter((id) => !carmenShared.has(id));
  if (missing.length) return `host is missing ${missing.length} module(s): ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', …' : ''}`;
  return null;
}

function injectCss(href: string): void {
  if (document.querySelector(`link[data-plugin-css="${CSS.escape(href)}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.crossOrigin = 'anonymous';
  link.dataset.pluginCss = href;
  document.head.appendChild(link);
}

/**
 * @throws PluginIncompatibleError เมื่อ host ไม่ตรงกับที่ plugin ต้องการ; Error เมื่อ import ไม่สำเร็จ
 */
export async function loadRuntimePlugin(entry: ActivePlugin): Promise<PluginModule> {
  const reason = incompatibility(entry);
  if (reason) throw new PluginIncompatibleError(reason);
  for (const css of entry.css ?? []) injectCss(pluginFileUrl(entry, css));
  const mod = (await import(/* @vite-ignore */ pluginFileUrl(entry, entry.entry))) as Partial<PluginModule>;
  if (!mod.plugin || typeof mod.plugin.id !== 'string') throw new Error('entry does not export `plugin`');
  if (mod.plugin.id !== entry.id) throw new Error(`entry exports plugin "${mod.plugin.id}", expected "${entry.id}"`);
  return { plugin: mod.plugin, i18n: mod.i18n };
}
