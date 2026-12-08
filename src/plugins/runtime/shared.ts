/**
 * ตู้โมดูลที่ host แบ่งให้ plugin ใช้ (`globalThis.__carmen`) — plugin ที่ build เป็น zip ไม่มี React,
 * router หรือโค้ด core ของตัวเอง มันขอจากที่นี่แทน จึงได้ instance เดียวกับ host (hook / context ถึงทำงานได้)
 *
 * The host's shared-module registry. A runtime plugin's build turns every import that leaves the
 * plugin folder into `await __carmen.load(id)`:
 *
 * - `sdk`, `sdk/<sub>` → `@carmen/backstage-plugin-sdk[/<sub>]` (`src/sdk/`) — the only host modules
 *                   a plugin may import; see docs/plugin-sdk.md
 * - `core/<path>` → the host module `src/<path>` (no extension; `index` kept), loaded lazily. Only
 *                   plugins still listed in `scripts/plugins/sdk-legacy.json` use these
 * - `npm/<pkg>`   → the host's copy of a package that must be a singleton (React, router, toasts,
 *                   CodeMirror state, …). Packages not listed here are bundled into the plugin itself.
 *
 * Keep ids stable: renaming or deleting a core module a plugin uses breaks that plugin. The plugin's
 * `plugin.json` lists the ids it needs (`requires.shared`); the loader checks them with `has()` before
 * running any plugin code.
 */

import { SDK_VERSION } from '../../sdk/version';

type Loader = () => Promise<unknown>;

/** Packages shared as singletons. Must match `SHARED_NPM` in `scripts/plugins/build-plugin.mjs`. */
const npmModules: Record<string, Loader> = {
  react: () => import('react'),
  'react/jsx-runtime': () => import('react/jsx-runtime'),
  'react/jsx-dev-runtime': () => import('react/jsx-dev-runtime'),
  'react-dom': () => import('react-dom'),
  'react-dom/client': () => import('react-dom/client'),
  'react-router-dom': () => import('react-router-dom'),
  sonner: () => import('sonner'),
  axios: () => import('axios'),
  zustand: () => import('zustand'),
  'zustand/vanilla': () => import('zustand/vanilla'),
  'zustand/react/shallow': () => import('zustand/react/shallow'),
  '@tanstack/react-table': () => import('@tanstack/react-table'),
  '@dnd-kit/core': () => import('@dnd-kit/core'),
  '@dnd-kit/sortable': () => import('@dnd-kit/sortable'),
  '@dnd-kit/utilities': () => import('@dnd-kit/utilities'),
  '@codemirror/autocomplete': () => import('@codemirror/autocomplete'),
  '@codemirror/commands': () => import('@codemirror/commands'),
  '@codemirror/lang-sql': () => import('@codemirror/lang-sql'),
  '@codemirror/lang-xml': () => import('@codemirror/lang-xml'),
  '@codemirror/language': () => import('@codemirror/language'),
  '@codemirror/merge': () => import('@codemirror/merge'),
  '@codemirror/search': () => import('@codemirror/search'),
  '@codemirror/state': () => import('@codemirror/state'),
  '@codemirror/view': () => import('@codemirror/view'),
  '@lezer/highlight': () => import('@lezer/highlight'),
};

/** Every core source file, lazily. Plugin folders (`src/plugins/<folder>/`) are not core. */
const coreFiles = import.meta.glob<unknown>([
  '/src/**/*.{ts,tsx}',
  '!/src/plugins/*/**',
  // the SDK is shared under its own ids (`sdk/…`), not twice
  '!/src/sdk/**',
  // the bundled-mode registration imports every submodule; a runtime build must not reach it
  '!/src/plugins/bundled.ts',
  '!/src/plugins/bundledCatalogs.ts',
  '!/src/**/*.test.{ts,tsx}',
  '!/src/**/*.d.ts',
  '!/src/index.tsx',
]);

/** `/src/components/ui/button.tsx` → `core/components/ui/button` */
export function coreIdFromPath(path: string): string {
  return 'core/' + path.replace(/^\/src\//, '').replace(/\.(tsx?|jsx?)$/, '');
}

/** `@carmen/backstage-plugin-sdk` and its subpaths. */
const sdkFiles = import.meta.glob<unknown>(['/src/sdk/*.ts', '!/src/sdk/*.test.ts']);

/** `/src/sdk/ui.ts` → `sdk/ui`, `/src/sdk/index.ts` → `sdk` */
export function sdkIdFromPath(path: string): string {
  const name = path.replace(/^\/src\/sdk\//, '').replace(/\.ts$/, '');
  return name === 'index' ? 'sdk' : `sdk/${name}`;
}

const loaders = new Map<string, Loader>();
for (const [name, load] of Object.entries(npmModules)) loaders.set(`npm/${name}`, load);
for (const [path, load] of Object.entries(sdkFiles)) loaders.set(sdkIdFromPath(path), load);
for (const [path, load] of Object.entries(coreFiles)) loaders.set(coreIdFromPath(path), load);

const cache = new Map<string, Promise<unknown>>();

export interface CarmenShared {
  /** API version of this contract; bump the major on a breaking change to ids or `load()`. */
  readonly apiVersion: 1;
  /** `SDK_VERSION` of `@carmen/backstage-plugin-sdk`; plugins check `requires.sdk` against it. */
  readonly sdkVersion: string;
  /** The host's `import.meta.env`; plugin builds rewrite their `import.meta.env` to this. */
  readonly env: ImportMetaEnv;
  has(id: string): boolean;
  load(id: string): Promise<Record<string, unknown>>;
  ids(): string[];
}

export const carmenShared: CarmenShared = {
  apiVersion: 1,
  sdkVersion: SDK_VERSION,
  env: import.meta.env,
  has: (id) => loaders.has(id),
  ids: () => Array.from(loaders.keys()),
  load(id) {
    let pending = cache.get(id);
    if (!pending) {
      const loader = loaders.get(id);
      if (!loader) return Promise.reject(new Error(`[plugins] host has no shared module "${id}"`));
      pending = loader();
      cache.set(id, pending);
    }
    return pending as Promise<Record<string, unknown>>;
  },
};

declare global {
  var __carmen: CarmenShared | undefined;
}

/** ติดตั้ง `globalThis.__carmen` (เรียกซ้ำได้) · Installs the registry for plugin code to find. */
export function installSharedModules(): void {
  globalThis.__carmen = carmenShared;
}
