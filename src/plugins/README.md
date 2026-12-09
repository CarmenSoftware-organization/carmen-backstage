# Plugins

A feature can live in `src/plugins/<id>/` as a plugin, the way a WordPress plugin sits beside core.
Core owns the shell, auth, guards, design system and i18n. A plugin adds itself through a manifest.

Each plugin is its own repo, `CarmenSoftware-organization/carmen-backstage-plugin-<slug>`, mounted
here as a git submodule at `src/plugins/<folder>` (see `.gitmodules`).

## Working with submodules

```bash
git clone --recurse-submodules https://github.com/CarmenSoftware-organization/carmen-backstage.git
git submodule update --init --recursive        # existing clone, after pulling
git submodule update --remote src/plugins/<folder>   # take a plugin's latest main
```

Change a plugin: edit inside `src/plugins/<folder>`, run `bun run typecheck && bun run lint && bun run test`
from the host root, commit and push **in the submodule first**, then commit the new pointer in the host.
A host commit whose pointer was never pushed breaks every other clone.

New plugin: create `carmen-backstage-plugin-<slug>`, `git submodule add <url> src/plugins/<folder>`,
then register it in `bundled.ts`, its `i18n` in `bundledCatalogs.ts`, and its catalog type in `translations.ts`.

## Lifecycle

| WordPress | Backstage |
|---|---|
| Upload plugin (.zip) | Upload a signed zip on `/backstage/plugins` (production, runtime mode) |
| Install / uninstall (source) | `git submodule add` / `git rm` the plugin repo, and add or remove it in `bundled.ts` + `bundledCatalogs.ts` (dev/test) |
| Activate / deactivate | Turn on / off on `/backstage/plugins` (whole plugin, after reload); per feature: `/backstage/features` (`active` / `inactive` / `hide`) |
| `add_menu_page` + menu position | `nav` rows in the manifest, each with a `groupKey` and an `order` |
| Rewrite rules | `routes` in the manifest; core wraps each in the `guard` it names (`private` default, `clusterAdmin`, `authed`, `public`) |

## Layout

```
src/plugins/<id>/
  plugin.ts      manifest (BackstagePlugin): routes, nav, features
  i18n/          en.ts + th.ts: strings only this plugin uses
  pages/         route components (lazy-loaded from plugin.ts)
  components/    UI used only by this plugin
  services/      API calls used only by this plugin
  hooks/, utils/ helpers used only by this plugin
```

## Rules

- A plugin imports the host **only** through `@carmen/backstage-plugin-sdk` (`/ui`, `/hooks`, `/api`, `/utils`, `/tenancy`, `/types`, `/i18n`, `/pages`), npm packages and its own files. Never a host file by path, never another plugin. ESLint `carmen/plugin-sdk-only` and the zip build enforce it; plugins listed in `scripts/plugins/sdk-legacy.json` are not moved yet. See [`docs/plugin-sdk.md`](../../docs/plugin-sdk.md).
- Code two plugins both need lives in core. `src/shared/tenancy/` holds what Organization, Licensing and Cluster Admin share (BU/licence widgets and hooks).
- Core never imports a plugin's files, except `bundled.ts` / `bundledCatalogs.ts` (bundled mode only) and type-only imports in `translations.ts`.
- `plugin.ts` may only `import type` from the SDK root (`BackstagePlugin`, `NavItem`, `FeatureDefinition`); the modules behind them read the registry, so a runtime import would be a cycle.
- Pages are `lazy()` so a plugin adds nothing to the first bundle. Per-route props go in `props`.
- Placement is like WordPress menu position: rows sort by group (`NAV_GROUP_ORDER` / `CATALOG_GROUP_ORDER`), then by `order` inside the group (`orderRows`). A group therefore stays contiguous, and registration order does not matter. Orders use gaps of 10 so a new row can slot in.
- `registry.test.ts` pins the sidebar and feature-page order. Extracting a feature must not move a row; adding a new one updates that list on purpose.

