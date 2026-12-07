# SITEMAP

Every route in the Carmen Blue Backstage SPA. Core routes live in `src/App.tsx`; every other route is
declared by a plugin in `src/plugins/<folder>/plugin.ts` (each plugin is its own repo, mounted as a git
submodule). Regenerate this file from the manifests when routes change.

Guards: `private` = `PrivateRoute` (`requiredPermission` via `hasPermission()`, or `requireSuperAdmin`);
`clusterAdmin` = `ClusterAdminRoute`; `authed` = `AuthedRoute`; `public` = no guard. A failed check renders
`<Forbidden />` in place (URL unchanged). **Feature** is the switch at `/backstage/features`
(`active` / `inactive` → Coming soon / `hide` → 404).

## Core routes (`src/App.tsx`)

| Path | Component | Access |
|---|---|---|
| `/` | `Landing` | Public |
| `/login` | `Login` | Public |
| `/login/callback` | `AuthCallback` | Public |
| `/changelog` | `Changelog` | Public |
| `/dashboard` | `Dashboard` | Signed in |
| `/backstage/features` | `FeatureFlagManagement` | `feature_flag.manage` (never feature-gated) |
| `/profile` | `Profile` | Signed in |
| `/403` | `Forbidden` | Signed in |
| `/platform/*` | `LegacyPlatformRedirect` | Public — old `/platform/*` → `/backstage/*` |
| `*` | `NotFound` | — |

## Organization — `src/plugins/organization` ([carmen-backstage-plugin-organization](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-organization))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/clusters` | `ClusterManagement` | `cluster.read` | `clusters` |
| `/clusters/new` | `ClusterEdit` | `cluster.create` | `clusters` |
| `/clusters/:id/edit` | `ClusterEdit` | `cluster.update` | `clusters` |
| `/business-units` | `BusinessUnitManagement` | `cluster.read` | `business_units` |
| `/business-units/new` | `BusinessUnitEdit` | `cluster.create` | `business_units` |
| `/business-units/:id/edit` | `BusinessUnitEdit` | `cluster.update` | `business_units` |
| `/customers` | `CustomerManagement` | `customer.read` | `customers` |
| `/customers/new` | `CustomerEdit` | `customer.manage` | `customers` |
| `/customers/:id/edit` | `CustomerEdit` | `customer.read` | `customers` |

## Tenant Operations — `src/plugins/tenantOps` ([carmen-backstage-plugin-tenant-ops](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-tenant-ops))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/tenant-migrations` | `TenantMigrationManagement` | `tenant_migration.read` | `tenant_migrations` |
| `/tenant-seeds` | `TenantSeedManagement` | `tenant_seed.read` | `tenant_seeds` |
| `/tenant-imports` | `TenantImportWizard` | `data_import.manage` | `tenant_imports` |

## Users & Access — `src/plugins/usersAccess` ([carmen-backstage-plugin-users-access](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-users-access))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/users` | `UserManagement` | `user.read` | `users` |
| `/users/new` | `UserEdit` | `user.create` | `users` |
| `/users/:id/edit` | `UserEdit` | `user.update` | `users` |
| `/backstage/roles` | `RoleManagement` | `backstage_role.read` | `backstage_roles` |
| `/backstage/roles/new` | `RoleEdit` | `backstage_role.create` | `backstage_roles` |
| `/backstage/roles/:id/edit` | `RoleEdit` | `backstage_role.update` | `backstage_roles` |
| `/backstage/category-permissions` | `PermissionCatalog` | Signed in | — |
| `/backstage/super-admins` | `SuperAdminManagement` | Super admin only | `super_admins` |
| `/backstage/user-backstage` | `UserBackstageManagement` | `user_backstage.read` | `user_backstage` |
| `/backstage/user-backstage/:userId` | `UserBackstageEdit` | `user_backstage.read` | `user_backstage` |

