# Runtime plugins (install from .zip, no host rebuild)

Status: **in progress** (branch `feat/runtime-plugins`). Decisions (2026-12-07):

- All 13 plugins become runtime plugins (uploaded as `.zip`, like WordPress).
- The backend stores the files and the installed list (`micro-file` + `micro-cluster`, exposed by `backend-gateway`).
- Only a super admin can upload, and only zips signed with Carmen's Ed25519 key install.

## How it fits together

```mermaid
flowchart LR
  Z[plugin.zip] -->|Upload on /backstage/plugins| GW[backend-gateway /api-system/plugins]
  GW -->|verify signature, store files| F[micro-file / MinIO]
  GW -->|row + status| C[micro-cluster tb_backstage_plugin]
  H[host boot] -->|GET installed list| GW
  H -->|import plugin.js + chunks| GW
  H -. shared modules via globalThis.__carmen .-> P[plugin code]
```

## Two plugin modes

| Mode | Where plugins come from | Used by |
|---|---|---|
| `bundled` | the git submodules under `src/plugins/<folder>`, compiled into the host | `bun run dev`, tests, typecheck, plugin development (HMR) |
| `runtime` | `.zip` files uploaded to the backend, loaded with `import()` at boot | production builds (`REACT_APP_PLUGIN_MODE=runtime`) |

Plugin source is **the same** in both modes: a plugin imports the host through
`@carmen/backstage-plugin-sdk` ([plugin-sdk.md](plugin-sdk.md)). The plugin build turns every import that leaves the plugin folder into a
lookup in the host's shared-module registry, so the plugin uses the host's own React, router, contexts and
services (one instance of each — required for hooks and React context to work).

## Shared modules (the plugin ⇄ host contract)

`globalThis.__carmen` (set by `src/plugins/runtime/shared.ts` before any plugin loads):

| Id | Resolves to |
|---|---|
| `sdk`, `sdk/<sub>` | `@carmen/backstage-plugin-sdk[/<sub>]` (`src/sdk/`) — the only host modules a plugin should use ([plugin-sdk.md](plugin-sdk.md)) |
| `core/<path>` | the host module `src/<path>` (lazy, via `import.meta.glob`) — e.g. `core/components/ui/button`. Legacy: only plugins listed in `scripts/plugins/sdk-legacy.json` |
| `npm/<package>` | the host's copy of an npm package — e.g. `npm/react`, `npm/react-router-dom`, `npm/lucide-react` |

`__carmen.load(id)` returns the module namespace (cached). `__carmen.has(id)` checks existence without loading.

The plugin build (`scripts/plugins/build-plugin.ts`) marks every import outside the plugin folder as
external `carmen:<id>`, then rewrites the emitted chunks:

```js
import { Button as B } from "carmen:sdk/ui";   // from '@carmen/backstage-plugin-sdk/ui'
// becomes
const { Button: B } = await __carmen.load("sdk/ui");
```

A plugin not listed in `sdk-legacy.json` that imports a host file by path fails the build.

npm packages the host does not ship are bundled into the plugin itself.

**Compatibility.** `plugin.json` lists every shared id the plugin needs (`requires.shared`) and the host
range (`requires.host`), and, when it uses the SDK, the SDK range (`requires.sdk`). At boot the host refuses a plugin whose ids it does not have and shows it as
*incompatible* on the Plugins page instead of crashing. Removing or renaming an SDK export is a breaking
change (SDK major); core files behind the SDK can move freely.

## Package format

```
carmen-backstage-plugin-<slug>-<version>.zip
├── plugin.json        manifest + file hashes + signature
├── plugin.js          entry: `export const plugin` (BackstagePlugin) and `export const i18n` ({ en, th })
├── chunks/*.js        lazy pages
└── assets/*.css       optional, injected by the loader
```

`plugin.json`:

