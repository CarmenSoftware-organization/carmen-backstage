# Plugins

A feature can live in `src/plugins/<id>/` as a plugin, the way a WordPress plugin sits beside core.
Core owns the shell, auth, guards, design system and i18n. A plugin adds itself through a manifest.

## Lifecycle

| WordPress | Backstage |
|---|---|
| Install / uninstall | Add or remove the manifest in `registry.ts` (`INSTALLED_PLUGINS`) |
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
- Nav rows and features name a `groupKey`; core merges them with `mergeByGroup`, so a group stays contiguous. A group with no core rows is placed by `NAV_GROUP_ORDER` / `CATALOG_GROUP_ORDER`.
- `registry.test.ts` pins the sidebar and feature-page order. Extracting a feature must not move a row; adding a new one updates that list on purpose.

Not yet per plugin: i18n strings (still in `src/i18n/en.ts` / `th.ts`) and shared types (`src/types/index.ts`).

## Installed

- `analytics` — `/analytics`, `/activity-events`