## Licensing — `src/plugins/licensing` ([carmen-backstage-plugin-licensing](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-licensing))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/licenses` | `LicenseCenter` | `subscription.read` | `licenses` |
| `/licenses/:clusterId` | `ClusterLicenseDetail` | `subscription.read` | `licenses` |
| `/licenses/subscriptions/new` | `SubscriptionForm` | `subscription.manage` | `licenses` |
| `/licenses/subscriptions/:id/edit` | `SubscriptionForm` | `subscription.read` | `licenses` |
| `/licenses/seats/new` | `LicensePurchaseForm` | `subscription.manage` | `licenses` |
| `/licenses/seats/:id/edit` | `LicensePurchaseForm` | `subscription.read` | `licenses` |
| `/licenses/bu-quota/new` | `LicensePurchaseForm` | `subscription.manage` | `licenses` |
| `/licenses/bu-quota/:id/edit` | `LicensePurchaseForm` | `subscription.read` | `licenses` |
| `/licenses/interface/new` | `LicensePurchaseForm` | `subscription.manage` | `licenses` |
| `/licenses/interface/:id/edit` | `LicensePurchaseForm` | `subscription.read` | `licenses` |
| `/licenses/storage/new` | `StorageLicenseForm` | `subscription.manage` | `licenses` |
| `/licenses/storage/:id/edit` | `StorageLicenseForm` | `subscription.read` | `licenses` |
| `/storage-usage` | `StorageUsageList` | `storage_quota.read` (platform-wide) | — |
| `/license-features` | `LicenseCatalog` | `license_feature.read` | `license_features` |
| `/license-modules` | `LicenseCatalog` | `license_feature_group.read` | `license_feature_groups` |
| `/license-modules/new` | `LicenseFeatureGroupEdit` | `license_feature_group.manage` | `license_feature_groups` |
| `/license-modules/:id/edit` | `LicenseFeatureGroupEdit` | `license_feature_group.read` | `license_feature_groups` |
| `/license-intakes` | `LicenseIntakeManagement` | `subscription.read` | `license_intakes` |
| `/license-intakes/:id` | `LicenseIntakeDetail` | `subscription.read` | `license_intakes` |
| `/subscriptions/:id/edit` | `SubscriptionEditRedirect` | Public (redirect) | — |
| `/license-feature-groups/*` | `LegacyLicenseModuleRedirect` | Public (redirect) | — |
| `/subscriptions` | redirect → `/licenses` | Public | — |
| `/subscriptions/new` | redirect → `/licenses/subscriptions/new` | Public | — |

## Reporting — `src/plugins/reporting` ([carmen-backstage-plugin-reporting](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-reporting))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/report-form-groups` | `ReportFormGroupManagement` | `report_template.read` | `report_form_groups` |
| `/report-templates` | `ReportTemplateManagement` | `report_template.read` | `report_templates` |
| `/report-templates/new` | `ReportTemplateEdit` | `report_template.create` | `report_templates` |
| `/report-templates/:id/edit` | `ReportTemplateEdit` | `report_template.update` | `report_templates` |
| `/dashboard-templates` | `DashboardTemplateManagement` | `dashboard_template.read` | `dashboard_templates` |

## Communications — `src/plugins/communications` ([carmen-backstage-plugin-communications](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-communications))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/news` | `NewsManagement` | `news.read` | `news` |
| `/news/new` | `NewsEdit` | `news.create` | `news` |
| `/news/:id/edit` | `NewsEdit` | `news.update` | `news` |
| `/broadcasts` | `BroadcastManagement` | `broadcast.read` | `broadcasts` |
| `/broadcasts/new` | `BroadcastCompose` | `broadcast.send` | `broadcasts` |
| `/broadcasts/:id/edit` | `BroadcastEdit` | `broadcast.read` | `broadcasts` |
| `/backstage/email-settings` | `EmailSettingManagement` | `email_setting.read` | `email_settings` |

