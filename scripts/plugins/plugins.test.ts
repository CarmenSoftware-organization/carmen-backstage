// bun test scripts/plugins
import { describe, expect, it } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { legacyPlugins, rewriteSharedImports, sdkId } from './build-plugin';
import { sdkExports } from './migrate-to-sdk';
import { canonicalJson, sha256, signManifest, verifyPackage, type PluginManifestJson } from './lib/manifest';
import { readZip, writeZip } from './lib/zip';

describe('rewriteSharedImports', () => {
  it('turns named, default, namespace and side-effect imports into shared lookups', () => {
    const out = rewriteSharedImports(
      'import{a as b,c}from"carmen:core/x";import d,{e}from"carmen:npm/react";import*as f from"carmen:npm/sonner";import"carmen:core/y";',
    );
    expect(out).toContain('await globalThis.__carmen.load("core/x")');
    expect(out).toMatch(/const \{ "a": b, c \} = __carmen_m0;/);
    expect(out).toMatch(/const d = __carmen_m1\.default;/);
    expect(out).toContain('const f = await globalThis.__carmen.load("npm/sonner");');
    expect(out).toContain('globalThis.__carmen.load("core/y")');
    expect(out).not.toContain('carmen:');
  });

  it('rewrites dynamic imports and re-exports', () => {
    const out = rewriteSharedImports('const p=import("carmen:core/pages/Profile");export{a as b}from"carmen:core/x";');
    expect(out).toContain('const p=globalThis.__carmen.load("core/pages/Profile")');
    expect(out).toMatch(/export \{ __carmen_m0_0 as b \};/);
  });

  it('preloads host modules that bundled CommonJS code requires', () => {
    const out = rewriteSharedImports('import{x}from"./a.js";var R=__require("carmen:npm/react");var S=__require("carmen:npm/react");');
    expect(out).toBe('import{x}from"./a.js";const __carmen_req0 = await globalThis.__carmen.load("npm/react");var R=__carmen_req0;var S=__carmen_req0;');
  });

  it('refuses export * from a host module', () => {
    expect(() => rewriteSharedImports('export*from"carmen:core/x";')).toThrow(/not supported/);
  });

  it('leaves plugin-local imports alone', () => {
    const code = 'import{t as e}from"./chunks/a.js";';
    expect(rewriteSharedImports(code)).toBe(code);
  });
});

describe('zip', () => {
  it('round-trips entries', () => {
    const entries = [
      { name: 'plugin.js', data: Buffer.from('export const plugin = 1;') },
      { name: 'chunks/ไทย.js', data: Buffer.alloc(5000, 7) },
    ];
    const back = readZip(writeZip(entries));
    expect(back.map((e) => e.name).sort()).toEqual(['chunks/ไทย.js', 'plugin.js']);
    expect(Buffer.from(back.find((e) => e.name === 'chunks/ไทย.js')!.data).equals(entries[1].data)).toBe(true);
  });
});

describe('signed package', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const priv = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const pub = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const js = Buffer.from('export const plugin = {};');
  const base: PluginManifestJson = {
    id: 'demo', slug: 'demo', name: 'Demo', version: '1.0.0', entry: 'plugin.js', css: [],
    requires: { host: '>=1.2.0 <2.0.0', shared: ['npm/react'] }, files: { 'plugin.js': sha256(js) },
  };
  const pack = (m: PluginManifestJson, files = [{ name: 'plugin.js', data: js }]) =>
    readZip(writeZip([...files, { name: 'plugin.json', data: Buffer.from(JSON.stringify(m)) }]));

  it('verifies a correctly signed package', () => {
    expect(verifyPackage(pack(signManifest(base, priv, 'k1')), { k1: pub }).id).toBe('demo');
  });

  it('rejects a tampered manifest, a tampered file, an extra file and an unknown key', () => {
    const signed = signManifest(base, priv, 'k1');
    expect(() => verifyPackage(pack({ ...signed, version: '1.0.1' }), { k1: pub })).toThrow(/signature/);
    expect(() => verifyPackage(pack(signed, [{ name: 'plugin.js', data: Buffer.from('evil()') }]), { k1: pub })).toThrow(/hash/);
    expect(() => verifyPackage(pack(signed, [{ name: 'plugin.js', data: js }, { name: 'x.js', data: js }]), { k1: pub })).toThrow(/do not match/);
    expect(() => verifyPackage(pack(signed), { other: pub })).toThrow(/unknown signing key/);
    expect(() => verifyPackage(pack(base), { k1: pub })).toThrow(/not signed/);
  });

  it('signs canonical JSON regardless of key order', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, 1], c: null } })).toBe('{"a":{"c":null,"d":[2,1]},"b":1}');
  });
});

describe('@carmen/backstage-plugin-sdk', () => {
  it('maps the package and its subpaths to shared ids', () => {
    expect(sdkId('@carmen/backstage-plugin-sdk')).toBe('sdk');
    expect(sdkId('@carmen/backstage-plugin-sdk/ui')).toBe('sdk/ui');
    expect(sdkId('react')).toBeNull();
    expect(sdkId('@carmen/backstage-plugin-sdkx')).toBeNull();
  });

  it('refuses a subpath the SDK does not have', () => {
    expect(() => sdkId('@carmen/backstage-plugin-sdk/nope')).toThrow(/no subpath/);
    expect(() => sdkId('@carmen/backstage-plugin-sdk/version')).toThrow(/no subpath/);
    expect(() => sdkId('@carmen/backstage-plugin-sdk/ui/button')).toThrow(/no subpath/);
  });

  it('lists only plugin folders that exist as legacy', () => {
    for (const folder of legacyPlugins()) {
      expect(existsSync(path.join(import.meta.dir, '../../src/plugins', folder, 'plugin.ts'))).toBe(true);
    }
  });

  it('knows where the SDK exports each host symbol (migrate-to-sdk)', () => {
    const map = sdkExports();
    const src = path.join(import.meta.dir, '../../src');
    expect(map.get(path.join(src, 'components/ui/button.tsx'))?.get('Button')).toEqual({ sub: 'ui', name: 'Button' });
    expect(map.get(path.join(src, 'components/Layout.tsx'))?.get('default')).toEqual({ sub: 'ui', name: 'Layout' });
    expect(map.get(path.join(src, 'utils/buLicense.ts'))?.get('licenseStatus')).toEqual({ sub: 'utils', name: 'buLicenseStatus' });
    expect(map.get(path.join(src, 'types/index.ts'))?.get('*')).toEqual({ sub: 'types', name: '*' });
    expect(map.get(path.join(src, 'plugins/types.ts'))?.get('BackstagePlugin')).toEqual({ sub: '', name: 'BackstagePlugin' });
  });
});
