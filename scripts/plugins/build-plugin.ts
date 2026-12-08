/**
 * Builds one plugin (a submodule under src/plugins/<folder>) into a runtime bundle the host can
 * `import()` at boot. See docs/runtime-plugins.md.
 *
 *   bun scripts/plugins/build-plugin.ts <folder> [--out dist/plugins]
 *
 * Every import that leaves the plugin folder becomes a lookup in the host's shared registry:
 *   @carmen/backstage-plugin-sdk/ui → await __carmen.load("sdk/ui")
 *   react                           → await __carmen.load("npm/react")
 *   ../../components/ui/button      → await __carmen.load("core/components/ui/button")
 *                                     (only plugins listed in sdk-legacy.json; others fail the build)
 * npm packages not in SHARED_NPM are bundled into the plugin. `import.meta.env` reads the host's env.
 */
import { build, type Plugin as VitePlugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(ROOT, 'src');

/** Must match `npmModules` in src/plugins/runtime/shared.ts. */
export const SHARED_NPM = [
  'react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client', 'react-router-dom',
  'sonner', 'axios', 'zustand', 'zustand/vanilla', 'zustand/react/shallow', '@tanstack/react-table',
  '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities',
  '@codemirror/autocomplete', '@codemirror/commands', '@codemirror/lang-sql', '@codemirror/lang-xml',
  '@codemirror/language', '@codemirror/merge', '@codemirror/search', '@codemirror/state', '@codemirror/view',
  '@lezer/highlight',
];

export const SDK_PACKAGE = '@carmen/backstage-plugin-sdk';

/** Plugins still allowed to import host files by path (scripts/plugins/sdk-legacy.json). */
export function legacyPlugins(): string[] {
  return JSON.parse(readFileSync(path.join(ROOT, 'scripts/plugins/sdk-legacy.json'), 'utf8')).legacy;
}

/** `@carmen/backstage-plugin-sdk` → `sdk`, `…/ui` → `sdk/ui`; null for any other source. */
export function sdkId(source: string): string | null {
  if (source === SDK_PACKAGE) return 'sdk';
  if (!source.startsWith(SDK_PACKAGE + '/')) return null;
  const sub = source.slice(SDK_PACKAGE.length + 1);
  if (!/^[a-z][a-z0-9-]*$/.test(sub) || sub === 'index' || sub === 'version' || !existsSync(path.join(SRC, 'sdk', `${sub}.ts`))) {
    throw new Error(`${SDK_PACKAGE} has no subpath "${sub}"`);
  }
  return `sdk/${sub}`;
}

const ENTRY_ID = '\0carmen-plugin-entry';
const PREFIX = 'carmen:';

export interface PluginInfo {
  folder: string;
  dir: string;
  id: string;
  name: string;
  version: string;
  slug: string;
  hasI18n: boolean;
}

/** Reads id/name/version from the manifest source and the slug from .gitmodules. */
export function readPluginInfo(folder: string): PluginInfo {
  const dir = path.join(SRC, 'plugins', folder);
  const manifest = path.join(dir, 'plugin.ts');
  if (!existsSync(manifest)) throw new Error(`no plugin at src/plugins/${folder} (missing plugin.ts)`);
  const src = readFileSync(manifest, 'utf8');
  const field = (name: string) => {
    const m = new RegExp(`\\n\\s{2}${name}:\\s*'([^']+)'`).exec(src);
    if (!m) throw new Error(`${folder}/plugin.ts: cannot read \`${name}\``);
    return m[1];
  };
  const modules = readFileSync(path.join(ROOT, '.gitmodules'), 'utf8');
  const url = new RegExp(`path = src/plugins/${folder}\\n\\s*url = (\\S+)`).exec(modules)?.[1] ?? '';
  const slug = /carmen-backstage-plugin-([a-z0-9-]+?)(?:\.git)?$/.exec(url)?.[1] ?? folder;
  return { folder, dir, id: field('id'), name: field('name'), version: field('version'), slug, hasI18n: existsSync(path.join(dir, 'i18n/index.ts')) };
}

function sharedNpmId(source: string): string | null {
  return SHARED_NPM.includes(source) ? `npm/${source}` : null;
}

/** `/abs/src/components/ui/button.tsx` → `core/components/ui/button` */
function coreId(file: string): string {
  return 'core/' + path.relative(SRC, file).split(path.sep).join('/').replace(/\.(tsx?|jsx?)$/, '');
}

/** Rewrites the static/dynamic imports of `carmen:` ids that the bundler left in a chunk. */
export function rewriteSharedImports(code: string): string {
  const load = (id: string) => `await globalThis.__carmen.load(${JSON.stringify(id)})`;
  let n = 0;
  const tmp = () => `__carmen_m${n++}`;
  // import X, { a as b } from "carmen:…";  import * as ns from "carmen:…";  import "carmen:…";
  code = code.replace(
    /import\s*(?:([\w$]+)\s*,?\s*)?(?:\*\s*as\s*([\w$]+)\s*)?(?:\{([^}]*)\}\s*)?(?:from\s*)?["']carmen:([^"']+)["'];?/g,
    (_m, def: string | undefined, ns: string | undefined, named: string | undefined, id: string) => {
      const parts: string[] = [];
      const v = ns ?? tmp();
      parts.push(`const ${v} = ${load(id)};`);
      if (def) parts.push(`const ${def} = ${v}.default;`);
      if (named && named.trim()) {
        const binds = named
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => {
            const m = /^(?:"([^"]+)"|([\w$]+))(?:\s+as\s+([\w$]+))?$/.exec(s);
            if (!m) throw new Error(`cannot rewrite import specifier: ${s}`);
            const imported = m[1] ?? m[2];
            const local = m[3] ?? imported;
            return imported === local ? local : `${JSON.stringify(imported)}: ${local}`;
          });
        parts.push(`const { ${binds.join(', ')} } = ${v};`);
      }
      return parts.join(' ');
    },
  );
  // export { a as b } from "carmen:…";  export * from "carmen:…" is not supported (no static names)
  code = code.replace(/export\s*\{([^}]*)\}\s*from\s*["']carmen:([^"']+)["'];?/g, (_m, named: string, id: string) => {
    const v = tmp();
    const pairs = named.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
      const [imported, local = imported] = s.split(/\s+as\s+/);
      return { imported, local };
    });
    return `const ${v} = ${load(id)}; ` + pairs.map((p, i) => `const ${v}_${i} = ${v}[${JSON.stringify(p.imported)}];`).join(' ') +
      ` export { ${pairs.map((p, i) => `${v}_${i} as ${p.local}`).join(', ')} };`;
  });
  if (/export\s*\*\s*from\s*["']carmen:/.test(code)) throw new Error('`export * from` a host module is not supported in a plugin');
  // CommonJS packages bundled into the plugin call `__require("carmen:npm/react")` synchronously:
  // load those modules up front (top-level await) and hand the cached namespace to the require call
  const required = new Map<string, string>();
  code = code.replace(/\b__require\(\s*["'`]carmen:([^"'`]+)["'`]\s*\)/g, (_m, id: string) => {
    if (!required.has(id)) required.set(id, `__carmen_req${required.size}`);
    return required.get(id)!;
  });
  if (required.size) {
    const pre = [...required].map(([id, v]) => `const ${v} = ${load(id)};`).join(' ');
    // after any leading static imports, which must stay first
    const m = /^(?:\s*import\b[^;]*;)*/.exec(code);
    const at = m ? m[0].length : 0;
    code = code.slice(0, at) + pre + code.slice(at);
  }
  // import("carmen:…")
  code = code.replace(/import\(\s*["']carmen:([^"']+)["']\s*\)/g, (_m, id: string) => `globalThis.__carmen.load(${JSON.stringify(id)})`);
  if (code.includes('"carmen:') || code.includes("'carmen:")) {
    const at = code.indexOf('carmen:');
    throw new Error(`unrewritten host import near: ${code.slice(Math.max(0, at - 80), at + 60)}`);
  }
  return code;
}

function carmenPlugin(info: PluginInfo, shared: Set<string>): VitePlugin {
  const inside = (file: string) => file === info.dir || file.startsWith(info.dir + path.sep);
  const legacy = legacyPlugins().includes(info.folder);
  return {
    name: 'carmen-plugin',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (source === ENTRY_ID) return ENTRY_ID;
      if (source.startsWith(PREFIX)) return { id: source, external: true };
      if (!importer) return null;
      const sdk = sdkId(source);
      if (sdk) {
        shared.add(sdk);
        return { id: PREFIX + sdk, external: true };
      }
      const npm = sharedNpmId(source);
      if (npm) {
        shared.add(npm);
        return { id: PREFIX + npm, external: true };
      }
      if (!(source.startsWith('.') || source.startsWith('/') || source.startsWith('@/'))) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved || resolved.external) return resolved;
      const file = resolved.id.split('?')[0];
      if (inside(file) || file.includes(`${path.sep}node_modules${path.sep}`) || !file.startsWith(SRC + path.sep)) return resolved;
      if (resolved.id.includes('?')) throw new Error(`a plugin cannot import a host file with a query: ${source}`);
      if (file.startsWith(path.join(SRC, 'plugins') + path.sep) && path.dirname(file) !== path.join(SRC, 'plugins')) {
        throw new Error(`${path.relative(ROOT, importer)} imports another plugin (${path.relative(ROOT, file)})`);
      }
      if (!legacy) {
        throw new Error(
          `${path.relative(ROOT, importer)} imports host file ${path.relative(ROOT, file)} — import it from ${SDK_PACKAGE} instead (docs/plugin-sdk.md)`,
        );
      }
      const id = coreId(file);
      shared.add(id);
      return { id: PREFIX + id, external: true };
    },
    load(id) {
      if (id !== ENTRY_ID) return null;
      const lines = [`export { default as plugin } from ${JSON.stringify(path.join(info.dir, 'plugin.ts'))};`];
      if (info.hasI18n) lines.push(`export * as i18n from ${JSON.stringify(path.join(info.dir, 'i18n/index.ts'))};`);
      return lines.join('\n');
    },
    transform(code, id) {
      // the host's env, not the build machine's: a plugin zip runs on every environment
      if (!inside(id.split('?')[0]) || !code.includes('import.meta.env')) return null;
      return { code: code.replace(/\bimport\.meta\.env\b/g, 'globalThis.__carmen.env'), map: null };
    },
    renderChunk(code) {
      return { code: rewriteSharedImports(code), map: null };
    },
  };
}

export interface BuildResult {
  info: PluginInfo;
  outDir: string;
  shared: string[];
  css: string[];
  files: string[];
}

export async function buildPlugin(folder: string, outRoot = path.join(ROOT, 'dist/plugins')): Promise<BuildResult> {
  const info = readPluginInfo(folder);
  const outDir = path.join(outRoot, info.slug);
  rmSync(outDir, { recursive: true, force: true });
  const shared = new Set<string>();
  const output = await build({
    configFile: false,
    root: ROOT,
    // chunk URLs relative to plugin.js — the files are served from /api-system/plugins/files/<id>/<version>/
    base: './',
    logLevel: 'warn',
    mode: 'production',
    define: { 'process.env.NODE_ENV': '"production"' },
    resolve: { alias: { '@': SRC } },
    plugins: [carmenPlugin(info, shared), react()],
    build: {
      outDir,
      emptyOutDir: true,
      target: 'es2022',
      minify: true,
      sourcemap: false,
      cssCodeSplit: false,
      copyPublicDir: false,
      modulePreload: { polyfill: false, resolveDependencies: () => [] },
      rollupOptions: {
        input: ENTRY_ID,
        preserveEntrySignatures: 'strict',
        output: {
          format: 'es',
          entryFileNames: 'plugin.js',
          chunkFileNames: 'chunks/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
  });
  const outputs = (Array.isArray(output) ? output : [output]).flatMap((o) => ('output' in o ? o.output : []));
  const files = outputs.map((o) => o.fileName).sort();
  return { info, outDir, shared: [...shared].sort(), css: files.filter((f) => f.endsWith('.css')), files };
}

if (import.meta.main) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('usage: bun scripts/plugins/build-plugin.ts <folder> [--out dir]');
    process.exit(1);
  }
  const outIdx = process.argv.indexOf('--out');
  const result = await buildPlugin(folder, outIdx > 0 ? path.resolve(process.argv[outIdx + 1]) : undefined);
  console.log(`${result.info.id}@${result.info.version} → ${path.relative(ROOT, result.outDir)} (${result.files.length} files, ${result.shared.length} host modules)`);
}