## Runtime plugins (zip install, no rebuild)

Production loads plugins at boot from signed `.zip` packages uploaded on **/backstage/plugins** (super admin),
like WordPress. Development and tests keep compiling the submodules in (`bundled` mode). The plugin source is
the same in both modes. Full design: [`docs/runtime-plugins.md`](../../docs/runtime-plugins.md).

- Release a plugin: bump `version` in its `plugin.ts`, push the plugin repo, then `bun run plugin:pack <folder>`
  and upload the zip. Same version twice is refused (files are cached forever per version).
- A plugin uses core through the host's shared registry, so **renaming or deleting a core file a plugin imports
  breaks that plugin** at load time (it is skipped and listed on the Plugins page). Check `requires.shared`
  in the plugin's `plugin.json` before moving core files.
- Registry readers run after boot: use `pluginRoutes()`, `allBackstageNavItems()`, `getFeatureCatalog()` —
  never capture them in a module-level constant.
- Tests get plugin translations from the setup; a test that needs plugin routes/nav/features imports
  `src/plugins/testing/withBundledPlugins`.

## Translations

Each plugin ships its own strings in `i18n/en.ts` and `i18n/th.ts` (re-exported by `i18n/index.ts`).
`src/plugins/translations.ts` merges them into the core catalog, so keys keep their full path
(`pages.users.title`) and every `t('…')` call stays type-checked. The plugin's `th.ts` is typed as its
`en`, so a missing Thai key is a compile error; a key defined twice (core and plugin, or two plugins)
throws at import.

A subtree moves into a plugin only when that plugin alone uses it. Shared strings (`nav`, `common`,
`entity`, pickers used by core, `pages.licenses`, `pages.businessUnits`, …) stay in `src/i18n/`.

Not yet per plugin: shared types (`src/types/index.ts`).

## Installed

| Folder | Repo | Routes |
|---|---|---|
| `analytics` | `carmen-backstage-plugin-analytics` | `/analytics`, `/activity-events` |
| `aiPurchaseRequestPriceFinder` | `carmen-backstage-plugin-ai-purchase-request-price-finder` | `/ai-purchase-request-price-finder` |
| `scheduling` | `carmen-backstage-plugin-scheduling` | `/cronjobs*` |
| `applications` | `carmen-backstage-plugin-applications` | `/applications*` |
| `communications` | `carmen-backstage-plugin-communications` | `/news*`, `/broadcasts*`, `/backstage/email-settings` |
| `settings` | `carmen-backstage-plugin-settings` | `/backstage/configs` |
| `database` | `carmen-backstage-plugin-database` | `/backstage/migrations`, `/sql-workbench`, `/db-objects`, `/backstage/database-pools*` |
| `tenantOps` | `carmen-backstage-plugin-tenant-ops` | `/tenant-migrations`, `/tenant-seeds`, `/tenant-imports` |
| `reporting` | `carmen-backstage-plugin-reporting` | `/report-templates*`, `/report-form-groups` (+ report designer) |
| `dashboardTemplates` | `carmen-backstage-plugin-dashboard-templates` | `/dashboard-templates` (split from `reporting` in 1.2.0) |
| `usersAccess` | `carmen-backstage-plugin-users-access` | `/users*`, `/backstage/roles*`, `/backstage/category-permissions`, `/backstage/super-admins`, `/backstage/user-backstage*` |
| `organization` | `carmen-backstage-plugin-organization` | `/clusters*`, `/business-units*`, `/customers*` |
| `licensing` | `carmen-backstage-plugin-licensing` | `/licenses*`, `/license-modules*`, `/license-features`, `/license-intakes*` |
| `storageUsage` | `carmen-backstage-plugin-storage-usage` | `/storage-usage` (split from `licensing` in 1.1.0) |
| `clusterAdmin` | `carmen-backstage-plugin-cluster-admin` | `/cluster-admin/*` |
