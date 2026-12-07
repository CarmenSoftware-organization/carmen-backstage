/**
 * Local harness for runtime plugins: serves a host build and stands in for the backend's plugin
 * endpoints, reading signed zips from a folder. Everything else under /api and /api-system is
 * proxied to the real backend, so you can sign in and use the app.
 *
 *   REACT_APP_PLUGIN_MODE=runtime REACT_APP_API_BASE_URL=http://localhost:4599 \
 *     bunx vite build --mode localhost --outDir /tmp/bs-runtime
 *   bun run plugin:serve --host /tmp/bs-runtime --zips dist/plugins --api https://dev.blueledgers.com:4001
 *
 * Zips are verified exactly like the backend does (signature + hashes) with the public key in
 * ~/.carmen/plugin-signing-key.pub.pem or CARMEN_PLUGIN_PUBLIC_KEY.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { verifyPackage, type PluginManifestJson } from './lib/manifest';
import { readZip } from './lib/zip';

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const hostDir = path.resolve(arg('host', 'build')!);
const zipDir = path.resolve(arg('zips', 'dist/plugins')!);
const apiTarget = arg('api', '');
const port = Number(arg('port', '4599'));
const keyId = (process.env.CARMEN_PLUGIN_KEY_ID ?? readFileSync(path.join(homedir(), '.carmen/plugin-signing-key.id'), 'utf8')).trim();
const publicKey = process.env.CARMEN_PLUGIN_PUBLIC_KEY ?? readFileSync(path.join(homedir(), '.carmen/plugin-signing-key.pub.pem'), 'utf8');

interface Installed {
  manifest: PluginManifestJson;
  files: Map<string, Uint8Array>;
}

function loadZips(): Map<string, Installed> {
  const out = new Map<string, Installed>();
  for (const name of existsSync(zipDir) ? readdirSync(zipDir).filter((f) => f.endsWith('.zip')).sort() : []) {
    try {
      const entries = readZip(readFileSync(path.join(zipDir, name)));
      const manifest = verifyPackage(entries, { [keyId]: publicKey });
      out.set(manifest.id, { manifest, files: new Map(entries.map((e) => [e.name, e.data])) });
      console.log(`  ✓ ${name} → ${manifest.id}@${manifest.version}`);
    } catch (e) {
      console.log(`  ✗ ${name}: ${(e as Error).message}`);
    }
  }
  return out;
}

const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.ico': 'image/x-icon',
};
const typeOf = (p: string) => TYPES[path.extname(p)] ?? 'application/octet-stream';
const cors = { 'Access-Control-Allow-Origin': '*' };

console.log(`plugins from ${zipDir}:`);
let plugins = loadZips();

Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (process.env.PLUGIN_SERVE_LOG) console.log(req.method, p);
    if (p === '/api-system/plugins/active') {
      plugins = loadZips();
      const data = [...plugins.values()].map(({ manifest: m }) => ({
        id: m.id, version: m.version, entry: m.entry, css: m.css, requires: m.requires,
        base_url: `/api-system/plugins/files/${m.id}/${m.version}/`,
      }));
      return Response.json({ data }, { headers: cors });
    }
    const file = /^\/api-system\/plugins\/files\/([a-z0-9_]+)\/([0-9.]+)\/(.+)$/.exec(p);
    if (file) {
      const hit = plugins.get(file[1]);
      const body = hit && hit.manifest.version === file[2] ? hit.files.get(file[3]) : undefined;
      if (!body) return new Response('not found', { status: 404, headers: cors });
      return new Response(body, { headers: { ...cors, 'Content-Type': typeOf(file[3]), 'Cache-Control': 'no-cache' } });
    }
    if ((p.startsWith('/api/') || p.startsWith('/api-system/')) && apiTarget) {
      const target = new URL(p + url.search, apiTarget);
      const headers = new Headers(req.headers);
      headers.delete('host');
      return fetch(target, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer(), redirect: 'manual', tls: { rejectUnauthorized: false } } as RequestInit);
    }
    const local = path.join(hostDir, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (p !== '/' && existsSync(local) && !local.endsWith(path.sep)) {
      return new Response(Bun.file(local), { headers: { 'Content-Type': typeOf(local) } });
    }
    return new Response(Bun.file(path.join(hostDir, 'index.html')), { headers: { 'Content-Type': TYPES['.html'] } });
  },
});
console.log(`host ${hostDir} on http://localhost:${port}${apiTarget ? ` (API → ${apiTarget})` : ''}`);