```json
{
  "id": "ai_purchase_request_price_finder",
  "slug": "ai-purchase-request-price-finder",
  "name": "AI Purchase Request Price Finder",
  "version": "2.0.0",
  "entry": "plugin.js",
  "css": [],
  "requires": { "host": ">=1.2.0 <2.0.0", "shared": ["npm/react", "sdk/hooks", "sdk/ui"], "sdk": ">=1.0.0 <2.0.0" },
  "files": { "plugin.js": "sha256-…", "chunks/AiProviderManagement-x1y2.js": "sha256-…" },
  "signature": { "alg": "Ed25519", "keyId": "carmen-2026", "value": "base64…" }
}
```

The signature covers the canonical JSON of `plugin.json` **without** `signature` (keys sorted). Because
`files` holds a SHA-256 of every other file, the signature covers the whole package.

## Signing

- `bun run plugin:pack <folder>` builds, hashes and signs. The private key is read from
  `CARMEN_PLUGIN_SIGNING_KEY` (PEM) or `~/.carmen/plugin-signing-key.pem` — never from the repo.
- Public keys live in the backend config (`BACKSTAGE_PLUGIN_PUBLIC_KEYS`, keyed by `keyId`), so a key can be
  rotated by adding a new `keyId` before retiring the old one.
- The backend rejects an upload when the signature, any hash, or the file list does not match.
- Setting up a new server or another packing machine: see [plugin-signing-setup.md](plugin-signing-setup.md).

## Backend API (`/api-system/plugins`, super admin only unless noted)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api-system/plugins` | installed plugins: manifest, status, timestamps |
| `GET` | `/api-system/plugins/active` | **public**, what the host loads at boot: `[{ id, version, baseUrl, entry, css, requires }]` |
| `POST` | `/api-system/plugins` | multipart upload of the zip; verify, store, insert or upgrade (status kept) |
| `PATCH` | `/api-system/plugins/:id/status` | `{ status: 'active' \| 'inactive', doc_version }` |
| `DELETE` | `/api-system/plugins/:id` | remove row and files |
| `GET` | `/api-system/plugins/files/:id/:version/*` | **public**, streams a file, `Content-Type` by extension, `Cache-Control: public, max-age=31536000, immutable` |

The two public routes exist because `import()` cannot send an `Authorization` header. They serve only
signed code, never data.

## Host boot sequence

1. `src/index.tsx` installs `globalThis.__carmen`.
2. `bundled` mode: import the submodule manifests. `runtime` mode: `GET /api-system/plugins/active`, then for each
   plugin check `requires`, inject its CSS and `import(baseUrl + entry)`.
3. `registerPlugin(plugin, i18n)` adds routes, redirects, nav rows, features and translations.
   A plugin that fails to load is recorded with its error and skipped; the rest of the app still boots.
4. Render `<App />`. Everything that reads the registry (routes, sidebar, feature catalog, `t()`) reads it
   after step 3.

## Commands

```bash
bun run plugin:keygen carmen-2026        # once: Ed25519 key in ~/.carmen/ (private key never in git)
bun run plugin:pack aiPurchaseRequestPriceFinder  # → dist/plugins/carmen-backstage-plugin-ai-purchase-request-price-finder-2.0.0.zip
bun run plugin:pack --all
bun run test:plugins                     # build/sign/zip tooling tests

# try runtime mode locally without the backend: build the host, serve it with the zips
REACT_APP_PLUGIN_MODE=runtime REACT_APP_API_BASE_URL=http://localhost:4599 \
  bunx vite build --mode dev --outDir /tmp/bs-runtime
bun run plugin:serve --host /tmp/bs-runtime --zips dist/plugins --api https://dev.blueledgers.com:4001
```

Bump `version` in a plugin's `plugin.ts` for every release: files are served from a versioned path
with an immutable cache, so a new build under the same version would not reach browsers.

## Work plan

1. Host: shared registry, dynamic registry + i18n, boot loader, `bundled` mode identical to today. ✓
2. Tooling: `plugin:build`, `plugin:pack` (zip + sign), `plugin:serve`. ✓ All 13 plugins pack, load in
   `runtime` mode with no failures, every page chunk loads, and sidebar + feature order match `bundled`.
3. Backend: table, storage, endpoints, signature check.
4. Plugins page (`/backstage/plugins`): upload, activate/deactivate, delete, incompatible list.
5. Pack and publish the remaining 12 plugins (GitHub Release asset per plugin repo), switch production to `runtime`.
