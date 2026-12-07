# Plugins

A feature can live in `src/plugins/<id>/` as a plugin, the way a WordPress plugin sits beside core.
Core owns the shell, auth, guards, design system and i18n. A plugin adds itself through a manifest.

Each plugin is its own repo, `CarmenSoftware-organization/backstage-plugin-<slug>`, mounted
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

New plugin: create `backstage-plugin-<slug>`, `git submodule add <url> src/plugins/<folder>`,
then add its manifest to `INSTALLED_PLUGINS` in `registry.ts`.

## Lifecycle

| WordPress | Backstage |
|---|---|
| Install / uninstall | `git submodule add` / `git rm` the plugin repo, and add or remove its manifest in `registry.ts` |
| Activate / deactivate | Feature flag at `/backstage/features` (`active` / `inactive` / `hide`) |
| `add_menu_page` | `nav` rows in the manifest |
| Rewrite rules | `routes` in the manifest; core wraps each in `<PrivateRoute>` |

## Layout

```
src/plugins/<id>/
  plugin.ts      manifest (BackstagePlugin): routes, nav, features
  pages/         route components (lazy-loaded from plugin.ts)
  components/    UI used only by this plugin
  services/      API calls used only by this plugin
  hooks/, utils/ helpers used only by this plugin
```

## Rules

- A plugin imports from core (`components/`, `hooks/`, `utils/`, `services/api`), never from another plugin or from `src/pages/`.
- Core never imports a plugin's files, except `registry.ts` importing each `plugin.ts`.
- `plugin.ts` may only `import type` from `components/nav/backstageNav` and `constants/featureFlags`; those read the registry, so a runtime import would be a cycle.
- Pages are `lazy()` so a plugin adds nothing to the first bundle.
- Anchor `after`/`before` on **core** rows only (a plugin may be uninstalled; a missing anchor falls back to group placement). When several plugins anchor on the same row, their order in `INSTALLED_PLUGINS` decides.
- Nav rows and features name a `groupKey`; core merges them with `mergeByGroup`, so a group stays contiguous. A group with no core rows is placed by `NAV_GROUP_ORDER` / `CATALOG_GROUP_ORDER`.
- `registry.test.ts` pins the sidebar and feature-page order. Extracting a feature must not move a row; adding a new one updates that list on purpose.

Not yet per plugin: i18n strings (still in `src/i18n/en.ts` / `th.ts`) and shared types (`src/types/index.ts`).

## Installed

| Folder | Repo | Routes |
|---|---|---|
| `analytics` | `backstage-plugin-analytics` | `/analytics`, `/activity-events` |
| `aiProviders` | `backstage-plugin-ai-providers` | `/purchase-request-ai-providers` |
| `scheduling` | `backstage-plugin-scheduling` | `/cronjobs*` |
| `applications` | `backstage-plugin-applications` | `/applications*` |
| `communications` | `backstage-plugin-communications` | `/news*`, `/broadcasts*`, `/backstage/email-settings` |
| `settings` | `backstage-plugin-settings` | `/backstage/configs` |
| `database` | `backstage-plugin-database` | `/backstage/migrations`, `/sql-workbench`, `/db-objects`, `/backstage/database-pools*` |
| `tenantOps` | `backstage-plugin-tenant-ops` | `/tenant-migrations`, `/tenant-seeds`, `/tenant-imports` |
