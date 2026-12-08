/**
 * plugin.json — the signed manifest of a plugin package. The backend repeats `verifyPackage` on
 * upload; keep the two in step (canonical JSON, SHA-256 per file, Ed25519 over the canonical bytes).
 */
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import type { ZipEntry } from './zip';

export interface PluginManifestJson {
  id: string;
  slug: string;
  name: string;
  version: string;
  entry: string;
  css: string[];
  requires: { host: string; shared: string[]; sdk?: string };
  /** path → `sha256-<base64>` for every file in the zip except plugin.json */
  files: Record<string, string>;
  signature?: { alg: 'Ed25519'; keyId: string; value: string };
}

export const sha256 = (data: Uint8Array): string => 'sha256-' + createHash('sha256').update(data).digest('base64');

/** JSON with keys sorted at every level and no whitespace: what the signature covers. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort()
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .map((k) => JSON.stringify(k) + ':' + canonicalJson((value as Record<string, unknown>)[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

const signedBytes = (m: PluginManifestJson) => Buffer.from(canonicalJson({ ...m, signature: undefined }), 'utf8');

export function signManifest(m: PluginManifestJson, privateKeyPem: string, keyId: string): PluginManifestJson {
  const value = sign(null, signedBytes(m), createPrivateKey(privateKeyPem)).toString('base64');
  return { ...m, signature: { alg: 'Ed25519', keyId, value } };
}

/**
 * Checks a whole package: manifest shape, signature against the key for its `keyId`, and that the
 * zip holds exactly the listed files with matching hashes.
 * @param publicKeys keyId → PEM
 * @returns the manifest
 * @throws with the first problem found
 */
export function verifyPackage(entries: ZipEntry[], publicKeys: Record<string, string>): PluginManifestJson {
  const manifestEntry = entries.find((e) => e.name === 'plugin.json');
  if (!manifestEntry) throw new Error('plugin.json is missing');
  const m = JSON.parse(Buffer.from(manifestEntry.data).toString('utf8')) as PluginManifestJson;
  for (const k of ['id', 'slug', 'name', 'version', 'entry'] as const) {
    if (typeof m[k] !== 'string' || !m[k]) throw new Error(`plugin.json: \`${k}\` is required`);
  }
  if (!/^[a-z][a-z0-9_]*$/.test(m.id)) throw new Error('plugin.json: `id` must be snake_case');
  if (!/^\d+\.\d+\.\d+$/.test(m.version)) throw new Error('plugin.json: `version` must be x.y.z');
  if (!m.signature || m.signature.alg !== 'Ed25519') throw new Error('package is not signed');
  const pem = publicKeys[m.signature.keyId];
  if (!pem) throw new Error(`unknown signing key "${m.signature.keyId}"`);
  if (!verify(null, signedBytes(m), createPublicKey(pem), Buffer.from(m.signature.value, 'base64'))) {
    throw new Error('signature does not match');
  }
  const listed = Object.keys(m.files ?? {}).sort();
  const present = entries.filter((e) => e.name !== 'plugin.json').map((e) => e.name).sort();
  if (listed.join('\n') !== present.join('\n')) throw new Error('zip contents do not match plugin.json `files`');
  for (const e of entries) {
    if (e.name === 'plugin.json') continue;
    if (e.name.includes('..') || e.name.startsWith('/')) throw new Error(`unsafe path: ${e.name}`);
    if (m.files[e.name] !== sha256(e.data)) throw new Error(`hash mismatch: ${e.name}`);
  }
  if (!m.files[m.entry]) throw new Error('entry file is not in the package');
  return m;
}