## Analytics — `src/plugins/analytics` ([carmen-backstage-plugin-analytics](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-analytics))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/analytics` | `UsageAnalytics` | `activity_event.read` | `usage_analytics` |
| `/activity-events` | `ActivityEventManagement` | `activity_event.detail` | `activity_events` |

## Scheduling — `src/plugins/scheduling` ([carmen-backstage-plugin-scheduling](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-scheduling))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/cronjobs` | `CronJobManagement` | `cronjob.read` | `cronjobs` |
| `/cronjobs/new` | `CronJobEdit` | `cronjob.read` | `cronjobs` |
| `/cronjobs/:id/edit` | `CronJobEdit` | `cronjob.read` | `cronjobs` |

## Settings — `src/plugins/settings` ([carmen-backstage-plugin-settings](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-settings))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/backstage/configs` | `BackstageConfigManagement` | `backstage_config.read` | `backstage_config` |

## Applications — `src/plugins/applications` ([carmen-backstage-plugin-applications](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-applications))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/applications` | `ApplicationManagement` | `application.read` | `applications` |
| `/applications/new` | `ApplicationEdit` | `application.create` | `applications` |
| `/applications/:id/edit` | `ApplicationEdit` | `application.update` | `applications` |

## AI Purchase Request Price Finder — `src/plugins/aiPurchaseRequestPriceFinder` ([carmen-backstage-plugin-ai-purchase-request-price-finder](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-ai-purchase-request-price-finder))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/ai-purchase-request-price-finder` | `AiProviderManagement` | `ai_purchase_request_price_finder.read` | `ai_purchase_request_price_finder` |
| `/purchase-request-ai-providers` | redirect → `/ai-purchase-request-price-finder` | Public | — |
| `/ai-providers` | redirect → `/ai-purchase-request-price-finder` | Public | — |

## Database — `src/plugins/database` ([carmen-backstage-plugin-database](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-database))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/backstage/migrations` | `BackstageMigrationManagement` | Super admin only | `backstage_migrations` |
| `/sql-workbench` | `SqlWorkbench` | `sql_workbench.read` | `sql_workbench` |
| `/db-objects` | `DbObjectFleet` | `sql_workbench.read` | `sql_workbench` |
| `/backstage/database-pools` | `DatabasePoolManagement` | `database_pool.read` | `database_pools` |
| `/backstage/database-pools/new` | `DatabasePoolEdit` | `database_pool.read` | `database_pools` |
| `/backstage/database-pools/:id/edit` | `DatabasePoolEdit` | `database_pool.read` | `database_pools` |

## Cluster Admin — `src/plugins/clusterAdmin` ([carmen-backstage-plugin-cluster-admin](https://github.com/CarmenSoftware-organization/carmen-backstage-plugin-cluster-admin))

| Path | Component | Access | Feature |
|---|---|---|---|
| `/cluster-admin` | `ClusterAdminEntry` | Signed in | — |
| `/cluster-admin/:clusterId/cluster` | `ClusterProfile` | Cluster admin of `:clusterId` | `cluster_admin_cluster` |
| `/cluster-admin/:clusterId/business-units` | `BusinessUnitList` | Cluster admin of `:clusterId` | `cluster_admin_business_units` |
| `/cluster-admin/:clusterId/business-units/:buId/edit` | `BusinessUnitForm` | Cluster admin of `:clusterId` | `cluster_admin_business_units` |
| `/cluster-admin/:clusterId/users` | `ClusterUsers` | Cluster admin of `:clusterId` | `cluster_admin_users` |
| `/cluster-admin/:clusterId/licenses` | `ClusterAdminLicenses` | Cluster admin of `:clusterId` | `cluster_admin_licenses` |
| `/cluster-admin/:clusterId/profile` | `Profile` | Cluster admin of `:clusterId` | — |

## Sidebar navigation

