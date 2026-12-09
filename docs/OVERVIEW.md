# Carmen Blue Backstage — Overview

Product and architecture overview. For setup and operations, see [DEVELOPMENT.md](./DEVELOPMENT.md). For AI coding guidance, see [../CLAUDE.md](../CLAUDE.md). For routes, see [../SITEMAP.md](../SITEMAP.md).

## What it is

Carmen Blue Backstage is a frontend-only React + TypeScript back-office console for clusters, business units, licences, users, report templates and fleet-wide tenant operations. It is built as a **host plus 15 plugins** (see [Plugins](#plugins)). It talks to a separate NestJS/Prisma backend over HTTPS. The frontend is deployed as a static build to a GCS bucket behind Cloud CDN + a global HTTPS load balancer (Terraform in `infra/gcp/`), published by GitHub Actions via Workload Identity Federation.

## Users and roles

All authenticated users have a `platform_role` that maps to a set of permissions (Backstage RBAC). Route access is enforced client-side in `PrivateRoute` via `hasPermission()` / `requireSuperAdmin`, and on the backend. The allowed login roles are:

| Role | Description |
|------|-------------|
| `platform_admin` | Full access across clusters, BUs, users, report templates |
| `super_admin` | Same as above; reserved for infra owners |
| `support_manager` | Read/write clusters, BUs, users, report templates |
| `support_staff` | Read/write clusters, BUs, users, report templates |
| `security_officer` | Sign-in permitted; routes restricted by role guards |

Users outside this list are rejected at login with an "access denied" message. See `src/context/AuthContext.tsx` for the enforcement list.

## Core entities

**Cluster.** A tenant grouping. Holds a code, name, logo, BU count, license limit for BUs, and a set of assigned users. Managed under `/clusters`.

**Business Unit (BU).** A hotel or company within a cluster. Holds hotel/company contact info, timezone, date/time formats, a key-value config array, and a DB connection. Managed under `/business-units`.

**User.** A person with login credentials. Holds email, platform_role, first/middle/last name, and a list of business unit assignments per cluster. Managed under `/users`.

**Report Template.** An XML-based report definition. Holds a Dialog XML (form parameters) and a Content XML (report layout, often imported from `.frx` files). Can be restricted per BU via allow/deny lists. Managed under `/report-templates`.

**Tenant Migration.** A deploy-operation orchestration feature. Holds batch deploy queues and streams migration progress from the backend via NDJSON. It enables applying configurations across tenant clusters with real-time UI updates. Managed under `/tenant-migrations`.

**Application.** An API-client record whose `id` (UUID) *is* the `x-app-id` value. Holds a name, description, `is_active`, `allow_all`, and a set of allowed API names (selected via a grouped, per-module accordion). Read/write models are asymmetric (see CLAUDE.md). Managed under `/applications`; `platform_admin`-only.

**News & Broadcast.** News is an editorial CRUD entity with image upload, surfaced publicly on the changelog page. Broadcast composes a notification with system-wide or per-BU targeting and optional scheduling. Managed under `/news` and `/broadcasts`.

**Backstage RBAC.** Backstage roles bundle permissions (`<module>.<action>`). The permission catalog (`/backstage/permissions`) is read-only; roles are managed under `/backstage/roles`, super admins under `/backstage/super-admins`, and user ↔ platform-role scope under `/backstage/user-backstage`. Guards throughout the app check permissions rather than hard-coded role names.

## Architecture

```
┌────────────────┐   HTTPS    ┌───────────────────────────────┐
│ Browser (SPA)  │──────────▶│ Cloud CDN + global HTTPS LB    │
│ React + Router │            │ (GCS bucket: static build/)   │
└────────────────┘            └───────────────────────────────┘
        │
        │ /api, /api-system (dev only: proxied); production: absolute URL, cross-origin
        ▼
┌────────────────────────────────────────────┐
│ Backend (NestJS/Prisma) — separate service │
│ base: REACT_APP_API_BASE_URL               │
└────────────────────────────────────────────┘
```

- **In development:** `vite.config.mts` (`server.proxy`) configures `/api` and `/api-system` proxies, but they never fire: `src/services/api.ts` gives axios an absolute `baseURL`, so the browser calls the backend directly in every mode and the backend must allow origin `http://localhost:3304` (see `docs/DEVELOPMENT.md` → Dev proxy).
- **In production:** Cloud CDN + the global HTTPS load balancer serve the static SPA from the GCS bucket; the browser calls the backend directly over HTTPS. CORS is handled by the backend, which must allow the frontend origin.
- **Auth:** JWT stored in `localStorage`, sent as `Authorization: Bearer <token>` by an axios request interceptor. A response interceptor refreshes the token on a 401 (`src/services/tokenRefresh.ts`) and retries the request; only a failed refresh (or a 401 on the retry) clears the session and redirects to `/login`. A 403 is not a session error — it reaches the caller, which shows it via `parseApiError` + toast.

## Plugins

The repo is a **host** in the WordPress sense; each feature area is a **plugin** in its own public repo
(`CarmenSoftware-organization/carmen-backstage-plugin-<slug>`), mounted as a git submodule at
`src/plugins/<folder>`. A plugin's `plugin.ts` manifest declares:

- **routes** — core renders them and wraps each in the guard it names (`private` = `PrivateRoute`, `clusterAdmin`, `authed`, `public`), with optional `props` and `redirects` for old paths;
- **nav** — sidebar rows, sorted by group then an explicit `order` (like a WordPress menu position);
- **features** — rows on the `/backstage/features` switchboard (`active` / `inactive` / `hide`), which is how a plugin is turned on or off without a deploy;
- **i18n** — its own `i18n/en.ts` + `th.ts`, merged into the core catalog with unchanged keys.

`src/plugins/registry.ts` installs the manifests and `src/plugins/translations.ts` merges their strings. A plugin
imports core only through `@carmen/backstage-plugin-sdk` ([plugin-sdk.md](plugin-sdk.md)) and never another plugin; code that several plugins share lives in core (`src/shared/tenancy/`
for Organization, Licensing and Cluster Admin). Full rules: [`src/plugins/README.md`](../src/plugins/README.md).

| Folder | Covers |
|---|---|
| `organization` | Clusters, business units, customers, staff notes |
| `tenantOps` | Tenant migrations, seed data, data import |
| `usersAccess` | Users, roles, permission catalog, super admins, user ↔ role scope |
| `licensing` | Licences, subscriptions, modules, features, intakes, storage usage |
| `reporting` | Report templates, form groups, dashboard templates, Carmen Report Designer |
| `communications` | News, broadcasts, email settings |
| `analytics` | Usage analytics, activity events |
| `scheduling` | Cron jobs |
| `settings` | Backstage configuration |
| `applications` | Applications (`x-app-id`) |
| `aiPurchaseRequestPriceFinder` | AI Purchase Request Price Finder (AI providers for purchase requests) |
| `database` | SQL workbench, DB object fleet, database pools, Backstage migrations |
| `clusterAdmin` | Customer-side cluster admin view (`/cluster-admin/*`) |

## Tech stack

- **Language & framework:** React 19, TypeScript 5 (strict mode), Vite 8
- **Routing:** react-router-dom v7
- **Styling:** Tailwind CSS 4 + CSS custom properties (HSL), Inter font, class-based light/dark theme; flat surfaces (`bg-card`/`bg-background` + 1px border) — glassmorphism was removed in the enterprise redesign
- **Components:** shadcn/ui primitives (Radix UI + CVA) — Fluent UI was fully removed in the enterprise redesign
- **Tables:** TanStack Table v8 + React Virtual (`@tanstack/react-virtual`)
- **Code editor:** CodeMirror 6 (XML / SQL) — report templates (reporting plugin) and the SQL workbench (database plugin)
- **HTTP:** Axios 1.16 with interceptors (`src/services/api.ts`)
- **Toasts:** Sonner
- **Icons:** lucide-react
- **Package manager:** Bun (primary) or npm; Node 24.x
- **Tests:** Vitest + React Testing Library (unit/component, co-located `*.test.tsx`); E2E is a standalone Playwright suite in the sibling repo `../carmen-backstage-e2e`

## Project structure

```
src/
  App.tsx                 # Core routes + renders every plugin route inside its guard
  plugins/
    registry.ts           # filled at boot (bundled.ts in dev/test, signed zips in production)
    translations.ts       # Merges each plugin's i18n into the core catalog
    types.ts              # BackstagePlugin / PluginRoute manifest types
    orderRows.ts          # Sorts sidebar + feature rows by group, then `order`
    README.md             # Plugin rules and submodule workflow
    <folder>/             # One git submodule per plugin (carmen-backstage-plugin-<slug>)
      plugin.ts           #   manifest: routes, redirects, nav, features
      pages/ components/ services/ hooks/ utils/
      i18n/               #   en.ts + th.ts for strings only this plugin uses
  pages/                  # Core pages only: Landing, Login, AuthCallback, Dashboard, Profile,
                          #   Changelog, FeatureFlagManagement, Forbidden, NotFound, ComingSoon
  components/
    Layout.tsx  Sidebar.tsx  nav/   # App shell; core nav rows in nav/backstageNav.ts
    PrivateRoute.tsx  ClusterAdminRoute.tsx  AuthedRoute.tsx   # Route guards
    ui/                   # shadcn/ui primitives
  shared/tenancy/         # BU / licence widgets and hooks shared by organization, licensing, clusterAdmin
  services/               # axios instance (api.ts) + services used by core or by several plugins
  context/                # AuthContext (hasPermission, isSuperAdmin), FeatureFlagContext, …
  hooks/  utils/  lib/    # Shared hooks and helpers
  types/index.ts          # Shared interfaces (all plugins)
  i18n/                   # Core EN/TH catalog, TKey types, mergeCatalogs
  **/*.test.{ts,tsx}      # Co-located Vitest unit/component tests (plugins included)
```

Top-level:

```
.gitmodules               # The 15 plugin submodules
vite.config.mts           # Vite config: React plugin, proxy, envPrefix, outDir
vitest.config.mts         # Vitest (jsdom) config
scripts/                  # Release, report-engine check, report-render build
CLAUDE.md / AGENTS.md     # AI coding guides
README.md                 # GitHub landing
SITEMAP.md                # Every route (core and per plugin) and the sidebar
docs/
  OVERVIEW.md             # This file
  DEVELOPMENT.md          # Setup + plugins/submodules + ops + auth + e2e + GCP deploy + CI
  superpowers/            # Design specs and implementation plans (historical paths may predate the plugin split)
```

## Where things live

| Looking for… | Go to… |
|---|---|
| A feature page (list or edit view) | `src/plugins/<folder>/pages/` — find the folder in [SITEMAP.md](../SITEMAP.md) |
| A route, its permission or feature flag | the plugin's `src/plugins/<folder>/plugin.ts` (core pages: `src/App.tsx`) |
| A sidebar row | the plugin's `plugin.ts` → `nav` (core rows: `src/components/nav/backstageNav.ts`) |
| A string | the plugin's `i18n/en.ts` + `th.ts` if only it uses it, else `src/i18n/` |
| An API call | the plugin's `services/` if only it uses it, else `src/services/<entity>Service.ts` |
| A shared type | `src/types/index.ts` |
| A shadcn primitive | `src/components/ui/<name>.tsx` |
| A helper / validator | `src/utils/` (or the plugin's `utils/`) |
| The auth state | `src/context/AuthContext.tsx` |
| The report designer | `src/plugins/reporting/carmenReportDesigner/` |
| A unit/component test | co-located `*.test.tsx` beside the source |
| An e2e test | sibling repo `../carmen-backstage-e2e` (Playwright) |

## Related docs

- [DEVELOPMENT.md](./DEVELOPMENT.md) — setup, env, API, auth, GCP deployment, CI
- [../CLAUDE.md](../CLAUDE.md) — patterns and conventions (primary source of truth)
- [../SITEMAP.md](../SITEMAP.md) — routes and navigation
- [../src/plugins/README.md](../src/plugins/README.md) — plugin manifest, rules, submodules
- [../README.md](../README.md) — GitHub landing
