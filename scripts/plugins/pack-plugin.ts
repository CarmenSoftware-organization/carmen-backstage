/**
 * Builds, hashes, signs and zips plugins for upload on the Plugins page (/backstage/plugins).
 *
 *   bun run plugin:pack <folder> [<folder> …] | --all     [--out dist/plugins]
 *   bun run plugin:keygen [keyId]                          # once per signing key
 *
 * Signing key: CARMEN_PLUGIN_SIGNING_KEY (PEM) + CARMEN_PLUGIN_KEY_ID, or the files written by
 * `plugin:keygen` in ~/.carmen/. Never commit a private key. See docs/runtime-plugins.md.
 */
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlugin } from './build-plugin';
import { SDK_VERSION } from '../../src/sdk/version';
import { sha256, signManifest, verifyPackage, type PluginManifestJson } from './lib/manifest';
import { writeZip, type ZipEntry } from './lib/zip';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KEY_DIR = path.join(homedir(), '.carmen');
const KEY_FILE = path.join(KEY_DIR, 'plugin-signing-key.pem');
const KEY_ID_FILE = path.join(KEY_DIR, 'plugin-signing-key.id');

function signingKey(): { pem: string; keyId: string } {
  const pem = process.env.CARMEN_PLUGIN_SIGNING_KEY ?? (existsSync(KEY_FILE) ? readFileSync(KEY_FILE, 'utf8') : '');
  const keyId = process.env.CARMEN_PLUGIN_KEY_ID ?? (existsSync(KEY_ID_FILE) ? readFileSync(KEY_ID_FILE, 'utf8').trim() : '');
  if (!pem || !keyId) {
    throw new Error('no signing key: set CARMEN_PLUGIN_SIGNING_KEY + CARMEN_PLUGIN_KEY_ID, or run `bun run plugin:keygen`');
  }
  return { pem, keyId };
}

function hostRange(): string {
  const v = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version as string;
  const [major, minor] = v.split('.').map(Number);
  return `>=${major}.${minor}.0 <${major + 1}.0.0`;
}

/** `1.4.2` → `>=1.4.0 <2.0.0`: any later SDK with the same major (minor adds exports, never removes). */
function sdkRange(): string {
  const [major, minor] = SDK_VERSION.split('.').map(Number);
  return `>=${major}.${minor}.0 <${major + 1}.0.0`;
}

function walk(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  });
}

export async function packPlugin(folder: string, outRoot = path.join(ROOT, 'dist/plugins')): Promise<string> {
  const { pem, keyId } = signingKey();
  const built = await buildPlugin(folder, outRoot);
  const entries: ZipEntry[] = walk(built.outDir).map((name) => ({ name, data: readFileSync(path.join(built.outDir, name)) }));
  const unsigned: PluginManifestJson = {
    id: built.info.id,
    slug: built.info.slug,
    name: built.info.name,
    version: built.info.version,
    entry: 'plugin.js',
    css: built.css,
    requires: {
      host: hostRange(),
      shared: built.shared,
      ...(built.shared.some((id) => id === 'sdk' || id.startsWith('sdk/')) ? { sdk: sdkRange() } : {}),
    },
    files: Object.fromEntries(entries.map((e) => [e.name, sha256(e.data)])),
  };
  const manifest = signManifest(unsigned, pem, keyId);
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  writeFileSync(path.join(built.outDir, 'plugin.json'), manifestBytes);
  entries.push({ name: 'plugin.json', data: manifestBytes });
  const zipPath = path.join(outRoot, `carmen-backstage-plugin-${built.info.slug}-${built.info.version}.zip`);
  writeFileSync(zipPath, writeZip(entries));
  return zipPath;
}

function keygen(keyId: string): void {
  if (existsSync(KEY_FILE)) throw new Error(`${KEY_FILE} already exists — refusing to overwrite a signing key`);
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  mkdirSync(KEY_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(KEY_FILE, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  writeFileSync(KEY_ID_FILE, keyId + '\n', { mode: 0o600 });
  const pub = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  writeFileSync(path.join(KEY_DIR, 'plugin-signing-key.pub.pem'), pub);
  console.log(`private key: ${KEY_FILE} (keep it secret; back it up)\nkey id: ${keyId}\npublic key (give to the backend as BACKSTAGE_PLUGIN_PUBLIC_KEYS):\n${pub}`);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args[0] === 'keygen') {
    keygen(args[1] ?? `carmen-${new Date().getFullYear()}`);
    process.exit(0);
  }
  const outIdx = args.indexOf('--out');
  const outRoot = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : undefined;
  const rest = args.filter((_a, i) => outIdx < 0 || (i !== outIdx && i !== outIdx + 1));
  const folders = rest.includes('--all')
    ? readdirSync(path.join(ROOT, 'src/plugins')).filter((d) => existsSync(path.join(ROOT, 'src/plugins', d, 'plugin.ts'))).sort()
    : rest;
  if (!folders.length) {
    console.error('usage: bun run plugin:pack <folder> [<folder> …] | --all [--out dir]');
    process.exit(1);
  }
  const pubFile = path.join(KEY_DIR, 'plugin-signing-key.pub.pem');
  for (const folder of folders) {
    const zip = await packPlugin(folder, outRoot);
    // self-check with the matching public key when it is on this machine
    if (existsSync(pubFile)) {
      const { readZip } = await import('./lib/zip');
      verifyPackage(readZip(readFileSync(zip)), { [signingKey().keyId]: readFileSync(pubFile, 'utf8') });
    }
    console.log(`${folder} → ${path.relative(ROOT, zip)} (${(statSync(zip).size / 1024).toFixed(0)} KB)`);
  }
}
