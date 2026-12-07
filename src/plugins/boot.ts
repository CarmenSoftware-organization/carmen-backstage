import { recordPluginFailure, registerPlugin, sealRegistry } from './registry';
import { installSharedModules } from './runtime/shared';

/**
 * บูต plugin ก่อน render ครั้งแรก — เรียกจาก `src/index.tsx` ครั้งเดียว
 * Boots plugins before the first render; called once from `src/index.tsx`.
 *
 * A plugin that fails (incompatible, network, throws on import, clashing route or key) is recorded
 * and skipped: the rest of the app still starts, and the Plugins page shows why.
 */
export async function bootPlugins(): Promise<void> {
  installSharedModules();
  // แทนค่าตอน build — โหมด runtime ตัด import ของ ./bundled ทิ้งทั้งก้อน
  // Statically replaced at build time, so a runtime build drops the bundled import entirely.
  if (import.meta.env.REACT_APP_PLUGIN_MODE === 'runtime') {
    await bootRuntimePlugins();
  } else {
    const { registerBundledPlugins } = await import('./bundled');
    registerBundledPlugins();
  }
  sealRegistry();
}

async function bootRuntimePlugins(): Promise<void> {
  const [{ default: pluginService }, { loadRuntimePlugin }] = await Promise.all([
    import('../services/pluginService'),
    import('./runtime/loader'),
  ]);
  let active;
  try {
    active = await pluginService.getActive();
  } catch (e) {
    recordPluginFailure({ id: '*', reason: `could not fetch the plugin list: ${(e as Error).message}` });
    return;
  }
  // โหลดพร้อมกัน แต่ลงทะเบียนตามลำดับรายการ เพื่อให้ผลซ้ำได้ทุกครั้ง
  // Load in parallel, register in list order so clashes resolve the same way every boot.
  const results = await Promise.allSettled(active.map((entry) => loadRuntimePlugin(entry)));
  results.forEach((result, i) => {
    const { id, version } = active[i];
    if (result.status === 'rejected') {
      recordPluginFailure({ id, version, reason: (result.reason as Error)?.message ?? String(result.reason) });
      return;
    }
    try {
      registerPlugin(result.value.plugin, result.value.i18n);
    } catch (e) {
      recordPluginFailure({ id, version, reason: (e as Error).message });
    }
  });
}