Built by `buildBackstageNav` in `src/components/nav/backstageNav.ts` from the core rows plus every plugin's
`nav` rows, sorted by group (`NAV_GROUP_ORDER`) then `order`. A row shows when the user has its `permission`
(or is super admin for `superAdminOnly`) and its feature is not `hide`; `inactive` shows it greyed out.

| Group | Item | Path | Gate | Order |
|---|---|---|---|---|
| — | Dashboard | `/dashboard` | Signed in | — |
| Organization | Clusters | `/clusters` | `cluster.read` | 10 |
| Organization | Business Units | `/business-units` | `cluster.read` | 20 |
| Organization | ↳ Tenant Migrations | `/tenant-migrations` | `tenant_migration.read` | 21 |
| Organization | ↳ Tenant Seed Data | `/tenant-seeds` | `tenant_seed.read` | 22 |
| Organization | ↳ Data Import | `/tenant-imports` | `data_import.manage` | 23 |
| Organization | Users | `/users` | `user.read` | 30 |
| Organization | Customers | `/customers` | `customer.read` | 40 |
| License Management | Licenses | `/licenses` | `subscription.read` | 10 |
| License Management | License Modules | `/license-modules` | `license_feature_group.read` | 20 |
| License Management | License Features | `/license-features` | `license_feature.read` | 30 |
| License Management | License Intakes | `/license-intakes` | `subscription.read` | 40 |
| License Management | Storage Usage | `/storage-usage` | `storage_quota.read` | 50 |
| Content | Report Templates | `/report-templates` | `report_template.read` | 10 |
| Content | Form Groups | `/report-form-groups` | `report_template.read` | 20 |
| Content | Dashboard Templates | `/dashboard-templates` | `dashboard_template.read` | 30 |
| Content | News | `/news` | `news.read` | 40 |
| Content | Broadcasts | `/broadcasts` | `broadcast.read` | 50 |
| Analytics | Usage Analytics | `/analytics` | `activity_event.read` | 10 |
| Analytics | Activity Events | `/activity-events` | `activity_event.detail` | 20 |
| Scheduling | Scheduled Jobs | `/cronjobs` | `cronjob.read` | 10 |
| Backstage | Backstage Config | `/backstage/configs` | `backstage_config.read` | 10 |
| Backstage | Email Settings | `/backstage/email-settings` | `email_setting.read` | 20 |
| Backstage | Applications | `/applications` | `application.read` | 30 |
| Backstage | Backstage Roles | `/backstage/roles` | `backstage_role.read` | 40 |
| Backstage | Backstage Users | `/backstage/user-backstage` | `user_backstage.read` | 50 |
| Backstage | Super Admins | `/backstage/super-admins` | Super admin only | 60 |
| Backstage | Feature Flags | `/backstage/features` | `feature_flag.manage` | 70 |
| AI | Purchase Request | `/ai-purchase-request-price-finder` | `ai_purchase_request_price_finder.read` | 10 |
| Database | Backstage Migrations | `/backstage/migrations` | Super admin only | 10 |
| Database | SQL Workbench | `/sql-workbench` | `sql_workbench.read` | 20 |
| Database | DB Objects (all BUs) | `/db-objects` | `sql_workbench.read` | 30 |
| Database | Database Pools | `/backstage/database-pools` | `database_pool.read` | 40 |

Not in the sidebar (reached from other pages): `/backstage/category-permissions` (from Roles), `/changelog`
(footer / version badge), `/profile` (avatar menu). The cluster-admin view (`/cluster-admin/*`) has its own
menu in `src/components/nav/clusterAdminNav.ts`.

## Route conventions

Most entities follow the two-page pattern:

- **`/<entity>`** → Management page (list view, e.g. `ClusterManagement`)
- **`/<entity>/new`** → Edit page in create mode
- **`/<entity>/:id/edit`** → Edit page in view mode (switchable to edit)

Add or change a route in the owning plugin's `plugin.ts`, not in `src/App.tsx`. See `src/plugins/README.md`.
