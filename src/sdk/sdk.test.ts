import { describe, expect, it } from 'vitest';
import { carmenShared, sdkIdFromPath } from '../plugins/runtime/shared';
import { incompatibility } from '../plugins/runtime/loader';
import type { ActivePlugin } from '../services/pluginService';
import { SDK_VERSION } from './version';

const subpaths = import.meta.glob<Record<string, unknown>>(['./*.ts', '!./*.test.ts', '!./version.ts']);

describe('@carmen/backstage-plugin-sdk', () => {
  it('has a semver version', () => {
    expect(SDK_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(carmenShared.sdkVersion).toBe(SDK_VERSION);
  });

  it('shares every subpath with runtime plugins under sdk ids', () => {
    expect(sdkIdFromPath('/src/sdk/index.ts')).toBe('sdk');
    expect(sdkIdFromPath('/src/sdk/ui.ts')).toBe('sdk/ui');
    for (const file of Object.keys(subpaths)) {
      expect(carmenShared.has(sdkIdFromPath(file.replace(/^\.\//, '/src/sdk/')))).toBe(true);
    }
    expect(carmenShared.ids().some((id) => id.startsWith('core/sdk/'))).toBe(false);
  });

  it.each(Object.keys(subpaths))('%s re-exports no undefined value', async (file) => {
    const mod = await subpaths[file]();
    const missing = Object.entries(mod).filter(([, v]) => v === undefined).map(([k]) => k);
    expect(missing).toEqual([]);
  }, 30_000);

  it('skips a runtime plugin that needs a newer SDK', () => {
    const entry = (sdk?: string) =>
      ({ id: 'x', version: '1.0.0', base_url: '/', entry: 'plugin.js', css: [], requires: { host: '*', shared: [], sdk } }) as ActivePlugin;
    const [major] = SDK_VERSION.split('.').map(Number);
    expect(incompatibility(entry(undefined))).toBeNull();
    expect(incompatibility(entry(`>=${major}.0.0 <${major + 1}.0.0`))).toBeNull();
    expect(incompatibility(entry(`>=${major + 1}.0.0 <${major + 2}.0.0`))).toMatch(/plugin SDK/);
  });
});
