# Carmen Blue Backstage

**Version 1.2.0** · React + TypeScript back-office console for the Carmen inventory platform: clusters, business units, licences, users, report templates and fleet-wide tenant operations. Backed by a separate NestJS/Prisma API.

The version shown in the app comes from `src/data/changelog.json`, not `package.json`.

## Architecture: a host plus plugins

Backstage works like WordPress core plus `wp-content/plugins`. This repo is the **host** (shell, auth, guards,
design system, shared code, i18n). Each feature area is a **plugin**: its own repo, mounted as a git submodule at
`src/plugins/<folder>`, that declares its routes, sidebar rows, feature flags and EN/TH strings in a manifest.

| Plugin | Repo | What it covers |
|---|---|---|
| `organization` | [carmen-backstage-plugin-organization](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-organization) | Clusters, business units, customers (AR), staff notes |
| `tenantOps` | [carmen-backstage-plugin-tenant-ops](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-tenant-ops) | Tenant migrations, seed data, data import |
| `usersAccess` | [carmen-backstage-plugin-users-access](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-users-access) | Users, Backstage roles, permission catalog, super admins, user ↔ role scope |
| `licensing` | [carmen-backstage-plugin-licensing](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-licensing) | Licences and subscriptions, modules, features, intakes, storage usage |
| `reporting` | [carmen-backstage-plugin-reporting](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-reporting) | Report templates, form groups, dashboard templates, Carmen Report Designer |
| `communications` | [carmen-backstage-plugin-communications](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-communications) | News, broadcasts, email settings |
| `analytics` | [carmen-backstage-plugin-analytics](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-analytics) | Usage analytics, activity events |
| `scheduling` | [carmen-backstage-plugin-scheduling](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-scheduling) | Cron jobs |
| `settings` | [carmen-backstage-plugin-settings](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-settings) | Backstage configuration |
| `applications` | [carmen-backstage-plugin-applications](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-applications) | Applications (`x-app-id`), API-name selector, service status, app secret |
| `aiPurchaseRequestPriceFinder` | [carmen-backstage-plugin-ai-purchase-request-price-finder](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-ai-purchase-request-price-finder) | Purchase Request AI providers |
| `database` | [carmen-backstage-plugin-database](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-database) | SQL workbench, DB object fleet, database pools, Backstage migrations |
| `clusterAdmin` | [carmen-backstage-plugin-cluster-admin](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-cluster-admin) | The customer-side cluster admin view (`/cluster-admin/*`) |

Turn a plugin's pages on or off at `/backstage/features` (`active` / `inactive` / `hide`). How to write,
install or change a plugin: [src/plugins/README.md](src/plugins/README.md).

The host itself keeps the landing and login pages, the dashboard, profile, changelog, the feature-flag
switchboard, and everything shared: layout and sidebar, route guards, `components/ui`, services, hooks,
utils, `src/shared/tenancy/` (code Organization, Licensing and Cluster Admin share), types and core i18n.

## Quick start

```bash
git clone --recurse-submodules https://github.com/CarmenSoftware-organization/carmen-backstage.git
cd carmen-backstage
cp .env.example .env.localhost   # edit REACT_APP_API_BASE_URL — never a bare .env (it leaks into every mode)
bun install                      # or: npm install
bun start                        # dev server at http://localhost:3304
```

Already cloned without submodules, or pulled a change to them:

```bash
git submodule sync && git submodule update --init --recursive
```

## Tech stack

- React 19 + TypeScript 5 (strict), Vite 8, react-router-dom 7
- Tailwind CSS 4 + shadcn/ui (Radix UI primitives + CVA), Inter font, class-based dark mode
- TanStack Table v8 + `@tanstack/react-virtual`
- CodeMirror 6 (XML / SQL editors)
- Axios, Sonner, lucide-react, Zustand
- Vitest + React Testing Library (co-located unit/component tests)
- Bun (primary) / npm, Node 24.x

## Docs

| Document | What it covers |
|---|---|
| [docs/OVERVIEW.md](docs/OVERVIEW.md) | Product, architecture, entities, project structure |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, env, API, auth, plugins and submodules, GCP deployment, CI, troubleshooting |
| [src/plugins/README.md](src/plugins/README.md) | Plugin manifest, rules, translations, submodule workflow |
| [CLAUDE.md](CLAUDE.md) | Code conventions and patterns (primary source of truth) |
| [SITEMAP.md](SITEMAP.md) | Every route (core and per plugin) and the sidebar |

## Deployment

Static SPA, three separate targets. Nothing deploys on its own:

- **DEV** — `gh workflow run deploy-dev.yml --ref main` ships to `dev.blueledgers.com:9902`.
- **Vercel (production)** — tracks the `vercel` branch, not `main`: `git push origin main:vercel`.
- **GCP** — Cloud Storage bucket behind an HTTPS load balancer with Cloud CDN (Terraform in `infra/gcp/`);
  `deploy-gcs.yml` is `workflow_dispatch` only.

Every workflow checks out submodules (`submodules: recursive`); the plugin repos are public, so no token is needed.
See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#ci-workflows).

---

© CarmenSoftware
