/**
 * English catalog — the source of truth for the key set.
 *
 * Adding a key here makes it available (and required) everywhere. Removing one
 * breaks every call site at compile time, which is the intent.
 *
 * Values must stay byte-identical to the strings they replaced in JSX: English is
 * the default language and the provider-less fallback, so existing component tests
 * assert against exactly these strings.
 */

/**
 * Strings core owns; each plugin ships the rest in `src/plugins/<id>/i18n/` and registers them at boot
 * (`registerPlugin` → `registerCatalogs` in `./translate.ts`).
 */
export const coreEn = {
  language: {
    label: 'Language',
    switch: 'Switch language',
  },
  nav: {
    dashboard: 'Dashboard',
    clusters: 'Clusters',
    businessUnits: 'Business Units',
    licenses: 'Licenses',
    tenantMigrations: 'Tenant Migrations',
    tenantSeeds: 'Tenant Seed Data',
    dataImport: 'Data Import',
    users: 'Users',
    reportTemplates: 'Report Templates',
    formGroups: 'Form Groups',
    licenseFeatureGroups: 'License Modules',
    licenseFeatures: 'License Features',
    news: 'News',
    broadcasts: 'Broadcasts',
    usageAnalytics: 'Usage Analytics',
    activityEvents: 'Activity Events',
    applications: 'Applications',
    emailSettings: 'Email Settings',
    backstageConfig: 'Backstage Config',
    backstageRoles: 'Backstage Roles',
    superAdmins: 'Super Admins',
    userBackstage: 'Backstage Users',
    backstageMigrations: 'Backstage Migrations',
    sqlWorkbench: 'SQL Workbench',
    dbObjectFleet: 'DB Objects (all BUs)',
    customers: 'Customers',
    licenseIntakes: 'License Intakes',
    licenseAiCredit: 'License AI Credit',
    licenseStorageQuota: 'License DB Quota',
    storageUsage: 'Storage Usage',
    databasePools: 'Database Pools',
    cluster: 'Cluster',
    featureFlags: 'Feature Flags',
    plugins: 'Plugins',
    cronjobs: 'Scheduled Jobs',
    dashboardTemplates: 'Dashboard Templates',
    aiProviders: 'Purchase Request AI Providers',
    aiProvidersShort: 'Purchase Request',
  },
  navGroup: {
    organization: 'Organization',
    licenseManagement: 'License Management',
    content: 'Content',
    analytics: 'Analytics',
    scheduling: 'Scheduling',
    backstage: 'Backstage',
    ai: 'AI',
    database: 'Database',
    // กลุ่มของเมนูฝั่งดูแลคลัสเตอร์ ใช้โดยหน้าสวิตช์ฟีเจอร์เพื่อจัดกลุ่มคีย์ cluster_admin_*
    // ตัว Sidebar ของ ClusterAdminLayout เองไม่ได้ตั้ง groupKey จึงไม่แสดงหัวข้อนี้
    clusterAdmin: 'Cluster administration',
    // Permission resources with no menu entry of their own (Role Edit groups by menu section)
    other: 'Other',
  },
  sidebar: {
    collapse: 'Collapse',
    collapseAria: 'Collapse sidebar',
    expandAria: 'Expand sidebar',
    mainNavigation: 'Main navigation',
    openMenu: 'Open navigation menu',
  },
  header: {
    userMenu: 'User menu',
    backstageAdminView: 'Backstage Admin view',
    clusterAdminView: 'Cluster Admin view',
    profile: 'Profile',
    logOut: 'Log out',
    theme: 'Theme',
    viewChangelog: 'view changelog',
    version: 'Version',
    appVersion: 'App',
    apiVersion: 'API',
    userFallback: 'User',
  },
  theme: {
    light: 'Light',
    dark: 'Dark',
    system: 'System',
    switch: 'Switch theme',
  },
  breadcrumb: {
    label: 'Breadcrumb',
    clusters: 'Clusters',
    businessUnits: 'Business Units',
    tenantMigrations: 'Tenant Migrations',
    tenantSeeds: 'Tenant Seed Data',
    dataImport: 'Data Import',
    users: 'Users',
    reportTemplates: 'Report Templates',
    // เติมตอนตรวจเบราว์เซอร์ slice 6 — ช่องว่างแบบเดียวกับ analytics: route
    // /report-form-groups ไม่เคยอยู่ใน SEGMENT_KEYS ป้ายจึงมาจาก titleCase() เป็น
    // 'Report Form Groups' ทุกภาษา ค่าใหม่ตรงกับ nav.formGroups และหัวเรื่องของหน้า
    formGroups: 'Form Groups',
    licenseFeatureGroups: 'License Modules',
    licenseFeatures: 'License Features',
    news: 'News',
    broadcasts: 'Broadcasts',
    // เติมตอน browser pass ของ fix wave 2: /analytics กับ /activity-events ไม่เคยอยู่ใน
    // SEGMENT_KEYS ของ Breadcrumbs.tsx เลย ตัว titleCase() จึงคืนคำอังกฤษให้ทุกภาษา —
    // ป้ายบนหัวหน้ายังเป็น 'Activity Events' ทั้งที่ทั้งหน้าเป็นไทยแล้ว
    usageAnalytics: 'Usage Analytics',
    activityEvents: 'Activity Events',
    applications: 'Applications',
    backstage: 'Backstage',
    roles: 'Roles',
    superAdmins: 'Super Admins',
    userBackstage: 'Backstage Users',
    sqlWorkbench: 'SQL Workbench',
    dbObjectFleet: 'DB Objects (all BUs)',
    // เติมตอนตรวจเบราว์เซอร์ slice 9b — route /platform/database-pools ไม่เคยอยู่ใน
    // SEGMENT_KEYS ป้ายจึงมาจาก titleCase() เป็นอังกฤษทุกภาษา (ช่องว่างแบบเดียวกับ analytics)
    customers: 'Customers',
    licenseIntakes: 'License Intakes',
    storageUsage: 'Storage Usage',
    storage: 'Storage',
    databasePools: 'Database Pools',
    backstageConfig: 'Backstage Config',
    emailSettings: 'Email Settings',
    clusterAdmin: 'Cluster Admin',
    profile: 'Profile',
    dashboardTemplates: 'Dashboard Templates',
    aiProviders: 'Purchase Request AI Providers',
    changelog: 'Changelog',
    new: 'New',
    edit: 'Edit',
  },
  switcher: {
    selectCluster: 'Select cluster',
    switchCluster: 'Switch cluster',
    chooseCluster: 'Choose which cluster to administer',
    searchClusters: 'Search clusters...',
    noClustersFound: 'No clusters found.',
    switchBu: 'Switch business unit',
    chooseBu: 'Search and select the tenant business unit you want to operate on.',
    buList: 'Business units',
    searchBuPlaceholder: 'Search business units by code or name…',
    loadingBus: 'Searching…',
    loadingMoreBus: 'Loading more…',
    buCount: '{{count}} BUs',
    buNoMatches: 'No BU matches “{{search}}”.',
    buNoMatchesHint: 'Try a code (T02) or part of the name.',
    recent: 'Recent',
    connected: 'connected',
    navigate: 'navigate',
    connect: 'connect',
    toggle: 'select',
    close: 'close',
    selectedCount: '{{count}} selected',
    clearSelection: 'Clear',
    continueWith: 'Continue with {{count}} {{count#BU|BUs}}',
  },
  shortcuts: {
    title: 'Keyboard Shortcuts',
    description: 'Quick actions to speed up your workflow',
    save: 'Save changes (in edit mode)',
    search: 'Focus search (on list pages)',
    escape: 'Close dialog or cancel edit',
    help: 'Show keyboard shortcuts',
  },
  table: {
    noResultsFound: 'No results found',
    noResults: 'No results',
    showingRange: 'Showing {{from}}–{{to}} of {{total}}',
    show: 'Show',
    rowsPerPage: 'Rows per page',
    pagination: 'Pagination',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    page: 'Page {{page}}',
    pageOfTotal: 'Page {{page}} of {{total}}',
    selectAllOnPage: 'Select all on this page',
    selectRow: 'Select row',
  },
  common: {
    confirm: 'Confirm',
    cancel: 'Cancel',
    searchPlaceholder: 'Search…',
    clearSearch: 'Clear search',
    tryAgain: 'Try again',
    comingSoon: 'Coming soon',
    couldNotLoad: "Couldn't load this.",
    noMatchesFound: 'No matches found',
    noMatchesDescription: 'No results match your search or filters. Try adjusting or clearing them.',
    // ── phase 2 shared vocabulary ──
    // Seeded from measurement: each of these occurs >=3 times across page files AND
    // appears in >=2 slices. Strings that clear the count but sit in one slice
    // (Published, Edit, Standard, Custom, Severity, …) stay in that slice's own
    // namespace — see the spec's shared-vs-local rule.
    status: {
      label: 'Status',
      active: 'Active',
      inactive: 'Inactive',
      deleted: 'Deleted',
      archived: 'Archived',
      expired: 'Expired',
      scheduled: 'Scheduled',
      superseded: 'Superseded',
      cancelled: 'Cancelled',
      // สถานะ "ไม่มีสัญญา" ของ `InterfaceLicense.contract_state` — ใบมีอยู่จริงแต่ไม่มีสัญญาแม่
      // ให้อ้าง ต่างจาก 'inactive' ที่มีสัญญาแต่ปิดอยู่
      none: 'No contract',
      published: 'Published',
      updated: 'Updated',
      unknown: 'Unknown',
    },
    action: {
      // PageHeader.tsx's own back-link aria-label (i18n phase-2 slice-5 fix wave FIX 4):
      // rendered inside the component's own render with no caller override point (same
      // "caller cannot override" test BrandingImageUpload.tsx was fixed under), so it needs
      // a shared home rather than a page-local key. Checked existing keys first — nothing
      // held the bare word 'Back' — before adding this one.
      back: 'Back',
      saveChanges: 'Save Changes',
      // The compact card-footer twin of saveChanges above — EmailSettingCard.tsx's own
      // button reads the bare word; it had the string hardcoded until this slice.
      save: 'Save',
      delete: 'Delete',
      remove: 'Remove',
      // Cancelling is not removing — a cancelled licence stays in the ledger, it just stops granting quota
      cancelLicense: 'Cancel license',
      clear: 'Clear',
      addUser: 'Add User',
      start: 'Start',
      // Promoted from pages.licenses.end (i18n phase-2 slice-4 Task 5 fix round 1): reused
      // directly by clusterAdmin/licenses/QuotaLedgerCard.tsx (slice 4) alongside 3 slice-3b
      // files (BuQuotaSection.tsx, SeatSection.tsx, SubscriptionSection.tsx) — 4 files across
      // 2 slices, clearing the promote-to-common bar. Kept beside `start` above rather than
      // in common.field: both are the same compact table-column-header register `start` was
      // already promoted into — NOT the common.field.startDate/endDate form-field register,
      // a different register per pages.licenses' own (now-deleted) comment. Keeping the pair
      // together avoids splitting one matched Start/End column-header pair across two
      // namespaces. Thai copied verbatim from pages.licenses.end, unchanged — all four call
      // sites already shared the one key, so there was nothing to reconcile.
      end: 'End',
      manageLicences: 'Manage licenses',   // US spelling, matching every other label on the BU Licenses tab
      // ปุ่มออกสัญญาใบใหม่จากการ์ด User Licenses ในหน้า Business Unit — คู่กับ manageLicences
      newSubscription: 'New subscription',
      export: 'Export',
      // The two analytics pages' header button, which says 'Export CSV' rather than the
      // bare 'Export' above; DatabasePoolManagement.tsx holds a third, still-untranslated
      // occurrence that should bind here when its slice lands.
      exportCsv: 'Export CSV',
      edit: 'Edit',
      add: 'Add',
      retry: 'Retry',
      preview: 'Preview',
      // Promoted from pages.users (phase-2 final review): the sweep task that filed these
      // page-local never re-ran the shared-vs-local arithmetic. clearAll occurs 12x outside
      // this slice, clearAllFilters 8x, filtersLabel 11x — all well past the >=3-occurrences-
      // in->=2-slices bar. showDeleted moved alongside them.
      clearAll: 'Clear all',
      clearAllFilters: 'Clear All Filters',
      filtersLabel: 'Filters:',
      showDeleted: 'Show Deleted',
      // Promoted from pages.users.rowActions / pages.news.rowActions / pages.clusterAdmin.rowActions
      // (i18n phase-2 slice-4 Task 1 fix round 1): the same aria-label template held at three
      // page-local keys across three slices (UserManagement.tsx, NewsManagement.tsx,
      // MembersTable.tsx + InvitationsTable.tsx) — an aria-label carries one meaning, so there
      // was nothing for the three copies to diverge on. All three page-local keys deleted, all
      // call sites repointed here.
      rowActions: 'Actions for {{name}}',
      // i18n phase-2 slice-5.5 (shared components): generic verb-only button labels used
      // by XmlEditor.tsx in both its editable and read-only modes. Kept bare (not nested
      // under a feature-specific object) since these mean the same thing anywhere a
      // copy/upload/download/format action appears.
      copy: 'Copy',
      copied: 'Copied',
      copyFailed: 'Copy failed',
      copiedToClipboard: 'Copied to clipboard',
      download: 'Download',
      upload: 'Upload',
      format: 'Format',
      // Pairs with clearAll above.
      selectAll: 'Select all',
      // PermissionGrid's per-resource toggle. Deliberately shorter than selectAll/clearAll:
      // it sits inline after the verbs, once per resource, so at 20 resources the full
      // phrase became the loudest repeated string on the screen — louder than the verbs it
      // exists to operate on.
      grantAll: 'All',
      grantNone: 'None',
      // BusinessUnitMultiSelect.tsx / UserMultiSelect.tsx's selected-chip remove
      // aria-label — byte-identical template in both files.
      removeAria: 'Remove {{name}}',
      // TenantSeedCard.tsx / TenantMigrationCard.tsx's shared status-check button
      // (three-way ternary with busy.checking above).
      checkStatus: 'Check status',
      recheckStatus: 'Re-check status',
    },
    // Spinner/busy labels, split out of `action` — that namespace was conflating verbs
    // (delete), verb phrases (saveChanges) and these `...`-suffixed spinner labels. The
    // namespace name now carries the rule: an implementer looking for "Updating..." should
    // check here first.
    notAvailable: 'N/A',
    // ── เลือกหลายแถวแล้วลบ (components/bulkDelete/) ──
    bulk: {
      barAria: 'Bulk actions for selected rows',
      selectRow: 'Select {{name}}',
      willDelete: 'Items to delete',
      skipped: '{{count}} will be skipped',
      skipDeleted: 'Already deleted',
      nothingDeletable: 'None of the selected items can be deleted.',
      confirm: 'Delete {{count}}',
      partial: 'Deleted {{ok}}, {{fail}} failed',
    },
    busy: {
      saving: 'Saving...',
      // Distinct from `saving` above by ellipsis form (…, U+2026 vs ASCII '...'), same
      // reasoning as loading/loadingEllipsis below. InterfaceEntitlementCard.tsx's own
      // save button uses this glyph in the source ('Saving…').
      savingEllipsis: 'Saving…',
      deleting: 'Deleting...',
      adding: 'Adding...',
      creating: 'Creating...',
      // TenantSeedCard.tsx / TenantMigrationCard.tsx's shared status-check button label
      // (three-way ternary alongside common.action.checkStatus/recheckStatus below).
      checking: 'Checking...',
      loading: 'Loading...',
      // Distinct from `loading` above on purpose, not a casing/whitespace slip: this one
      // uses the single-character ellipsis (…, U+2026), `loading` uses three ASCII dots
      // ('...') — two different glyphs the source files themselves use inconsistently, so
      // both must exist as separate values rather than collapsing to one. Promoted here
      // (F5, 2026-08-28 fix wave) from two page-local duplicates that both held this exact
      // '…' string byte-identically in English and Thai — `pages.subscriptions.loadingOption`
      // and `pages.licenses.loadingEllipsis` — once a third file's call site cleared the
      // ≥3-files-AND-≥2-slices promotion bar. Call sites: SubscriptionInfoCard.tsx (x2),
      // ClusterLicenseDetail.tsx, SeatSection.tsx.
      loadingEllipsis: 'Loading…',
      // BrandingImageUpload.tsx's busy-state button caption — a distinct verb from
      // `loading` above, not a duplicate. Uses the U+2026 ellipsis to match the literal
      // that was already in the source ('Uploading…'), same glyph as loadingEllipsis.
      uploading: 'Uploading…',
    },
    // BrandingImageUpload.tsx's own render/validate/toast copy — a shared component with
    // no per-call-site override (label text lands inside its own JSX and toast() calls,
    // not something a caller can swap), so unlike auditColumns.tsx/AuditMeta.tsx/
    // relativeTime.ts this cannot be deferred. `label` arrives already translated from the
    // caller (e.g. pages.businessUnits.logoLabel, common.field.avatar); these templates
    // supply only the surrounding frame. No exact or near match existed anywhere in the
    // catalog for any of these six values — fresh keys, fresh Thai.
    upload: {
      // `.toLowerCase()` still runs on `label` before interpolation (kept from the
      // original source): a no-op on Thai text (Thai has no case) but required to keep
      // the English output byte-identical ('Upload logo', not 'Upload Logo').
      uploadLabel: 'Upload {{label}}',
      replaceLabel: 'Replace {{label}}',
      unsupportedType: 'Unsupported file type. Allowed: {{types}}.',
      tooLarge: 'File is too large. Maximum size is {{size}} MB.',
      // Paired with the accept-types list, which stays untranslated data (MIME types
      // upper-cased, e.g. 'JPEG, PNG, WEBP') — this key supplies only the trailing half:
      // '{{types}} · {{this key}}'.
      maxSizeHint: 'up to {{size}} MB',
      // Appended after maxSizeHint when the slot shrinks images before upload.
      maxWidthHint: 'resized to max {{width}}px wide',
      // Square (avatar) slots open a crop dialog before upload.
      avatarHint: 'cropped to a circle, max {{size}}px',
      cropTitle: 'Crop {{label}}',
      cropDescription: 'Drag to reposition and use the slider to zoom. Only the part inside the circle is kept.',
      cropZoom: 'Zoom',
      cropConfirm: 'Use photo',
      cropLoadFailed: 'This image could not be opened.',
      updated: '{{label}} updated',
      uploadFailed: '{{label}} upload failed',
    },
    audit: {
      createdAt: 'Created at',
      createdBy: 'Created by',
      updatedAt: 'Updated at',
      updatedBy: 'Updated by',
      // Date-column headers, distinct from the `common.status.*` badge values that share
      // their English spelling by coincidence — a status badge and a date column can sit
      // in the same row (e.g. News: "Published" badge + "Published" date column), and
      // Thai must not spell both the same way. English stays byte-identical to what each
      // header renders today; see the fix-round-2 report for the audit trail.
      created: 'Created',
      publishedDate: 'Published',
      updatedDate: 'Updated',
      deletedDate: 'Deleted',
      // Broadcasts: the `scheduled_at` date column vs. the "Scheduled" status badge —
      // same collision shape, found while sweeping the slice for more instances.
      scheduledDate: 'Scheduled',
    },
    field: {
      name: 'Name',
      email: 'Email',
      username: 'Username',
      description: 'Description',
      aliasName: 'Alias Name',
      company: 'Company',
      avatar: 'Avatar',
      note: 'Note',
      scope: 'Scope',
      reference: 'Reference',
      content: 'Content',
      // ไม่มีผู้ใช้แล้ว: เดิมเป็นหัวข้อของกล่องรายละเอียดสกุลเงินใน CalculationSettingsSection
      // ซึ่งซ้ำคำต่อคำกับป้ายของ field เหนือมัน จึงถูกถอดออก คงคีย์ไว้ให้ th.ts ตรงกัน
      defaultCurrency: 'Default currency',
      type: 'Type',
      title: 'Title',
      severity: 'Severity',
      delivery: 'Delivery',
      // Title Case, used as form labels and column headers. Note the neighbours
      // common.validation.startDate / endDate hold the SENTENCE-case variants
      // ('Start date', 'End date'), which are default field NAMES for validation
      // messages — different job, different casing, deliberately both.
      seats: 'Seats',
      // Column header for days-until-expiry — SubscriptionTable + ClusterLicenseTable.
      daysLeft: 'Days Left',
      startDate: 'Start Date',
      endDate: 'End Date',
      // Required-field marker template (task J): every Edit page re-solves "label + asterisk"
      // page-locally otherwise. Unlike the old per-field `*Label`/`*LabelRequired` pairs, the
      // asterisk is interpolated data here, because this one template has to hold for every
      // field name at once, not just username/email.
      required: '{{label}} *',
      // i18n phase-2 slice-4 Task 2: composed with common.validation.requiredMessage for
      // BusinessUnitForm.tsx's (dead, defensive-only) code-required check — same shape as
      // the existing title/name entries above, added on demand rather than up front.
      code: 'Code',
      // Promoted from pages.clusterAdmin.aliasLabel (i18n phase-2 slice-5 Task 1); the old
      // key has been deleted and every former reader repointed here. Verified by grep for
      // t('common.field.alias') across src/, excluding src/i18n/ and comment lines: 3 call
      // sites in 3 files across 2 slices — ClusterBuDocument.tsx (clusterAdmin) plus
      // BusinessUnitManagement.tsx's column header and BusinessUnitDocument.tsx's
      // InlineField label (both businessUnits). NOT the same key as aliasName ('Alias
      // Name') above: that one is the Title-Case two-word CSV/full-form label; this is the
      // bare single word used as a column header and a compact InlineField label — the same
      // form-label/column-header register this whole namespace already covers. Thai copied
      // verbatim from pages.clusterAdmin.aliasLabel, unchanged.
      alias: 'Alias',
    },
    // Section headings — a different register from a bare input label. `common.field.*`
    // used to hold these too, but a heading and a label want different translations, and
    // once nine more slices bind to one shared key the split becomes impossible.
    section: {
      identity: 'Identity',
      branding: 'Branding',
      configuration: 'Configuration',
      access: 'Access',
      // Promoted from pages.clusterAdmin.hotel / pages.clusterAdmin.company (i18n phase-2
      // slice-5 Task 1); both old keys have been deleted and every former reader repointed
      // here. Both are Group/tab section headings — see the doc comment that used to sit at
      // pages.clusterAdmin.company explaining `company` is a SECTION heading for the whole
      // company_* field group, NOT a reuse of common.field.company (the single-input field
      // label, still unbound). Verified by grep for each key across src/, excluding
      // src/i18n/ and comment lines: each key has 4 call sites in 3 files across 2 slices —
      // BusinessUnitForm.tsx (2 sites: tab label + hero label) and ClusterBuDocument.tsx (1
      // site: Group heading) in clusterAdmin, plus BusinessUnitDocument.tsx's own Group
      // heading (1 site) in businessUnits. Thai copied verbatim from the sibling keys,
      // unchanged.
      hotel: 'Hotel',
      company: 'Company',
    },
    // <option> values inside a <select> — never a heading, never an input label.
    option: {
      function: 'Function',
      average: 'Average',
      all: 'All',
      custom: 'Custom',
      global: 'Global',
      // Deliberately the same English as theme.system, which is the THEME setting.
      // A broadcast's scope of `system` means platform-wide; the theme's means
      // "follow the OS". English spells both "System"; Thai must not.
      system: 'System',
      // Promoted from pages.clusterAdmin.fifo (i18n phase-2 slice-5 Task 1); the old key
      // has been deleted and its reader repointed here. Verified by grep for
      // t('common.option.fifo') across src/, excluding src/i18n/ and comment lines: 3 call
      // sites in 3 files across 2 slices — BusinessUnitForm.tsx (clusterAdmin) plus
      // BusinessUnitEdit.tsx's getCalculationMethodLabel() and
      // CalculationSettingsSection.tsx's <option> (both businessUnits). Thai copied
      // verbatim from pages.clusterAdmin.fifo (identical to English; FIFO is not translated
      // in either language).
      fifo: 'FIFO',
      // Third calculation_method value (backend enum_calculation_method gained a third
      // member). Same two call sites as fifo above: BusinessUnitEdit.tsx's
      // getCalculationMethodLabel() / CalculationSettingsSection.tsx's <option>, plus
      // clusterAdmin/BusinessUnitForm.tsx's own getCalculationMethodLabel().
      averagePerLocation: 'Average per location',
    },
    // Nouns used as labels, headings and column titles — NOT toast-insertable (see entity.*
    // below for the toast-safe forms). Ten of these lived in `entity.*` until the phase-2
    // final review: a namespace whose contract promises "safe to interpolate into a toast"
    // invited '{{entity}} deleted successfully' to render 'Licensing deleted successfully'.
    // `filters` (from common.action) and `default` (from common.status) joined them for the
    // same reason — a noun, not a verb or a lifecycle state.
    label: {
      cluster: 'Cluster',
      backstage: 'Backstage',
      application: 'Application',
      clusterRole: 'Cluster Role',
      buRole: 'BU Role',
      databasePool: 'Database Pool',
      subscriptions: 'Subscriptions',
      licensing: 'Licensing',
      businessUnitsTitle: 'Business Units',
      businessUnitsLabel: 'Business units',
      filters: 'Filters',
      default: 'Default',
      // Promoted from pages.clusterAdmin.hq (i18n phase-2 slice-5 Task 1); the old key has
      // been deleted and every former reader repointed here. Verified by grep for
      // t('common.label.hq') across src/, excluding src/i18n/ and comment lines: 8 call
      // sites in 5 files across 2 slices — BusinessUnitList.tsx (4 sites), BuPropertyPlate.tsx,
      // BuRankingCard.tsx and SeatsByBuTable.tsx (1 site each) in clusterAdmin, plus
      // BusinessUnitDocument.tsx's hero Badge (1 site) in businessUnits. Thai copied
      // verbatim from pages.clusterAdmin.hq (identical to English; HQ is an abbreviation,
      // not translated in either language).
      hq: 'HQ',
    },
    // AuditMeta.tsx's relative timestamps, reached through relativeTime()'s trailing
    // optional `t` (same shape as auditColumns.tsx). English values are byte-identical to
    // the literals relativeTime() returned before this change: the function still produces
    // them verbatim when no `t` is passed, so relativeTime.test.ts keeps passing untouched
    // and dashboard/ActivityStream.tsx — a page with no useI18n() yet — is unaffected.
    // Distinct from pages.news.time.* ('{{count}} min ago'), which is that page's own
    // longer-form register; these are the compact 'Nd ago' forms AuditMeta renders inline.
    timeAgo: {
      justNow: 'just now',
      // No space before the unit in English ('30m ago'), a space in Thai — the Thai
      // convention spaces around an interpolated parameter (see the note above `toast:`
      // in th.ts) and Thai has no compact unit suffix to butt against the number.
      minutes: '{{count}}m ago',
      hours: '{{count}}h ago',
      days: '{{count}}d ago',
      months: '{{count}}mo ago',
      years: '{{count}}y ago',
    },
    dayGroup: {
      today: 'Today',
      yesterday: 'Yesterday',
      earlier: 'Earlier',
      // อังกฤษเรียง 'Aug 29' ไทยเรียง '29 ส.ค.' — สลับลำดับที่ค่าแปล ไม่ใช่ที่โค้ด
      monthDay: '{{month}} {{day}}',
    },
    weekday: {
      sun: 'Sunday',
      mon: 'Monday',
      tue: 'Tuesday',
      wed: 'Wednesday',
      thu: 'Thursday',
      fri: 'Friday',
      sat: 'Saturday',
    },
    // Short day labels for the cron builder's weekday toggles — `weekday` above holds the
    // full names, which are too long to line seven buttons up in one row on mobile.
    weekdayShort: {
      sun: 'Sun',
      mon: 'Mon',
      tue: 'Tue',
      wed: 'Wed',
      thu: 'Thu',
      fri: 'Fri',
      sat: 'Sat',
    },
    monthShort: {
      jan: 'Jan',
      feb: 'Feb',
      mar: 'Mar',
      apr: 'Apr',
      may: 'May',
      jun: 'Jun',
      jul: 'Jul',
      aug: 'Aug',
      sep: 'Sep',
      oct: 'Oct',
      nov: 'Nov',
      dec: 'Dec',
    },
    state: {
      versionConflictTitle: 'This record was changed by someone else',
      versionConflictBody: 'Reloading the latest version. Please re-apply your changes.',
      noExpiry: 'No expiry',
      expires: 'Expires',
      quotaExpires: 'Quota Expires',
      // Promoted from pages.subscriptions.expiringSoon / pages.licenses.expiringSoonBadge
      // (i18n phase-2 slice-3b Task 4 fix round 1): byte-identical value bound at 4 call
      // sites across 2 slices (SubscriptionTable.tsx x2, SubscriptionSummary.tsx,
      // SubscriptionSection.tsx) — clears the promote-to-common bar. Both page-local keys
      // were deleted, both call sites' explanatory comments removed.
      expiringSoon: 'Expiring soon',
      // Promoted from pages.subscriptions.expiringWithinDays — the subscription and licence
      // (seat / BU quota / interface) filters both label their expiring-soon window with it.
      expiringWithinDays: 'Expiring within {{days}} days',
      // Promoted from pages.licenses.daysLeft (i18n phase-2 slice-4 Task 5 fix round 1):
      // reused directly by clusterAdmin/licenses/SeatsByBuTable.tsx (slice 4) alongside 3
      // slice-3b files (ClusterLicenseTable.tsx, BuQuotaSection.tsx, SeatSection.tsx) — 4
      // files across 2 slices, clearing the promote-to-common bar. A count-driven expiry
      // state, same register as noExpiry/expires/quotaExpires/expiringSoon above, not a
      // field name. Thai copied verbatim from pages.licenses.daysLeft, unchanged — all four
      // call sites already shared the one key, so there was nothing to reconcile.
      daysLeft: '{{count}} {{count#day|days}} left',
      unsavedChanges: 'Unsaved changes',
      noChanges: 'No changes',
      // TabStrip.tsx's own error-dot aria-label (i18n phase-2 slice-5 fix wave FIX 4):
      // rendered inside the component's own render with no caller override point, same
      // reasoning as common.action.back above. Same register as unsavedChanges/noChanges
      // above — a short state phrase, not a field name.
      hasErrors: 'Has errors',
      unknownUser: 'Unknown user',
      noBusinessUnits: 'No business units',
      noBusinessUnitsYet: 'No business units yet',
      noBusinessUnitsInCluster: 'No business units in this cluster.',
      noClustersToAdminister: 'No clusters to administer',
      loadingBusinessUnits: 'Loading business units...',
      failedToLoadBusinessUnits: 'Failed to load business units',
      selectACluster: 'Select a cluster',
      selectABusinessUnit: 'Select a business unit',
      searchBusinessUnits: 'Search business units...',
      // Promoted from pages.users (phase-2 final review, alongside common.action.clearAll/
      // clearAllFilters/filtersLabel/showDeleted).
      nSelected: '{{count}} selected',
      summaryStale: "Couldn't refresh — showing the last known numbers.",
      // BusinessUnitMultiSelect.tsx's search-input aria-label — same concept as
      // searchBusinessUnits above (the placeholder, with trailing dots) but this one has
      // none, matching the source's separate aria-label string.
      searchBusinessUnitsAria: 'Search business units',
      noBusinessUnitsFound: 'No business units found.',
      // Shared disabled reason for actions gated on a platform permission key
      // (TenantMigrationCard/TenantSeedCard and the two tenant management pages).
      permissionRequired: 'Requires the {{permission}} permission.',
      // TenantSeedCard.tsx / TenantMigrationCard.tsx's shared precondition message
      // (byte-identical in both).
      configureDbPoolFirst: 'Configure a database pool and schema first.',
      // InterfaceEntitlementCard.tsx's own precondition message — same disabledReason
      // family as configureDbPoolFirst above, kept alongside it.
      saveBusinessUnitFirst: 'Save the business unit first.',
      // TenantSeedCard.tsx / TenantMigrationCard.tsx's shared "last checked HH:MM:SS" caption.
      lastChecked: 'Last checked {{time}}',
      // TenantSeedCard.tsx / TenantMigrationCard.tsx: the state before anyone presses
      // Check — the card used to render no status at all, which reads as "fine".
      notCheckedYet: 'Not checked',
    },
    validation: {
      // `requiredMessage` replaces the former nameRequired/clusterRequired pair. Neither had
      // a call site yet, and 'Name is required' appears in five more pages that later slices
      // will translate — one template beats one key per field name. Named `requiredMessage`,
      // not `required`, to keep it apart from `common.field.required` (the '{{label}} *'
      // marker) — same parent depth, same param, different string, too easy to autocomplete
      // the wrong one.
      requiredMessage: '{{label}} is required',
      // English has one verb for "required" regardless of control type, so this is
      // byte-identical to requiredMessage above — Thai isn't, and needs to choose between
      // "please fill in" and "please select". See th.ts. Nothing consumes this yet.
      selectRequired: '{{label}} is required',
      invalidEmail: 'Invalid email format',
      invalidPhone: 'Invalid phone number format',
      invalidUrl: 'Must be a valid http(s) URL',
      invalidDate: 'Must be a valid date',
      invalidCode: 'Code must be 2-20 alphanumeric characters',
      usernameEmail: 'Username must be a valid email address',
      nonNegativeInt: 'Must be a non-negative integer',
      aiCreditsRange: 'Enter a whole number from 0 to 1,000,000',
      positiveInt: 'Must be a positive whole number',
      invalidSchema: 'Schema must start with a letter or underscore and contain only letters, numbers, and underscores',
      invalidSubNo: 'Subscription number must be 1-50 characters (letters, numbers, spaces, - _ . /)',
      invalidAlias: 'Alias must be 1-{{max}} alphanumeric characters',
      // Default field names, substituted when a caller passes no `label`. These are
      // user-visible strings that live inside a `??` mid-expression — easy to miss.
      //
      // Five of the six — `amount`, `schema`, `startDate`, `endDate`, `subscriptionNumber`
      // — are unreachable as `validateField` is written today. Each backs a
      // per-case `options?.required ? tr('common.validation.X') : ''` ternary, but
      // `validateField`'s top-level guard already returns before the `switch` runs whenever
      // `options?.required && !value?.trim()` is true — so inside any case, `options?.required`
      // being true means the value can't also be blank there, and being false always sends
      // the ternary down the `''` branch. No value can satisfy both halves at once. Every
      // real caller also passes an explicit `label`, so this was never observed live even
      // before the guard made it provably dead.
      //
      // They stay in the catalog rather than being deleted: `validation.ts`'s dead branches
      // still reference them by key, `TKey` derives from this file, and a literal in their
      // place would reintroduce the hardcoded-string problem this design exists to avoid.
      // If `validateField`'s top-level guard is ever changed to check requiredness per-case
      // instead of once up front, these five become reachable again — don't delete them on
      // the assumption they are permanently dead.
      fieldDefault: 'This field',
      amount: 'Amount',
      schema: 'Schema',
      startDate: 'Start date',
      endDate: 'End date',
      subscriptionNumber: 'Subscription number',
    },
    // The four broadcast severity values. Title case here; the two call sites that want
    // all-caps apply .toUpperCase() to the translated string, which is a no-op in Thai.
    severity: {
      critical: 'Critical',
      warning: 'Warning',
      info: 'Info',
      maintenance: 'Maintenance',
    },
    // Membership role labels. Both `admin` and `user` are lowercase API values AND the raw
    // strings three cluster-admin files (InviteUserDialog.tsx's CLUSTER_ROLES/BU_ROLES,
    // MembersTable.tsx's ROLES) render directly today — those arrays stay untouched (Task 3
    // separates the API value from the label at the call sites). These two keys exist only
    // so the three files have one shared label pair to bind to instead of each inventing its
    // own; not a reuse of entity.user.title ('User') despite the byte match — that namespace
    // is toast-noun-only by its own doc comment above, not a role adjective.
    role: {
      admin: 'Admin',
      user: 'User',
    },
  },
  /**
   * Nouns that are safe to pass to a `toast.*` template. Three grammatical forms each,
   * because the templates need different ones: `{{entity}} deleted successfully` is
   * sentence-initial and needs Title; `Failed to delete {{entity}}` is mid-sentence and
   * needs lower. `sentence` covers templates that open with the noun un-capitalised in
   * running prose. Two forms were enough only while every entity here was one word.
   *
   * Anything that is a LABEL rather than a toast noun does not belong here — see
   * common.label.* below.
   */
  entity: {
    user: { title: 'User', sentence: 'User', lower: 'user' },
    businessUnit: { title: 'Business Unit', sentence: 'Business unit', lower: 'business unit' },
    broadcast: { title: 'Broadcast', sentence: 'Broadcast', lower: 'broadcast' },
    news: { title: 'News', sentence: 'News', lower: 'news' },
    // Promoted from pages.subscriptions.subscription (i18n phase-2 slice-3b Task 4 fix
    // round 1): already fed toast.created's {{entity}} param at SubscriptionForm.tsx:240,
    // which is exactly what this namespace exists for — a common.* promotion would have
    // been the wrong shape. 3 files across 2 slices once pages.licenses.subscriptionColumn
    // was counted, clearing the promote bar. pages.subscriptions.subscription and
    // pages.licenses.subscriptionColumn were both deleted.
    subscription: { title: 'Subscription', sentence: 'Subscription', lower: 'subscription' },
    // slice 6 — ป้อนให้ toast.deleted/deleteFailed ของหน้า ReportTemplateManagement
    reportTemplate: { title: 'Report template', sentence: 'Report template', lower: 'report template' },
    dashboardTemplate: { title: 'Dashboard widget', sentence: 'Dashboard widget', lower: 'dashboard widget' },
    aiProvider: { title: 'AI provider', sentence: 'AI provider', lower: 'AI provider' },
    // slice 7 — ป้อนให้ toast.deleted/deleteFailed ของหน้า ClusterManagement
    cluster: { title: 'Cluster', sentence: 'Cluster', lower: 'cluster' },
    // slice 8 — ป้อนให้ toast.deleted/deleteFailed ของหน้า ApplicationManagement/RoleManagement
    application: { title: 'Application', sentence: 'Application', lower: 'application' },
    role: { title: 'Role', sentence: 'Role', lower: 'role' },
  },

  /**
   * CRUD toast templates. Any key here REQUIRES an `entity` param except `saved`
   * and `exported`. A missing or misnamed param renders literal `{{entity}}` to the
   * user; tsc and ESLint both pass it, so only the dev-mode warning in useI18n
   * catches it.
   */
  toast: {
    created: '{{entity}} created successfully',
    deleted: '{{entity}} deleted successfully',
    deleteFailed: 'Failed to delete {{entity}}',
    loadFailed: 'Failed to load {{entity}}',
    saveFailed: 'Failed to save {{entity}}',
    saved: 'Changes saved successfully',
    exported: 'Data exported successfully',
    // Third exception to the {{entity}} rule above, alongside `saved` and `exported`:
    // the guard both analytics pages hit when their export button is pressed with an
    // empty result set.
    nothingToExport: 'No data to export',
  },

  /**
   * Strings owned by shared components under src/components/ (excluding ui/). A shared
   * component must never read a `pages.*` key — it renders under many pages, so its own
   * copy lives here instead, split by component name (i18n phase-2 slice-5.5).
   */
  components: {
    // clusterSeat/* — ที่นั่งของสมาชิกใน cluster (SeatCell, SeatActions, SeatOverQuotaBanner, useSeatActions)
    clusterSeat: {
      holdsSeat: 'Holds seat',
      noSeat: 'No seat',
      released: 'released',
      inactive: 'inactive',
      release: 'Release seat',
      restore: 'Restore seat',
      releaseTitle: 'Release seat?',
      releaseDescription: "{{name}} will stop using a seat in this cluster. Their access to its business units is switched off until you restore it.",
      releaseSelfWarning: "This is your own account — you will lose access to this cluster's business units.",
      restoreTitle: 'Restore seat?',
      restoreDescription: "{{name}} will take a seat again and their released business-unit access is switched back on.",
      releasedToast: 'Seat released for {{name}}',
      releasedNone: 'Nothing to release for {{name}}',
      restoredAll: 'Seat restored for {{name}}',
      restoredPartial: 'Seat restored for {{name}}, but skipped: {{codes}}',
      restoredNone: 'Nothing to restore for {{name}}',
      limitReached: 'Seat limit reached: {{used}}/{{cap}} seats are in use, so {{name}} cannot take another.',
      limitReachedNoCounts: 'Seat limit reached: no free seats in this cluster.',
      overQuota: '{{used}}/{{cap}} seats in use — release {{over}} seat(s). While licence enforcement is on, carmen-frontend cannot save anything in this cluster\'s business units.',
      hiddenHolders: '{{hidden}} seat holder(s) are not in this member list (inactive cluster membership). Free their seats from the business unit\'s Users tab.',
    },
    // FleetCapacity / CapacityGauge / CapacityMeter (i18n slice 7)
    // อยู่ใต้ src/pages/clusterManagement/ ก็จริง แต่เป็น component ร่วม: LicenseCenter
    // (slice 3b) import ข้าม slice มาใช้ และ meter ทั้งสองตัวถูกใช้ใน 8 ไฟล์ 4 slice
    // ที่ตั้งไฟล์จึงหลอก — ข้อความของมันต้องอยู่ที่นี่ ไม่ใช่ใน pages.clusters
    fleetCapacity: {
      heading: 'Fleet capacity',
      unavailable: 'Capacity unavailable',
      businessUnits: 'Business units',
      clusters: 'clusters',
      active: 'active',
      nearLimit: 'near limit',
      // ค่าเริ่มต้นของ prop `expiringLabel` — LicenseCenter ส่งป้ายของตัวเองมาทับ
      quotaExpiring: 'quota expiring',
      // ประกอบตอนรันจากสองตัวเลข แยกเอกพจน์/พหูพจน์ที่ call site (ไทยไม่ผันตามจำนวน)
      uncappedNote: '+ {{count}} cluster with no cap ({{used}} in use)',
      uncappedNotePlural: '+ {{count}} clusters with no cap ({{used}} in use)',
      // CapacityGauge — ต่อท้ายตัวเลข cap
      noCap: '∞ (no cap)',
      licensedSuffix: '{{cap}} licensed',
      // CapacityMeter — ป้ายเตือนเมื่อใกล้เต็ม (uppercase มาจาก CSS ค่าจึงเป็นตัวเล็ก)
      nearTag: 'near',
    },
    businessUnitMultiSelect: {
      noneSelected: 'No business units selected',
    },
    userMultiSelect: {
      defaultPlaceholder: 'Search users by name or email',
      alreadySelected: 'Selected',
    },
    userPicker: {
      defaultPlaceholder: 'Search users by username or email',
      disabledLabel: 'Unavailable',
      clearSelectedAria: 'Clear selected user {{name}}',
      loadingMore: 'Loading more…',
      unknownUser: 'Unknown user',
      loadFailed: 'Couldn’t load',
    },
    // Shared between UserMultiSelect.tsx and UserPicker.tsx — both wrap useUserSearch and
    // render byte-identical dropdown copy.
    userSearch: {
      searchingEllipsis: 'Searching…',
      noMatch: 'No users match "{{query}}"',
      typeToSearch: 'Type to search users',
    },
    businessUnitPicker: {
      defaultPlaceholder: 'Search business units by name or code',
      clearSelectedAria: 'Clear selected business unit {{name}}',
      searchingEllipsis: 'Searching…',
      noMatch: 'No business units match "{{query}}"',
      typeToSearch: 'Type to search business units',
      noSuggested: 'No suggested business units',
      suggestedHeading: 'Suggested for this customer',
      allHeading: 'All business units',
      loadingMore: 'Loading more…',
      notFound: 'Not found',
      loadFailed: 'Couldn’t load',
    },
    clusterPicker: {
      defaultPlaceholder: 'Search clusters by name or code',
      clearSelectedAria: 'Clear selected cluster {{name}}',
      searchingEllipsis: 'Searching…',
      noMatch: 'No clusters match "{{query}}"',
      typeToSearch: 'Type to search clusters',
      loadingMore: 'Loading more…',
      notFound: 'Not found',
      loadFailed: 'Couldn’t load',
    },
    // AuditMeta.tsx's ActorPhrase ('header' variant) — free to call useI18n() itself per
    // the plan's 5a. This fragment was missed by the plan's own file-string count (an
    // under-6-characters blind spot): ` by ${who}` is a real English literal, not
    // punctuation like the middle-dot separator the 'compact' variant uses instead.
    auditMeta: {
      byActor: 'by {{name}}',
    },
  },

  /** Per-slice page vocabulary. One child object per phase-2 slice. */
  pages: {
    landing: {
      brand: 'Carmen Blue Backstage',
      console: 'Operations console',
      loading: 'Loading…',
      signIn: 'Sign in',
      // พาดหัวคร่อม <span> สีเน้น จึงเป็นสองโหนด DOM — ห้ามยุบเป็นคีย์เดียว
      heroTitle: 'Run the whole operation from',
      heroTitleAccent: 'one console.',
      heroBody: 'Carmen Blue brings your clusters, business units, users, and the documents that keep them running into a single admin console.',
      whatsNew: "See what's new",
      insideConsole: 'Inside the console',
      captionOrganization: 'Who and what you operate.',
      captionContent: 'The documents and messages that run the day.',
      captionBackstage: 'Access, clients, and administration.',
      itemRolesAccess: 'Roles & Access',
      descClusters: 'Tenant groups & license limits',
      descBusinessUnits: 'Properties, formats, connections',
      descUsers: 'Accounts, roles, BU assignments',
      descTenantMigrations: 'Batch deploys, live progress',
      descReportTemplates: 'XML report definitions',
      descNews: 'Announcements & posts',
      descBroadcasts: 'System & per-unit notices',
      descApplications: 'API clients (x-app-id)',
      descRolesAccess: 'Permissions & Backstage RBAC',
      descSuperAdmins: 'Top-level administration',
      designBy: 'design by @carmensoftware',
      build: 'build',
    },
    dashboard: {
      title: 'Dashboard',
      subtitle: 'What changed across everything you run.',
      activityReloaded: 'Activity reloaded',
      estate: 'Fleet',
      estateLoadFailed: 'Couldn’t load fleet counts.',
      loadingEstate: 'Loading fleet counts',
      activityLoadFailed: 'Couldn’t load recent activity.',
      activityPartial: 'Couldn’t load {{domains}}. The stream below is missing their changes.',
      estatePartial: 'Couldn’t load {{domains}}.',
      domainUnavailable: 'unavailable',
      updatedAt: 'Updated {{time}}',
      refresh: 'Refresh',
      countsDomain: 'Area',
      countsLegend: 'Active / total',
      countsActiveOf: '{{active}} active of {{total}}',
      countsPublishedOf: '{{active}} published of {{total}}',
      countsPublishedHint: 'published',
      attentionAria: 'Needs attention',
      attentionLoading: 'Checking what needs attention',
      attentionExpired: '{{count#subscription|subscriptions}} expired',
      attentionExpiring: '{{count#subscription|subscriptions}} expiring soon',
      attentionIntakes: '{{count#license intake|license intakes}} pending',
      attentionQuota: '{{count#cluster|clusters}} with BU quota expiring',
      attentionUnchecked: 'couldn’t check',
      attentionClear: 'No license issues',
      attentionChecked: 'checked {{areas}}',
      areaSubscriptions: 'subscriptions',
      areaIntakes: 'license intakes',
      areaQuota: 'BU quotas',
      loadingActivity: 'Loading activity',
      filterAria: 'Filter activity by domain',
      filterAll: 'All',
      emptyTitle: 'Nothing changed here yet',
      emptyBody: 'When you create or edit anything, it shows up in this stream.',
      verbCreated: 'created',
      verbUpdated: 'updated',
      verbPublished: 'published',
      by: 'by {{who}}',
      groupSummary: '{{count}} {{domain}}',
      groupShow: 'Show the {{count}} items',
      groupHide: 'Hide the {{count}} items',
      unnamed: '(unnamed)',
      untitled: '(untitled)',
      unknownUser: '(unknown user)',
      debugTitle: 'Dashboard Data',
    },
    comingSoon: {
      title: 'Coming soon',
      description: 'This feature is still being built. It will appear here once it is ready.',
    },
    plugins: {
      title: 'Plugins',
      subtitle: 'Install, turn on and remove Backstage features packaged as signed plugins. Changes apply after a reload.',
      upload: 'Upload plugin',
      uploading: 'Uploading…',
      uploadHint: 'A signed .zip made by `bun run plugin:pack`. Uploading a newer version of an installed plugin upgrades it.',
      uploaded: '{{name}} {{version}} installed — turn it on to load it',
      upgraded: '{{name}} upgraded to {{version}}',
      uploadFailed: 'Could not install the plugin',
      notZip: 'Choose a .zip file',
      empty: 'No plugins installed yet',
      bundledMode: 'This build compiles its plugins in (bundled mode), so it does not load uploaded plugins. Uploads here take effect on runtime builds.',
      columns: {
        plugin: 'Plugin',
        version: 'Version',
        status: 'Status',
        updated: 'Updated',
        actions: 'Actions',
      },
      status: {
        active: 'Active',
        inactive: 'Inactive',
        loaded: 'Loaded',
        notLoaded: 'Not loaded yet',
        failed: 'Failed to load',
      },
      activate: 'Turn on',
      deactivate: 'Turn off',
      delete: 'Delete',
      deleteOnlyInactive: 'Turn the plugin off before deleting it',
      activated: '{{name}} turned on — reload to load it',
      deactivated: '{{name}} turned off — reload to unload it',
      deleted: '{{name}} deleted',
      actionFailed: 'Could not update the plugin',
      reload: 'Reload now',
      confirmDeleteTitle: 'Delete {{name}}?',
      confirmDeleteBody: 'Removes the plugin and its files. Its pages and menu items disappear after a reload. Data it saved through the API stays.',
      confirmDeactivateTitle: 'Turn off {{name}}?',
      confirmDeactivateBody: 'Its pages and menu items disappear for everyone after their next reload.',
      failures: {
        title: 'Plugins that failed to load in this session',
        description: 'The rest of Backstage still works. Upload a version built for this host, or turn the plugin off.',
      },
      needsHost: 'Needs host {{range}}',
      sharedModules: '{{count}} host {{count#module|modules}}',
    },
    featureFlags: {
      title: 'Feature Flags',
      subtitle:
        'Choose what each feature shows on screen. Frontend visibility only — it does not close the matching API.',
      state: {
        active: 'Active',
        activeHint: 'Works as usual',
        inactive: 'Coming soon',
        inactiveHint: 'Menu visible but not clickable',
        hide: 'Hidden',
        hideHint: 'Menu and page both gone',
      },
      orphans: {
        title: 'Unknown keys',
        description: 'Saved on the server but missing from this app version. Safe to remove.',
        remove: 'Remove',
        confirmTitle: 'Remove unknown key?',
        confirmBody:
          'This deletes the saved state for a feature this app version does not know about.',
      },
      saved: 'Feature states saved',
      saveFailed: 'Could not save feature states',
    },
    statusPage: {
      notFoundTitle: 'Page Not Found',
      notFoundBody: "The page you're looking for doesn't exist or may have been moved.",
      // ยึดเป็นสัญญา — SuperAdminManagement.test.tsx ยิงผ่าน guard จริงแล้วหาข้อความนี้
      forbiddenTitle: 'Access Denied',
      forbiddenBody: "You don't have permission to access this page.",
      goBack: 'Go Back',
      goToDashboard: 'Go to Dashboard',
      goToClusterAdmin: 'Go to Cluster Admin',
    },
    changelog: {
      title: 'Changelog',
      subtitle: 'Release notes and updates across Backstage.',
      searchLabel: 'Search changelog',
      searchPlaceholder: 'Search changelog…',
      unreleased: 'Unreleased',
      emptyTitle: 'No changelog entries yet',
      emptyBody: 'Check back after the next release.',
      noMatchTitle: 'No matching entries',
      noMatchBody: 'No changelog entries match "{{query}}".',
      catAdded: 'Added',
      catChanged: 'Changed',
      catDeprecated: 'Deprecated',
      catRemoved: 'Removed',
      catFixed: 'Fixed',
      catSecurity: 'Security',
    },
    profile: {
      title: 'Profile',
      subtitle: 'Manage your account settings and preferences',
      loadFailed: 'Failed to load profile: ',
      updated: 'Profile updated successfully!',
      updatedToast: 'Profile updated successfully',
      updateFailed: 'Failed to update profile',
      updateFailedPrefix: 'Failed to update profile: ',
      passwordMismatch: 'New passwords do not match',
      passwordTooShort: 'Password must be at least 6 characters',
      passwordChanged: 'Password changed successfully!',
      passwordChangedToast: 'Password changed successfully',
      passwordChangeFailed: 'Failed to change password',
      passwordChangeFailedPrefix: 'Failed to change password: ',
      overview: 'Profile Overview',
      memberSince: 'Member since',
      accountId: 'Account ID',
      information: 'Profile Information',
      descEditing: 'Update your account details',
      descReadOnly: 'View your account details',
      changePassword: 'Change Password',
      aliasName: 'Alias Name',
      aliasNamePlaceholder: 'Alias name (optional)',
      firstName: 'First Name',
      firstNamePlaceholder: 'First name',
      middleName: 'Middle Name',
      middleNamePlaceholder: 'Middle name (optional)',
      lastName: 'Last Name',
      lastNamePlaceholder: 'Last name',
      telephone: 'Telephone',
      telephonePlaceholder: 'Phone number (optional)',
      emailAddress: 'Email Address',
      emailImmutable: 'Email cannot be changed',
      businessUnits: 'Business Units',
      // อังกฤษเติม 's' ตอน runtime — 's' ไม่เคยปรากฏเป็นสตริงที่สกัดได้ ต้องแยกสองคีย์
      buAssigned: '{{count}} business unit assigned to your account',
      buAssignedPlural: '{{count}} business units assigned to your account',
      buNoneDesc: 'No business units assigned',
      buEmptyTitle: 'No business units',
      buEmptyBody: 'You are not assigned to any business unit yet.',
      passwordDialogDesc: 'Update your password to keep your account secure',
      currentPassword: 'Current Password',
      currentPasswordPlaceholder: 'Enter current password',
      newPassword: 'New Password',
      newPasswordPlaceholder: 'Enter new password',
      newPasswordHint: 'Password must be at least 6 characters',
      confirmPassword: 'Confirm New Password',
      confirmPasswordPlaceholder: 'Confirm new password',
      updating: 'Updating...',
      updatePassword: 'Update Password',
      fallbackName: 'User',
    },

    /**
     * ชื่อของหน้าที่ครอบสอง tab — คงที่ทั้งสอง tab โดยเจตนา
     * ป้าย tab จงใจไม่ใช้ nav.* ซ้ำ: ในหน้าที่ชื่อว่า "License Catalog" อยู่แล้ว
     * คำว่า "License" ในป้าย tab เป็นคำซ้ำที่ไม่ได้บอกอะไรเพิ่ม
     */
    licenseFeatureGroups: {
      title: 'License Modules',
      subtitle: 'Licence features packaged into sellable modules, used when selling a subscription',
      searchPlaceholder: 'Search by code or name',
      newGroup: 'New module',
      editGroup: 'Edit module',
      code: 'Code',
      codeHint: 'Cannot be changed after the module is created',
      // --- Task B4: ชนิดกลุ่ม standard/interface ---
      kind: 'Kind',
      kindStandard: 'Standard',
      kindInterface: 'Interface',
      kindStandardHint: 'Sold on the main subscription',
      // "licence" spelt American here to match the neighbouring keys in this file.
      kindInterfaceHint: 'Sold on an interface license (INF), one module per license',
      kindLocked: 'Set when the module is created — changing it would move sold entitlements between license kinds',
      name: 'Name',
      description: 'Description',
      sortOrder: 'Sort order',
      active: 'Active',
      featureCount: 'Features',
      subscriptionCount: 'Subscriptions',
      activeOnly: 'Active only',
      emptyTitle: 'No modules yet',
      emptyDescription: 'Create a module to package licence features for sale.',
      featuresCard: 'Features in this module',
      noFeaturesSelected: 'No features in this module yet.',
      created: 'Module created',
      updated: 'Module updated',
      deleted: 'Module deleted',
      deleteTitle: 'Delete this module?',
      deleteBody: 'The module and its feature list will be removed. This cannot be undone.',
      parentAutoAdded: 'Selecting a feature also grants its feature area, so the saved list can be longer than what you ticked.',
      // ── ชั้นวางชุดสิทธิ์ (FeatureGroupCard) ──
      // `featuresOfTotal` ใช้เมื่อโหลดขนาดแค็ตตาล็อกได้ · `featuresOnly` คือขากลับตอนโหลดไม่ได้
      // ซึ่งเป็นตอนเดียวกับที่แถบสัดส่วนหายไป — ตัวเลขที่ไม่มีตัวหารต้องไม่มีแถบด้วย
      featuresOfTotal: '{{count}} of {{total}} features',
      featuresOnly: '{{count}} {{count#feature|features}}',
      ordinalHint: 'Sort order {{n}} — where this module sits on the sales form',
      ordinalDuplicateHint: 'Sort order {{n}} is shared with another module — the order on the sales form is not decided',
      inUseCount: 'Used by {{count}} contracts',
      inUseCountOne: 'Used by 1 contract',
      inUseNone: 'Not used by any contract',
      showingCount: '{{shown}} of {{total}} modules',
      deleteBodyInUse: '{{count}} live {{count#contract|contracts}} {{count#is|are}} on this module. Check {{count#it|them}} before deleting — the module and its feature list will be removed. This cannot be undone.',
      // ── หน้าแก้ไข ──
      inUseWarningTitle: '{{count}} contracts are on this module',
      inUseWarningTitleOne: '1 contract is on this module',
      inUseWarningBody: 'Those contracts reference this module, so adding or removing a feature affects all of them at once — not just the module.',
      deactivateWarning: 'Turning this off takes the module off the sales form. Check the {{count}} {{count#contract|contracts}} already on it first.',
      sortOrderHint: 'Where this module sits on the sales form — lower comes first',
      orderOnSalesForm: 'on the sales form',
      orderDuplicate: 'Another module already holds this order — the order on the sales form is not decided',
      activeHint: 'Can still be picked when selling a subscription',
      inactiveHint: 'Hidden from the sales form. Contracts already on it are untouched.',
      sellingOn: 'On sale',
      sellingOff: 'Withdrawn',
      // ── แผงสัดส่วน (GroupCompositionPanel) ──
      // ตัวเลขใหญ่คือยอดที่ **บันทึกจริง** (ลูก + module แม่ที่ถูกเติม) ตัวเดียวกับที่หน้ารายการโชว์
      // ไม่ใช่ยอดที่ติ๊ก — สองยอดนั้นต่างกัน และบรรทัดกระทบยอดข้างล่างคือที่ที่มันเจอกัน (66 กับ 76)
      compositionTitle: 'Features in this module',
      compositionOfCatalog: 'of {{total}} in the catalogue',
      compositionNoDenominator: 'features saved',
      compositionBreakdown: '{{children}} ticked · {{modules}} parent feature areas added',
      compositionEmpty: 'Nothing selected yet',
      // ── ตัวเลือกสิทธิ์ (FeatureSelectionCard) ──
      // ห้ามใช้คำเดียวกับปุ่ม All/None ต่อโมดูล: สองปุ่มนี้เคยอยู่คอลัมน์เดียวกันจนกดผิดกันได้
      // และการกดผิดคือติ๊กสิทธิ์เพิ่มให้ทุกสัญญาที่ผูกชุดนี้
      expandShort: 'Expand',
      collapseShort: 'Collapse',
      moduleFill: '{{module}} — {{count}} of {{total}} selected',
    },
    licenses: {
      // ClusterLicenseDetail.tsx (nav section label, ALL_SECTIONS) + licenseKindConfig.ts
      // (BU_QUOTA_CONFIG.amountLabel) — both literally 'BU quota'.
      buQuota: 'BU quota',
      // ── ClusterLicenseDetail.tsx — LicenseHealthStrip (แถบสรุปบรรทัดเดียวใต้หัวหน้า) ──
      // Numbers are pre-computed by the page; these keys only render them. Each layer can be
      // "unavailable" independently, which is NOT the same as zero — see the strip's docblock.
      healthBuUsage: '{{used}} / {{cap}} BU',
      healthBuNoQuota: 'No BU quota',
      healthSeatsCount: '{{count}} {{count#seat|seats}}',
      healthContractsCount: '{{count}} {{count#contract|contracts}}',
      healthOverQuota: '{{count}} BU over quota',
      healthBuWithoutSeats: '{{count}} BU without seats',
      healthExpiredContracts: '{{count}} expired',
      healthExpiringContracts: '{{count}} expiring soon',
      healthQuotaEndsIn: 'BU quota ends in {{count}} {{count#day|days}}',
      healthAllClear: 'Nothing needs attention',
      healthSomeUnavailable: 'Some figures could not be loaded',
      healthUnavailableShort: 'unavailable',
      hideExpired: 'Hide expired',
      // BuQuotaSection.tsx — the Business units table's subscription timeline cells.
      noActiveSubscription: 'No active contract',
      // Tab strip that replaced the 200px scrollspy sidenav.
      licenseLayersNav: 'License layers',
      // LicenseCoverageBar — the timeline axis in the seats + subscriptions tables. `text` is
      // an already-formatted date range assembled by the caller, not a raw date.
      coverageBarLabel: 'Coverage: {{text}}',
      coverageNone: 'No coverage',
      // Inline replacements for the hero-sized EmptyState the per-BU cards used to render.
      seatsNoLicenseInline: 'No seat license',
      activeLicensesCount: '{{count}} active',
      expiredDaysAgo: 'expired {{count}} {{count#day|days}} ago',
      // licenseKindConfig.ts (BU_QUOTA_CONFIG.newPageTitle) + BuQuotaSection.tsx (the
      // "Add BU quota license" button — hardcoded there, not read from config).
      addBuQuotaLicense: 'Add BU quota license',
      // licenseKindConfig.ts (SEAT_CONFIG.newPageTitle) + SeatSection.tsx (the "Add seat
      // license" button — hardcoded there, not read from config).
      addSeatLicense: 'Add seat license',
      addInterfaceLicense: 'Add interface license',
      // ค่าหลักของใบสิทธิ์ interface — ป้ายช่องในฟอร์ม หัวคอลัมน์ในตาราง และป้ายบนแผ่นป้ายใบ
      featureGroup: 'Module',
      selectFeatureGroup: 'Select an interface module',
      // {{state}} คือ contract_state ที่แปลผ่าน common.status.* — ใบยังไม่หมดอายุ แต่สัญญาแม่
      // ตัดสิทธิ์อยู่ ผู้ใช้ต้องรู้ว่าปัญหาอยู่ที่สัญญา ไม่ใช่ที่ใบ
      cappedByContract: 'License dates are valid, but the main contract is {{state}} — interfaces are off until it is renewed',
      // สองบรรทัดใต้ช่องเลือกกลุ่ม — "โหลดไม่ได้" กับ "ไม่มีของให้ขาย" คนละปัญหา คนละทางแก้
      featureGroupsLoadFailed: 'Could not load modules',
      noSellableInterfaceGroups: 'No active interface module to sell — create one under License Modules first',
      // PurchaseLicenseTable.tsx (column header + CSV export label) + LicensePurchaseForm.tsx
      // (field Label).
      licenseNumber: 'License Number',
      // `end` promoted to common.action.end (i18n phase-2 slice-4 Task 5 fix round 1) — see
      // the comment there. BuQuotaSection.tsx / SeatSection.tsx / SubscriptionSection.tsx
      // bind to that key directly now.
      // BuQuotaSection.tsx + SeatSection.tsx ConfirmDialog title — the two files' dialog
      // descriptions differ (BU count vs. seat count) and stay page-local; only the shared
      // title is seeded here.
      removeLicenseTitle: 'Remove license',
      cancelLicenseTitle: 'Cancel this license',
      cancelBuQuotaDescription: 'Cancel this {{count}}-BU license. It stays in the ledger and remains auditable, but stops granting quota. Cancelling cannot be undone.',
      cancelBuQuotaInForceDescription: 'This is the license currently granting quota. Cancelling it changes the cluster quota from {{from}} to {{to}} business units immediately. Cancelling cannot be undone.',
      // BuQuotaSection.tsx + SeatSection.tsx EmptyState title — the two files' descriptions
      // differ and stay page-local; only the shared title is seeded here.
      noLicensesYetTitle: 'No licenses yet',
      // ClusterLicenseTable.tsx + PurchaseLicenseTable.tsx "Clear all filters" button —
      // lowercase, NOT common.action.clearAllFilters ('Clear All Filters', Title Case).
      // Different capitalization is a different byte-identical string, so it is not that
      // key's reuse candidate.
      clearAllFilters: 'Clear all filters',

      // Task 2 (call-site binding) — LicenseCenter.tsx page header + view switcher. `title`
      // doubles as the ClusterLicenseDetail.tsx subtitle fallback below (cluster not yet
      // loaded) — same page family, same 'Licenses' text, reused rather than duplicated.
      // Coincidentally byte-identical to nav.licenses ('Licenses') — out of this task's
      // reuse-check scope (common/entity/breadcrumb/error only), kept page-local per the
      // pages.news/pages.users precedent of a dedicated pages.<slice>.title key.
      title: 'Licenses',
      subtitle: 'Fleet-wide license status by cluster, subscription, seat licenses, BU quota or interface licenses.',
      // FleetCapacity's `expiringLabel` prop — distinct from quotaExpiringToggle below
      // (ClusterLicenseTable's Sheet button/badge), a shorter, different string.
      buQuotaExpiring: 'BU quota expiring',
      selectViewAria: 'Select license view',
      viewByCluster: 'By cluster',
      viewBySubscription: 'By subscription',
      viewBySeat: 'By seat license',
      viewByBuQuota: 'By BU quota',
      viewByInterface: 'By interface license',
      viewByStorage: 'By storage license',
      viewByAiCredit: 'By AI credit',

      // ClusterLicenseDetail.tsx
      clusterNotFoundOrDeleted: 'Cluster not found or deleted',
      clusterUnavailable: 'Cluster unavailable',

      // ClusterLicenseTable.tsx — LICENSE_FILTERS labels. `noLicence` also renders inline in
      // the BU Quota cell when cap is 0 (same string, same key, two call sites in the file).
      noLicence: 'No licence',
      overBuLimit: 'Over BU limit',
      seatsFull: 'Seats full',
      // Title Case column header — distinct from `buQuota` above ('BU quota', lowercase
      // 'quota', a nav-section label), not a reuse candidate despite the near-identical text.
      buQuotaColumn: 'BU Quota',
      // `daysLeft` promoted to common.state.daysLeft (i18n phase-2 slice-4 Task 5 fix round 1)
      // — see the comment there. ClusterLicenseTable.tsx / BuQuotaSection.tsx / SeatSection.tsx
      // bind to that key directly now.
      // Coincidentally byte-identical to switcher.searchClusters ('Search clusters...') and
      // to ClusterManagement.tsx's own (still untranslated) literal — out of this task's
      // reuse-check scope (common/entity/breadcrumb/error only), kept page-local per the
      // pages.users/pages.news precedent for byte-identical strings across unrelated
      // namespaces.
      searchClustersPlaceholder: 'Search clusters...',
      filtersSheetDescription: 'Filter clusters by status and licence state',
      licenceStateLabel: 'Licence state',
      // Sheet button + active-filter badge for the expiringSoonFilter toggle — distinct from
      // buQuotaExpiring above (FleetCapacity's stat label, a different string).
      quotaExpiringToggle: 'Quota expiring',
      filterNarrowsHint: 'Selecting more than one narrows the list — a cluster must match every choice.',
      // Shared by both the status-filter chip's aria-label (value = the translated Active/
      // Inactive label) and the license-filter chip's (value = the raw filter key — matches
      // the source's existing behaviour of leaving that one untranslated).
      //
      // NOT byte-identical to pages.users.removeStatusFilter ('Remove {{status}} filter') —
      // same shape, different param name, so the duplicate-value script does not flag it —
      // but it's the same promotion-signal shape Task 1 found for seats/startDate/endDate:
      // report it (task-2-report.md), don't silently fix pages.users from this task's scope.
      removeFilterAria: 'Remove {{value}} filter',
      removeQuotaExpiringFilterAria: 'Remove quota expiring filter',
      noClustersTitle: 'No clusters',
      noClustersMatchFilters: 'No cluster matches the current search and filters.',
      noClustersYet: 'There are no clusters yet.',
      clearFiltersAction: 'Clear filters',
      loadingClustersAria: 'Loading clusters',
      loadFailedPrefix: 'Failed to load clusters: ',

      // Task 3 (LicensePurchaseForm.tsx + PurchaseLicenseTable.tsx additions below).
      //
      // Neither file has its own `config.ownerLabel`/`amountLabel`/`newPageTitle` — both
      // read those three fields off `licenseKindConfig.ts`, a plain module (no `t`) shared
      // by more than these two files, so it stays untouched. Both files instead look the
      // per-kind translated value up locally (`OWNER_LABEL_KEYS`/`AMOUNT_LABEL_KEYS`/
      // `NEW_PAGE_TITLE_KEYS`) via keys already seeded (buQuota/addBuQuotaLicense/
      // addSeatLicense from Task 1, common.field.seats, common.label.cluster,
      // entity.businessUnit.title) — no new key needed for those three fields themselves.

      // LicensePurchaseForm.tsx — generic "License" noun, reused as both the toast.created
      // entity param and the notFound PageHeader's title fallback. SubscriptionForm.tsx
      // used to do the same dual-use with the single page-local
      // pages.subscriptions.subscription key; since Task 4 fix round 1 promoted that value
      // to entity.subscription, it now uses that object's two grammatical forms instead
      // (.sentence for the toast, .title for the PageHeader) rather than one shared key.
      license: 'License',
      // ── LicensePurchaseForm.tsx (โหมด edit) — IssuedLicensePlate + การ์ดช่องที่แก้ได้ ──
      // The edit page stopped being a 7-box grid in which 4 boxes were read-only: identity and
      // term moved onto a plate, and the card below it now holds only what can be typed.
      issuedPlateAria: 'Issued license',
      // Counterpart to expiredDaysAgo above, for a licence whose coverage has not started yet.
      startsInDays: 'Starts in {{count}} {{count#day|days}}',
      amendTitle: 'Amend this license',
      amendDescription: 'The amount, coverage period, and reference can be changed. The owner and license number cannot.',
      licenseDetailsTitle: 'License details',
      // CardDescription — `{{owner}}` is the kind's Title-Case owner label ('Business Unit'
      // or 'Cluster', from OWNER_LABEL_KEYS above), so this renders exactly what
      // `${config.ownerLabel}, amount, and coverage period` used to.
      licenseDetailsDescription: '{{owner}}, amount, and coverage period',
      // Trailing period — distinct from PurchaseLicenseTable.tsx's `referenceNoColumn`
      // below ('Reference No', no period), a genuinely different literal, not a casing
      // variant of the same string.
      referenceNoLabel: 'Reference No.',
      // `{{owner}}` here is the LOWERCASE form (OWNER_LABEL_KEYS[kind] run through
      // .toLowerCase() at the call site — safe because Thai has no case, so it's a no-op on
      // the Thai string, and a real lowercase on the English one, exactly reproducing what
      // `config.ownerLabel.toLowerCase()` used to render).
      missingOwnerTitle: 'Missing {{owner}}',
      missingOwnerDescription: "This page needs a {{owner}} to create a license for. Open it from a {{owner}}'s page instead of typing this URL directly.",
      notFoundTitle: 'License not found',
      notFoundDescription: "This license doesn't exist, or it may have been deleted. Check the link, or pick one from the license list.",
      // Shared by both EmptyState action buttons (notFound and ownerMissing).
      backToLicenses: 'Back to licenses',
      // `{{owner}}` is the lowercase form again, same as missingOwnerTitle/Description above.
      createSubtitle: 'Issue a new license for this {{owner}}',
      createLicense: 'Create License',
      unnamedLicense: '(unnamed license)',
      // Detail-view PageHeader subtitle — `{{owner}}` is the Title-Case form (unlike
      // createSubtitle/missingOwner* above), `{{value}}` is `ownerText` (already-resolved
      // display data, not translated).
      ownerSubtitle: '{{owner}}: {{value}}',
      loadingAria: 'Loading license',
      // Singular-record failure banners, matching pages.subscriptions.loadFailedDetail/
      // createFailedPrefix/saveFailedPrefix's naming (not this same object's list-page
      // loadFailedPrefix above, which is ClusterLicenseTable.tsx's and reads differently:
      // 'Failed to load clusters: ').
      loadFailedDetail: 'Failed to load license: ',
      createFailedPrefix: 'Failed to create license: ',
      saveFailedPrefix: 'Failed to save license: ',
      // Extends pages.subscriptions.missingDocVersion with "or owner id" — this form's
      // handleSave() checks both docVersion and ownerId before saving, subscriptions' does
      // not, so the two English strings genuinely differ and this stays its own key.
      missingDocVersionOrOwner: 'Missing doc_version or owner id for this record — reload the page and try again.',
      // Byte-identical to pages.subscriptions.endDateAfterStart ('End date must be after
      // start date') — a cross-slice pages.* coincidence (3a's SubscriptionForm.tsx vs this
      // slice's LicensePurchaseForm.tsx), reported per the reuse-check's promotion-signal
      // rule rather than silently reused: only 2 files hold it, short of the >=3-files
      // threshold, so it stays split rather than promoted to common.*. Thai copied verbatim
      // from pages.subscriptions.endDateAfterStart — confirmed identical, not retranslated.
      endDateAfterStart: 'End date must be after start date',
      // Heading of the full-width coverage block that owns start date, end date, and the
      // perpetual switch. Deliberately NOT reusing common.field.startDate/endDate: this
      // names the pair as one value, which is the whole reason the block exists.
      coveragePeriod: 'Coverage period',
      // The "off" side of the perpetual segmented control, opposite common.state.noExpiry.
      // A statement about the licence, not an imperative — the control reports which shape
      // the licence has, it does not order the user to do something.
      termHasEndDate: 'Has an end date',
      // The denominator under the licence's amount. Two bare numbers in one frame, no nested
      // translated fragment — the unit is already named by the line directly above it
      // (AMOUNT_LABEL_KEYS), so repeating it here would say "BU quota" twice in two lines.
      usageLine: '{{used}} of {{cap}} in use',
      // Cancellation facts on the plate. Two keys rather than one with an optional actor:
      // `cancelled_by_id` is a raw uuid and the display name is only trustworthy when the
      // audit trail's own timestamp matches the cancellation's — see IssuedLicensePlate's
      // caller. A frame with an empty "by" reads as a missing value, not an unknown actor.
      cancelledAt: 'Cancelled {{at}}',
      cancelledAtBy: 'Cancelled {{at}} by {{by}}',
      // Why the fields below are frozen. There is no uncancel endpoint — this is terminal,
      // and the page must say so rather than letting the user type into a dead record.
      cancelledReadOnly: 'This licence was cancelled and can no longer be changed. Issue a new licence instead.',

      // PurchaseLicenseTable.tsx
      filterByStatusDescription: 'Filter by license status',
      // Static — always "status", never the active status's own name (unlike
      // ClusterLicenseTable.tsx's removeFilterAria above), because this table allows only
      // one status filter at a time and the source literal never interpolated the value.
      removeStatusFilterAria: 'Remove status filter',
      searchLicensesPlaceholder: 'Search by license number or reference...',
      loadFailedTitle: 'Could not load licenses',
      loadFailedDescription: 'The list could not be loaded — this does not mean there are none.',
      retryingEllipsis: 'Retrying...',
      // English differs from pages.licenses.noLicence ('No licence', British, singular) by
      // spelling and number; Thai does not inflect for either, so the two keys' Thai values
      // coincide — matching the documented loadFailedPrefix/loadFailedDetail precedent in
      // pages.subscriptions (same Thai, different English by number).
      noLicensesTitle: 'No licenses',
      noLicensesMatchFilters: 'No license matches the current search and filters.',
      noLicensesIssuedYet: 'No licenses have been issued yet.',
      loadingLicensesAria: 'Loading licenses',
      // CSV export column labels — `{{owner}}` is the Title-Case owner label. Word order
      // flips in Thai ('รหัส {{owner}}' / 'ชื่อ {{owner}}', code/name-first) to match this
      // file's existing clusterCode/businessUnitName precedent in pages.subscriptions.
      ownerCodeColumn: '{{owner}} Code',
      ownerNameColumn: '{{owner}} Name',
      coverageColumn: 'Coverage',
      // No period — distinct from LicensePurchaseForm.tsx's referenceNoLabel above
      // ('Reference No.'), the form-field version of the same concept with different
      // punctuation. Reused twice within this file (CSV label + column header).
      referenceNoColumn: 'Reference No',

      // Task 4 (sections/* + hooks below) — BuQuotaSection.tsx.
      buQuotaCardTitle: 'BU Quota Licenses',
      buQuotaLoadFailedDescription: 'Could not load licenses for this cluster — the quota is unknown, not zero.',
      quotaNoExpiry: 'Quota: {{count}} {{count#business unit|business units}} · no expiry',
      quotaExpires: 'Quota: {{count}} {{count#business unit|business units}} · expires {{date}}',
      noLicenseInForce: 'No license in force — this cluster cannot create business units',
      buQuotaLoadFailedBanner: 'License data for this cluster could not be loaded — the quota and Over limit figures below are unknown, not zero.',
      businessUnitsInUse: 'Business units in use: {{used}} / {{total}}',
      overLimitReadOnly: '{{count}} over limit — those units are read-only',
      buQuotaDataUnavailable: 'License data for this cluster could not be loaded — it is unknown, not empty.',
      noBuQuotaLicenseDescription: 'The Backstage team has not issued a BU quota license for this cluster.',
      quotaColumn: 'Quota',
      showExpired: 'Show expired ({{count}})',
      removeBuQuotaDescription: 'Remove the {{count}}-BU license. If it is still in force, this cluster immediately loses the ability to create new business units until another license takes over.',
      buRankQuotaUnavailable: 'Quota unknown — the license data above failed to load, so Over-limit status cannot be determined right now.',
      // Thai is identical for both — Thai does not inflect for number, only the English
      // (business unit / business units) differs, matching the noLicensesTitle/noLicence
      // precedent above.
      overLimitCountOne: '{{count}} business unit rank beyond the licensed quota of {{cap}}. They are read-only until more quota is purchased.',
      overLimitCountMany: '{{count}} business units rank beyond the licensed quota of {{cap}}. They are read-only until more quota is purchased.',
      rankedExplanation: 'Ranked the same way Carmen Blue decides which units are covered — HQ first, then oldest.',
      rankColumn: 'Rank',
      overLimitBadge: 'Over limit',
      overLimitTitle: 'Quota {{cap}} · this unit ranks {{rank}}',

      // SeatSection.tsx
      noBusinessUnitsSeatsDescription: 'This cluster has no business units yet — seats are issued per business unit.',
      // Two independent pluralizable counts (seats, business units) in one sentence — four
      // whole-sentence combinations rather than composing translated fragments, matching the
      // noFeaturesAssignedToBu/ToThis precedent in pages.subscriptions ("two whole sentences
      // instead" of nesting a translated value inside a translated frame). Thai is identical
      // across all four combinations — only which English combination is picked differs.
      seatSummaryOneOne: '{{count}} seat across {{buCount}} business unit',
      seatSummaryOneMany: '{{count}} seat across {{buCount}} business units',
      seatSummaryManyOne: '{{count}} seats across {{buCount}} business unit',
      seatSummaryManyMany: '{{count}} seats across {{buCount}} business units',
      seatSummaryFailedOne: ' (+ {{count}} business unit unknown)',
      seatSummaryFailedMany: ' (+ {{count}} business units unknown)',
      seatCountUnavailable: 'Seat count unavailable',
      seatLoadFailedBanner: 'Could not load licenses for this business unit — the seat figures below are unknown, not zero.',
      seatDataUnavailable: 'License data for this business unit could not be loaded — it is unknown, not empty.',
      noSeatLicenseDescription: 'Add the first license to set how many seats this business unit has bought.',
      removeSeatDescription: 'Remove the {{count}}-seat license. If it is still in force, those seats leave the cluster pool immediately.',
      // Same two-axis pluralization shape as seatSummary* above (seat count x active-license
      // count), same reasoning.
      seatFromLicenseOneOne: '{{count}} seat from {{activeCount}} active license',
      seatFromLicenseOneMany: '{{count}} seat from {{activeCount}} active licenses',
      seatFromLicenseManyOne: '{{count}} seats from {{activeCount}} active license',
      seatFromLicenseManyMany: '{{count}} seats from {{activeCount}} active licenses',
      endDateRequiredBadge: 'End date required',

      // SubscriptionSection.tsx
      subscriptionsCardDescription: "Contracts issued for this cluster's business units.",
      addSubscriptionButton: 'Add subscription',
      subscriptionsLoadFailedPrefix: 'Could not load subscriptions for this cluster: ',
      subscriptionsLoadFailed: 'Could not load subscriptions for this cluster.',
      // Byte-identical to pages.subscriptions.emptyTitle ('No subscriptions yet') — a
      // cross-slice pages.* coincidence. Only 2 files hold it (SubscriptionTable.tsx there,
      // this file here), short of the >=3-files promotion bar, so it stays split. Thai
      // copied verbatim from pages.subscriptions.emptyTitle, not retranslated.
      noSubscriptionsYetTitle: 'No subscriptions yet',
      noSubscriptionContractsDescription: 'This cluster has no subscription contracts.',
      noBuBadge: 'No BU',
      // subscriptionColumn promoted to entity.subscription.title, and expiringSoonBadge
      // promoted to common.state.expiringSoon (i18n phase-2 slice-3b Task 4 fix round 1) —
      // both cleared the promote-to-common(/entity) bar once this file's binding was
      // counted. See the comments at their new locations.
      //
      // subscriptionStateColumn is confirmed NOT a promotion candidate — coordinator
      // review: Thai has no word separating "state" from "status", and the two never
      // appear on one screen, matching the reasoning already left at
      // pages.subscriptions.state (en.ts). Stays split, unchanged.
      subscriptionStateColumn: 'State',

      // useLicenseLedger.ts — the toast title for a failed GET reuses loadFailedTitle above
      // (byte-identical 'Could not load licenses', already seeded for PurchaseLicenseTable's
      // EmptyState title; the hook's toast renders the same words in a different UI shell).
      licenseRemoved: 'License removed',
      licenseCancelled: 'License cancelled',
      cancelLicenseFailedTitle: 'Could not cancel the license',
      removeLicenseFailedTitle: 'Could not remove the license',
      // ── Deleted licences / restore / hard delete (TypeToConfirmDialog) ──
      deleted: {
        viewing: 'Showing deleted licenses — restore or delete each one permanently from its row',
        backToList: 'Back to list',
        empty: 'No deleted licenses',
        deletedAt: 'Deleted on',
        deletedBy: 'Deleted by',
        restore: 'Restore',
        restoreConfirm: 'Restore this license? It will become active again.',
        restored: 'License restored',
        hardDelete: 'Delete permanently',
        hardDeleteTitle: 'Permanently delete this license',
        hardDeleteWarning: 'This cannot be undone. The record is removed for good and this license number will never be issued again.',
        hardDeleteType: 'Type the license number {{number}} to confirm',
        hardDeleted: 'License permanently deleted',
        hardDeleteRowAria: 'Delete license {{number}} permanently',
        softDelete: 'Delete',
        softDeleteConfirm: 'Delete this license? It is hidden from the list and can be restored later.',
      },
    },


    // Slice 5 (Business Unit surfaces — 18 files: BusinessUnitManagement.tsx,
    // BusinessUnitEdit.tsx, and the src/pages/businessUnitEdit/ + businessUnitManagement/
    // decomposition). Catalog-only pass (Task 1): every key below is seeded because its
    // exact string recurs in MORE THAN ONE of those 18 files — a later task binding any one
    // of those files reuses the key here instead of re-declaring it. A string used once
    // stays out of this object; that file's own task adds it page-locally.
    //
    // Reuse-checked first against common.*/entity.*/breadcrumb.*/error.* (exact value, Thai
    // read too) and toast.* composed with entity.* — this slice is unusually saturated with
    // matches, since six earlier slices already discuss business units constantly. Every one
    // of the following was reused directly rather than duplicated here (see task-1-report.md
    // for the full list with file counts): Code/Name/Alias Name/Cluster/Status/Created at/
    // Created by/Updated at/Updated by (CSV + column headers) -> common.field.*/
    // common.label.cluster/common.status.label/common.audit.*; Email/Username/Description/
    // Type/Avatar -> common.field.*; BU Role/Database Pool/Filters -> common.label.*;
    // Active/Inactive/Deleted/Archived -> common.status.*; Export/Clear/Clear All Filters/
    // Filters:/Show Deleted/Clear all/Delete/Edit/Add User/Remove/Actions for {{name}}/
    // Manage licences/Save Changes -> common.action.*; Saving…/Adding…/Loading.../Loading… ->
    // common.busy.*; Cancel -> common.cancel; Search business units.../No business units yet/
    // Unsaved changes/No changes/Couldn't refresh — showing the last known numbers. ->
    // common.state.*; Average -> common.option.average; Branding/Configuration ->
    // common.section.*; Business unit created/deleted successfully, Failed to delete
    // business unit, Changes saved successfully, Data exported successfully -> toast.*
    // composed with entity.businessUnit.*; Cluster/Code/Name is required ->
    // common.validation.requiredMessage composed with common.label.cluster/common.field.code/
    // common.field.name. One further reuse is notable: BusinessUnitDocument.tsx's
    // company_name InlineField label is the first-ever call site for common.field.company
    // ('Company') — that key has sat unbound in the catalog since an earlier slice; its Thai
    // ('บริษัท') was read and fits this field exactly.
    //
    // Four cross-slice promotion signals cleared the >=3-files-AND->=2-slices bar and were
    // promoted to common.* instead of landing here — see the comments at common.field.alias,
    // common.section.hotel/company, common.option.fifo, and common.label.hq. Every other
    // promotion signal found stayed below the bar (2 files / 2 slices each) AND is used by
    // only one of this slice's 18 files, so per this task's own rule it stays out of this
    // object too — that file's own task adds it page-locally with a comment naming the
    // sibling. Full list in task-1-report.md: Add Business Unit / Add BU (vs
    // pages.users.addBusinessUnit/addBu), Deleted by {{name}} (vs
    // pages.users.deletedByName), Loading business units [aria] (vs pages.clusterAdmin.
    // loadingBusinessUnitsAria), Filter business units by status (vs pages.clusterAdmin.
    // filterBusinessUnitsByStatus), Copy from hotel address / Copied hotel address to
    // company address (vs pages.clusterAdmin.copyFromHotelAddress/
    // copiedHotelAddressToCompany), Tax ID / Branch / Logo / Overview (vs pages.clusterAdmin.
    // taxIdLabel/branchLabel/logoLabel/overview), the ten AddressBlock.tsx field labels
    // (Hotel name/Address line 1/Address line 2/Sub-district/District/City/Province/Postal
    // code/Country/Latitude/Longitude/Phone vs pages.clusterAdmin.*Label), the six regional-
    // format labels (Timezone/Date format/Date-time format/Time format/Long time format/
    // Short time format vs pages.clusterAdmin.*), the {{active}}/{{inactive}} summary
    // sentence (vs pages.users.activeInactiveSummary), and the seat/license two-axis
    // pluralization templates (vs pages.licenses.seatFromLicense*).
    businessUnits: {
      aliasConflicts: {
        bannerOne: '{{count}} BU has an alias that needs fixing (longer than 3 characters, or duplicated in the cluster)',
        bannerMany: '{{count}} BUs have an alias that needs fixing (longer than 3 characters, or duplicated in the cluster)',
        view: 'View list',
        showAll: 'Show all',
        reasonColumn: 'Needs fixing because',
        trimmedClash: 'Trimmed to {{truncated}}, clashes with {{names}}',
        tooLong: 'Longer than 3 characters',
        duplicate: 'Same as {{names}}',
      },
      // BusinessUnitEdit.tsx's Users-tab label and BusinessUnitUsersCard.tsx's CardTitle are
      // the one string that recurs across 2 of this slice's 18 files. NOT a reuse of
      // nav.users / breadcrumb.users ('Users') despite the byte match — pages.clusterAdmin.
      // usersPageTitle already hit this exact hazard (a nav label and a page heading are
      // different jobs that happen to share a word) and was given its own key rather than
      // reading nav.users directly; the same reasoning applies to a tab label / Card heading
      // here. Also a promotion signal against pages.clusterAdmin.usersPageTitle (1 file) —
      // 3 files across 2 slices in total, but clusterAdmin's is a full PageHeader title while
      // this slice's two call sites are a compact tab pill and a Card heading, a different
      // register, so left split rather than promoted. Thai copied verbatim from nav.users,
      // unchanged.
      usersLabel: 'Users',

      // --- Task 2: BusinessUnitManagement.tsx ---
      title: 'Business Unit Management',
      subtitle: 'Manage business units and departments',
      loadFailedPrefix: 'Failed to load business units: ',
      // Promotion signal (Task 1, below the >=3-files/>=2-slices bar): byte-identical to
      // pages.users.addBusinessUnit — 2 files / 2 slices total, so kept page-local per this
      // task's own rule rather than promoted.
      addBusinessUnit: 'Add Business Unit',
      // Promotion signal vs pages.users.addBu (2 files / 2 slices) — same reasoning as
      // addBusinessUnit above.
      addBu: 'Add BU',
      emptyDescription: 'Get started by creating your first business unit.',
      // Promotion signal vs pages.clusterAdmin.loadingBusinessUnitsAria (2 files / 2 slices)
      // — byte-identical aria-label ('Loading business units', no ellipsis; distinct from
      // common.busy.loading's 'Loading...' overlay text rendered alongside it).
      loading: 'Loading business units',
      // Promotion signal vs pages.clusterAdmin.filterBusinessUnitsByStatus (2 files / 2
      // slices).
      filterBusinessUnitsByStatus: 'Filter business units by status',
      showSoftDeleted: 'Show soft-deleted business units',
      // Promotion signal vs pages.users.deletedByName (2 files / 2 slices) — same template
      // shape, different entity noun.
      deletedByName: 'Deleted by {{name}}',
      deleteTitle: 'Delete Business Unit',
      deleteConfirm: 'Are you sure you want to delete this business unit? This action cannot be undone.',
      bulkDeleteTitle: 'Delete {{count}} business unit(s)',
      bulkDeleteDescription: 'The business units below will be deleted. This action cannot be undone.',
      bulkDeleted: 'Deleted {{count}} business unit(s)',
      bulkDeleteFailed: 'Failed to delete {{count}} business unit(s)',

      // --- Task 2: BuSummary.tsx ---
      // Promotion signal vs pages.clusterAdmin.overview (2 files / 2 slices).
      overview: 'Overview',
      summaryLoadFailed: "Couldn't load the business unit summary.",
      businessUnitsCountLabel: 'business units',
      acrossClustersOne: 'across {{count}} cluster',
      acrossClustersMany: 'across {{count}} clusters',
      // Promotion signal vs pages.users.activeInactiveSummary (2 files / 2 slices) — byte-
      // identical aria-label template.
      activeInactiveSummary: '{{active}} active, {{inactive}} inactive',

      // --- Task 3: BusinessUnitDocument.tsx ---
      // Hazard site (BusinessUnitDocument.tsx:139): `f.code.slice(0, 8).toUpperCase() || 'BU'`
      // — the `.toUpperCase()` operates on `code`, an open-ended free-text field (not a closed
      // union, so no Record here), but the `|| 'BU'` fallback shown when `code` is empty is a
      // real hardcoded label. Promotion signal vs pages.users.buColumn (2 files / 2 slices) —
      // same abbreviation, different job (a table column header there vs. this hero's
      // logo-placeholder fallback). Thai copied verbatim ('BU' is an abbreviation, not
      // translated in either language, same as common.label.hq).
      logoFallback: 'BU',
      // Hazard site (BusinessUnitDocument.tsx:146):
      // `(f.name || f.code || '?').slice(0, 1).toUpperCase()` — investigated and found NOT to
      // back a closed union, same as slice 4's BuPropertyPlate.tsx:60 finding (see this
      // object's own SeatMeter.tsx comment above): `name`/`code` are open-ended user text and
      // '?' is a universal placeholder glyph. Left untranslated, no key added — a Record here
      // would be fiction.
      detailsGroup: 'Details',
      // Group descriptions (2026-08-31): `Group` now renders a title + description in the
      // same shape as CollapsibleSection, so every section on the page reads at one level.
      detailsGroupDescription: 'Identity and cluster membership',
      hotelGroupDescription: 'The property this business unit operates',
      companyGroupDescription: 'The legal entity that invoices for it',
      taxGroupDescription: 'Registration numbers used on documents',
      dateAndTimeGroupDescription: 'How dates and times are displayed',
      maxUsersLabel: 'Max users',
      customerTitle: 'Customer (AR)',
      customerDescription: 'The accounting customer this business unit is billed under.',
      customerNone: 'No customer',
      customerAssign: 'Assign customer',
      customerChange: 'Change',
      customerRemove: 'Remove',
      customerPickerLabel: 'Customer',
      customerApply: 'Apply',
      customerCancel: 'Cancel',
      customerLinkedToast: 'Linked to customer {{customer}}',
      customerUnlinkedToast: 'Customer removed',
      customerMoveTitle: 'Move to another customer',
      customerMoveDescription: 'This business unit is linked to {{from}}. It will be unlinked from it and linked to {{to}}.',
      customerRemoveTitle: 'Remove customer',
      customerRemoveDescription: 'Unlink this business unit from {{customer}}? The customer itself is not changed.',
      customerMovePartial: 'Unlinked from {{from}}, but linking to the new customer failed. The business unit now has no customer.',
      // One/Many pair for the "From N active license(s) · change these in the Users tab" hint
      // under the read-only Max users value — an English-only plural the source built with a
      // ternary (`activeLicenseCount === 1 ? 'license' : 'licenses'`), same hazard class as
      // BuSummary.tsx's acrossClustersOne/Many above (Task 2).
      maxUsersFromLicenseOne: 'From {{count}} active license · change these in the Users tab',
      maxUsersFromLicenseMany: 'From {{count}} active licenses · change these in the Users tab',
      // The AddressBlock.tsx-style field labels named in the Task 1 intro comment above —
      // promotion signals vs pages.clusterAdmin.*Label (2 files / 2 slices each).
      hotelNameLabel: 'Hotel name',
      addressLine1Label: 'Address line 1',
      addressLine2Label: 'Address line 2',
      subDistrictLabel: 'Sub-district',
      districtLabel: 'District',
      cityLabel: 'City',
      provinceLabel: 'Province',
      postalCodeLabel: 'Postal code',
      countryLabel: 'Country',
      latitudeLabel: 'Latitude',
      longitudeLabel: 'Longitude',
      phoneLabel: 'Phone',
      // Promotion signal vs pages.clusterAdmin.copyFromHotelAddress (2 files / 2 slices).
      copyFromHotelAddress: 'Copy from hotel address',
      // The company_* mirror of the fields above has no sibling anywhere in the catalog:
      // ClusterBuDocument.tsx reuses its own bare phoneLabel/common.field.email for BOTH
      // hotel_tel/company_tel and hotel_email/company_email (see ClusterBuDocument.tsx:
      // 181-182) rather than carrying a "Company X" variant — this file's design genuinely
      // differs. Fresh keys, fresh Thai.
      companyPhoneLabel: 'Company phone',
      companyEmailLabel: 'Company email',
      companyAddressLine1Label: 'Company address line 1',
      companyAddressLine2Label: 'Company address line 2',
      companySubDistrictLabel: 'Company sub-district',
      companyDistrictLabel: 'Company district',
      companyCityLabel: 'Company city',
      companyProvinceLabel: 'Company province',
      companyPostalCodeLabel: 'Company postal code',
      companyCountryLabel: 'Company country',
      companyLatitudeLabel: 'Company latitude',
      companyLongitudeLabel: 'Company longitude',
      taxGroup: 'Tax',
      // Promotion signal vs pages.clusterAdmin.taxIdLabel/branchLabel (2 files / 2 slices
      // each).
      taxIdLabel: 'Tax ID',
      branchLabel: 'Branch',
      dateAndTimeGroup: 'Date & time',
      // The six regional-format labels named in the Task 1 intro comment above — promotion
      // signals vs pages.clusterAdmin.timezone/dateFormat/dateTimeFormat/timeFormat/
      // longTimeFormat/shortTimeFormat (2 files / 2 slices each).
      timezoneLabel: 'Timezone',
      dateFormatLabel: 'Date format',
      dateTimeFormatLabel: 'Date-time format',
      timeFormatLabel: 'Time format',
      longTimeFormatLabel: 'Long time format',
      shortTimeFormatLabel: 'Short time format',

      // --- Task 3: HeroName.tsx ---
      // Shared beyond this slice: src/pages/clusterAdmin/businessUnitForm/BuPropertyPlate.tsx
      // (slice 4) renders this same component and passes neither `label` nor `emptyText`, so
      // it inherits these defaults too — matching the doc comment already on HeroName.tsx
      // ("They default to the business unit strings so this file's original call sites read
      // exactly as before").
      heroNameLabel: 'Business unit name',
      heroNameEmptyText: '(unnamed business unit)',

      // --- Task 3: InlineField.tsx ---
      // The read-mode/select-prompt/edit-placeholder text every InlineField falls back to
      // when its caller passes no explicit `placeholder`. Byte-identical shape to
      // src/pages/clusterEdit/PlateField.tsx:63's own `Set ${label.toLowerCase()}…` — but that
      // file has no `useI18n` import and isn't otherwise in the catalog, so there is nothing
      // to promote from; fresh key. InlineField.tsx is imported outside this slice too
      // (src/pages/clusterEdit/sections/DetailsSection.tsx directly, and
      // src/pages/clusterAdmin/businessUnitForm/ClusterBuDocument.tsx via shared.tsx's
      // re-export) — this key's English value must stay byte-identical to the old literal so
      // those cross-slice call sites render unchanged.
      setFieldPlaceholder: 'Set {{field}}…',

      // --- Task 3: BusinessUnitEdit.tsx ---
      generalTab: 'General',
      locationTab: 'Location',
      formatsTab: 'Formats',
      technicalTab: 'Technical',
      // แท็บที่แยกออกมาจาก Users — ที่นั่งกับรายชื่อผู้ใช้เป็นคนละเรื่อง
      licensesTab: 'Licenses',
      notesTab: 'Notes',
      createSubtitle: 'Create a new business unit',
      // Shown in the sticky action bar on the create route in place of 'No changes', which
      // described a record that does not exist yet. The three required fields sit in two
      // different places (name is the <h1>, code and cluster are in the Details group), so
      // the bar is the one spot that can name all of them at once.
      stillNeeded: 'Still needed: {{fields}}',
      editSubtitle: 'Business unit details',
      // Prefix-concatenation, matching this object's own loadFailedPrefix (Task 2) — the
      // validateRequired() error banner appends Object.values(active).join(', ') after this.
      // NOT byte-identical to pages.clusterAdmin.fixHighlightedFields ('Please fix the
      // highlighted fields', no colon, used as a toast title with a separate description) —
      // different composition, so no reuse/promotion here despite the similar wording.
      fixHighlightedFieldsPrefix: 'Please fix the highlighted fields: ',
      clusterLicenseLimitReached: 'Cannot create business unit: cluster has reached its license limit ({{used}}/{{cap}})',
      createButton: 'Create Business Unit',
      repointTitle: 'Repoint this business unit?',
      repointDescription: 'This business unit will read and write {{schema}} in the selected database pool. Data in the previous location stays where it is and will no longer be reachable from this screen.',
      noSchemaFallback: '(no schema)',
      repointButton: 'Repoint',
      // Promotion signal vs pages.clusterAdmin.copiedHotelAddressToCompany (2 files / 2
      // slices).
      copiedHotelAddressToCompany: 'Copied hotel address to company address',
      // Final-review fix (Important 1, bu-auto-code): the backend now rejects a create/update
      // that would leave two business units with the same name in one cluster (409
      // BUSINESS_UNIT_ALREADY_EXISTS, message "Business unit already exists" — doesn't name a
      // field). doSave()'s catch routes that specific 409 onto fieldErrors.name and reuses this
      // string for the banner, instead of the raw backend sentence, so the fix reads as
      // actionable rather than a bare fact.
      duplicateNameError: 'A business unit with this name already exists in this cluster.',
      aliasTakenError: 'Another business unit in this cluster already uses this alias',

      // --- Task 4: BusinessUnitBrandingCard.tsx ---
      brandingDescription: 'Logo and avatar shown across Carmen Blue',
      // Promotion signal vs pages.clusterAdmin.logoLabel (2 files / 2 slices) — same
      // BrandingImageUpload label, same shape as ClusterBuDocument.tsx's call site.
      logoLabel: 'Logo',

      // --- Task 4: BusinessUnitLicensesCard.tsx ---
      userLicensesTitle: 'User licenses',
      // One/Many pair for the "{{seats}} seats from {{count}} active license(s)" ternary
      // (`activeCount === 1 ? 'license' : 'licenses'`) — the seat count itself is always
      // rendered plural in the source ("seats", never "seat"), so only the license-count axis
      // needs a pair here, unlike pages.licenses' own two-axis seatFromLicense{One,Many}
      // {One,Many} template family. Renamed the params to match that family's own
      // (count/activeCount) so the English is byte-identical to its ManyOne/ManyMany members —
      // a promotion signal, but only 2 files / 2 slices (this file + licenses/sections/
      // SeatSection.tsx), below the promote bar. Thai copied verbatim from
      // pages.licenses.seatFromLicenseManyOne/ManyMany (identical Thai across all four
      // variants there, since Thai doesn't inflect for number).
      activeLicenseCountOne: '{{count}} active license',
      activeLicenseCountMany: '{{count}} active licenses',
      seatsFromActiveLicenseOne: '{{count}} seats from {{activeCount}} active license',
      seatsFromActiveLicenseMany: '{{count}} seats from {{activeCount}} active licenses',
      // NOT the same sentence as pages.businessUnits.clusterSeatsUsed below
      // (BusinessUnitUsersCard.tsx) — different word order and this one carries a
      // "Cluster pool:" label prefix the other doesn't. Task 1 flagged the two as a
      // near-duplicate pair to decide on deliberately; kept as two keys, see the comment at
      // clusterSeatsUsed for the full reasoning.
      licStripSeats: 'User seats',
      licStripSeatUnit: 'seats',
      licStripInterfaces: 'Interfaces',
      licStripOfTotalInForce: 'of {{total}} in force',
      licStripNoneIssued: 'None issued',
      licStripNoneInForce: 'Nothing in force',
      licStripEnds: 'Ends {{date}}',
      licStripPoolUnit: 'used in cluster pool',
      licStripThisBuSeats: 'This BU: {{count}} seats',
      licStripWithinQuota: 'Within quota',
      licStripNearlyFull: 'Nearly full',
      licStripOverQuota: 'Over quota',
      seatsManagedInLicenseCenter: 'Seats are managed in the License Center.',
      // --- BusinessUnitLicensesCard.tsx: per-BU subscription list ---
      noSubscriptions: 'No subscription has been issued for this business unit',
      subscriptionsLoadFailed: 'Could not load subscriptions',
      openSubscription: 'Open subscription {{number}}',
      openInterfaceLicense: 'Open interface license {{number}}',
      subscriptionRowOne: '{{count}} feature',
      subscriptionRowMany: '{{count}} features',

      // --- Task B3: BusinessUnitInterfaceLicensesCard.tsx ---
      // "license" spelt American here to match every neighbouring key in this file
      // (userLicensesTitle, seatsFromActiveLicense*) even though the spec text says "licence".
      interfaceLicensesTitle: 'Interface licenses',
      interfaceInForceCount: '{{count}} of {{total}} licenses in force',
      interfaceCapped: 'Capped by contract',
      // {{state}} is a translated common.status.* label for InterfaceLicense.contract_state.
      interfaceCappedHint: 'Some licenses are still within their dates, but the main contract is {{state}} — interfaces stay off until it is renewed',
      noInterfaceLicenses: 'No interface license has been issued for this business unit',

      // --- Task 4: BusinessUnitUsersCard.tsx ---
      // Toolbar line above the roster, shown only when count > 0 — the total already sits on
      // the People/Users tab, so the card states only the exception.
      inactiveCount: '{{count}} inactive',
      // NOT the same sentence as pages.businessUnits.clusterPoolSeatsUsed above
      // (BusinessUnitLicensesCard.tsx): that one reads "Cluster pool: {{used}} / {{cap}}
      // seats used" (label prefix, "seats used" last); this one reads "{{used}} / {{cap}}
      // cluster seats used" (no prefix, "cluster seats used" as one trailing phrase).
      // Different sentences, not a casing/whitespace slip — two files in this slice describe
      // the same cluster-wide seat pool with genuinely different wording, so this stays split
      // into two keys rather than being silently normalised into one.
      clusterSeatsUsed: '{{used}} / {{cap}} cluster seats used',
      // The leading "· " bullet stays a literal separator in the JSX (only rendered when
      // `over` is true), matching the established "joined with a literal ' · ' in code, not
      // composed into one template" convention (see pages.clusterAdmin's buNote comment) —
      // this key holds only the text that follows the bullet.
      deactivateMoreHint: 'deactivate {{count}} more who belong to no other BU in this cluster',
      noUsersAssignedYet: 'No users assigned yet.',
      // Seat consequence shown at the moment of decision (Edit dialog when switching to
      // Inactive, Remove confirmation) instead of a "Shared" badge on every row — in a real BU
      // nearly every member is shared, so the per-row badge was noise. Only rendered when the
      // backend sent frees_seat for an active row.
      seatNotFreedHint: 'Still active in another business unit in this cluster, so this frees no cluster seat.',
      seatFreedHint: 'This frees one cluster seat.',
      buStatusLabel: 'BU Status',
      // "Edit" aria-label template for the per-row icon button, with the `entity.user.lower`
      // ('user') fallback when the row has neither a username nor an email. No sibling
      // anywhere in the catalog (fresh key). The matching "Remove" aria-label uses
      // common.action.removeAria instead — it was byte-identical to this file's own
      // removeUserAria and to pages.users.removeBuAria across 4 files / 3 slices, above the
      // promote bar, so it was promoted (moved, not copied) rather than kept page-local.
      editUserAria: 'Edit {{name}}',
      editUserInBuTitle: 'Edit User in Business Unit',
      // Bare "Save" — distinct from common.action.saveChanges ('Save Changes'), a different
      // (longer) button label used by every Edit page's own primary save action; this dialog's
      // Save button is scoped to just the BU-membership edit, not the whole page.
      saveButton: 'Save',
      removeUserTitle: 'Remove User',
      // Mirror-image template of pages.users.removeBuConfirm ('Are you sure you want to
      // remove "{{name}}" from this user?', removing a BU from a user) — this one removes a
      // USER from a BU, so the trailing noun differs ("this business unit" vs "this user").
      // Not byte-identical, so not a promotion candidate; own key, own Thai.
      removeUserConfirm: 'Are you sure you want to remove "{{name}}" from this business unit?',
      // English fallback when the user being removed has no name/username/email — mirrors
      // pages.users.thisBusinessUnit ('this business unit'), the same fallback shape for the
      // opposite direction. Not byte-identical (different noun), so own key, own Thai.
      thisUser: 'this user',
      addUserToBuTitle: 'Add User to Business Unit',
      selectUserFromClusterDesc: 'Select a user from this cluster to add',
      searchClusterUsersPlaceholder: 'Search cluster users...',
      loadingClusterUsers: 'Loading cluster users...',
      allClusterUsersAdded: 'All cluster users are already in this business unit.',
      noUsersInCluster: 'No users in this cluster.',
      availableOfTotalClusterUsers: '{{available}} available of {{total}} cluster users',

      // --- Task 4: useBusinessUnitUsers.ts ---
      // Six CRUD toast strings. None clears even the below-bar 2-file threshold against a
      // byte-identical sibling: pages.users.buRemoved/buRemoveFailed/buAssigned/
      // buAssignFailed exist for the mirror-image action (removing/adding a BU on a user
      // record) but use different verbs ("assigned" vs "added") and omit the "from/to
      // business unit" phrase this hook's messages carry — not byte matches, so fresh keys.
      userRemovedFromBu: 'User removed from business unit',
      removeUserFailed: 'Failed to remove user',
      userRoleUpdated: 'User role updated successfully',
      updateUserFailed: 'Failed to update user',
      userAddedToBu: 'User added to business unit',
      addUserFailed: 'Failed to add user',

      // --- Task 4: ConfigurationSection.tsx ---
      attachmentPolicyTitle: 'Comment attachments',
      attachmentPolicyDescription: 'File types and max size users of this business unit can attach to comments.',
      attachmentTypesLabel: 'Allowed file types',
      attachmentMaxSizeLabel: 'Max size per file (MB)',
      attachmentDefaultHint: 'Not set — using the default: images and PDF, up to 10 MB',
      attachmentReset: 'Reset to default',
      attachmentTypesRequired: 'Select at least one file type',
      attachmentMaxSizeRange: 'Must be a whole number from 1 to 25',
      attachmentMacroWarning: 'Excel and Word files may contain macros and are not virus-scanned.',
      attachmentTypeImage: 'Images (JPG, PNG, WEBP, GIF)',
      attachmentTypePdf: 'PDF',
      attachmentTypeExcel: 'Excel (XLSX, XLS)',
      attachmentTypeWord: 'Word (DOCX, DOC)',
      attachmentTypeCsv: 'CSV',
      attachmentTypeText: 'Text (TXT)',
      configDescription: 'Key-value configuration entries',
      // Bare "Key"/"Label"/"Value" field labels, reused as-is for the read-only table's
      // column headers too (same word, same job, one key each). Composed with
      // common.field.required ('{{label}} *') for the two required edit-mode Labels, the
      // same way UserEdit.tsx/LicensePurchaseForm.tsx already compose that template.
      configKeyLabel: 'Key',
      configLabelField: 'Label',
      configDataTypeLabel: 'Data Type',
      configValueLabel: 'Value',
      configKeyPlaceholder: 'Config key',
      configLabelPlaceholder: 'Config label',
      configValuePlaceholder: 'Config value',
      configSelectType: 'Select type',
      // The six <option> datatype names are schema/programming-language type vocabulary, not
      // prose — the same register as common.option.fifo (an acronym left untranslated). Kept
      // identical in both languages for internal consistency of the one list (translating
      // "Number"/"Boolean" while leaving "Enum"/"JSON" as acronyms would split one dropdown's
      // options across two conventions).
      datatypeString: 'String',
      datatypeNumber: 'Number',
      datatypeBoolean: 'Boolean',
      datatypeDate: 'Date',
      datatypeEnum: 'Enum',
      datatypeJson: 'JSON',
      addConfigEntry: 'Add Config Entry',
      noConfigEntries: 'No configuration entries.',

      // --- Task 4: CalculationSettingsSection.tsx ---
      // Sentence case, and the field label drops the internal column name ("… ID"): the
      // control shows "THB - Thai baht", not an id. Every label in this page's document
      // grammar (Code, Alias, Max users, Long time format) is sentence case — the Title Case
      // here was the visible seam between that grammar and the older card sections.
      calculationSettingsTitle: 'Calculation settings',
      calculationSettingsDescription: 'Calculation method and currency configuration',
      loadingCurrencies: 'Loading currencies…',
      calculationMethodLabel: 'Calculation method',
      selectMethodOption: 'Select method',
      defaultCurrencyIdLabel: 'Default currency',
      selectCurrencyOption: 'Select currency',
      // The fallback text-input's placeholder (shown only when the currency catalog fetch
      // failed) — a lowercase "currency" in the source, NOT byte-identical to
      // defaultCurrencyIdLabel above ("Currency", Title Case), so it gets its own key rather
      // than reusing that one.
      defaultCurrencyIdPlaceholder: 'Default currency ID',
      symbolLabel: 'Symbol',
      decimalPlacesLabel: 'Decimal places',
      // Shared with DatabaseConnectionSection.tsx's own pool-name " (inactive)" suffix —
      // byte-identical leading-space suffix, same file group (this task), same meaning; one
      // key for both call sites rather than two copies.
      inactiveSuffix: ' (inactive)',

      // --- Task 4: DatabaseConnectionSection.tsx ---
      loadingPoolsText: 'Loading pools…',
      notSetOption: '— Not set —',
      // "Schema" is a database-technical term, same register as common.label.databasePool
      // ('Database Pool', left untranslated in Thai) — kept identical in both languages.
      // Byte-duplicates common.validation.schema ('Schema', line ~473) — that is
      // deliberate, not an oversight: same split as common.field.startDate /
      // common.validation.startDate above (see the comment there). This is the form LABEL
      // register (Title Case, used as a form label / column header); common.validation.schema
      // is the default field NAME substituted into a validation message when no `label` is
      // passed. Different job, same English word, kept as two keys rather than merged.
      schemaLabel: 'Schema',
      // Format-example placeholder, not prose — identical value in both languages, same
      // rationale as pages.clusterAdmin.emailPlaceholder ('name@example.com').
      schemaPlaceholder: 'cbr_prod',
      generateSchema: 'Generate',
      databaseConnectionTitle: 'Database Connection',
      databaseConnectionDescription: 'Shared database pool and schema',
      databasePoolPermissionRequired: 'Changing the database pool requires a Backstage-level permission.',

      // --- Task 4: NumberFormatsSection.tsx ---
      numberFormatsTitle: 'Number formats',
      numberFormatsDescription: 'Numeric display format configuration',
      amountFormatLabel: 'Amount format',
      quantityFormatLabel: 'Quantity format',
      recipeFormatLabel: 'Recipe format',
      // Live preview beside each JSON blob (2026-08-31). `sample` is the number the format
      // is applied to, so the caption and the rendered value always agree.
      formatPreviewSample: '{{sample}} shows as',
      formatPreviewEmpty: 'Not set — the tenant default applies.',
      formatPreviewInvalidJson: "Not valid JSON — this won't apply.",
      formatPreviewInvalidOptions: "Valid JSON, but not a usable format — this won't apply.",
    },
    tenantMigration: {
      startingDeploy: 'Starting deploy…',
      disabledOrSuperAdmin: 'Migrations are disabled, or you lack the tenant migration permission.',
      alreadyRunning: 'A migration is already running. Try again shortly.',
      seedDisabledOrSuperAdmin: 'Seeding is disabled, or you lack the tenant seed permission.',
      deployingAll: 'Deploying all tenants…',
      // TenantMigrationManagement
      title: 'Tenant migrations',
      subtitle: 'Check which tenant databases are behind on schema migrations, and roll them out.',
      alreadyUpToDate: 'Already up to date.',
      upToDate: 'up to date',
      deployCompleted: 'Deploy completed.',
      loadBuFailed: 'Failed to load business units: {{detail}}',
      columnPending: 'Pending',
      columnSchema: 'Schema',
      columnPool: 'pool: {{name}}',
      columnPoolCsv: 'Database Pool',
      columnLastChecked: 'Last Checked',
      statusNotChecked: 'Not checked',
      checkAll: 'Check all',
      checking: 'Checking...',
      deployAll: 'Deploy all',
      deployBehind: 'Deploy {{count}} behind',
      nothingToDeploy: 'Every tenant is in sync — nothing to deploy.',
      deployUncheckedHint: 'Not checked yet. Run Check all first to see what this would touch.',
      searchPlaceholder: 'Search business units...',
      emptyTitle: 'No business units',
      emptyDescription: 'Create a business unit first to manage its tenant migrations.',
      goToBusinessUnits: 'Go to Business Units',
      applyTitle: 'Apply tenant migrations',
      applyDescription: 'Apply {{count}} pending migration(s) to {{name}} ({{code}})? This applies schema changes to the tenant database and cannot be undone.',
      applyAction: 'Apply migrations',
      deployAllTitle: 'Deploy migrations to all BUs',
      deployAllDescription: 'Apply all pending migrations to every business unit ({{count}} total)? This applies schema changes to every tenant database and cannot be undone.',
      check: 'Check',
      apply: 'Apply',
      tenantsInSync: 'tenants in sync',
      syncChartAria: '{{synced}} in sync, {{behind}} behind, {{errored}} errored',
      notCheckedYetAria: 'Not checked yet',
      inSync: 'In sync',
      viewsBehind: '{{count}} views behind',
      viewsInSync: 'Views in sync',
      viewsError: 'Views: {{message}}',
      applyViews: 'Apply dashboard views',
      viewsApplied: 'Applied {{count}} dashboard view migration(s) to {{code}}.',
      viewsUpToDate: 'Dashboard views of {{code}} are already up to date.',
      viewsFailed: '{{code}} dashboard views failed: {{message}}',
      behind: 'Behind',
      errored: 'Error',
      pendingMigration: 'pending migration',
      pendingMigrations: 'pending migrations',
      // ประโยคเดียวที่มี <span> เน้นชื่อปุ่มตรงกลาง — แยกสามท่อนไว้รักษาโครงสร้าง
      notCheckedYet1: 'Not checked yet. Run',
      notCheckedYetAction: 'Check all',
      notCheckedYet2: 'to see which tenants are behind.',
      // ── Resolve a stuck migration (per BU) ──
      resolve: 'Resolve',
      resolveTitle: 'Resolve a stuck migration',
      resolveFor: '{{name}} ({{code}})',
      resolveDescription: 'Marks a row in this tenant database\u2019s _prisma_migrations as applied or rolled back WITHOUT running its SQL. Use it when a failed migration blocks every later one. Choosing wrong records a migration that never ran as if it had.',
      migrationNameLabel: 'Migration name',
      migrationNamePlaceholder: '20260612000000_add_doc_version',
      migrationNameInvalid: 'Invalid format \u2014 expected a migration folder name, e.g. 20260612000000_add_doc_version',
      actionLabel: 'Mark as',
      actionApplied: 'Applied',
      actionRolledBack: 'Rolled back',
      resolveButton: 'Resolve',
      resolveSuccess: 'Resolved {{name}} for {{bu}}',
    },
    aiCredit: {
      cardTitle: 'AI credit',
      facts: 'Month {{month}} · resets on the 1st, Bangkok time',
      monthlyUsed: 'Monthly quota used',
      noMonthlyQuota: 'No monthly quota',
      topupRemaining: 'Top-up remaining',
      topupHint: 'Never expires. Can go negative after a used licence is voided.',
      available: 'Available',
      low: 'Low balance',
      pending: '{{count}} credits held by scans in progress',
      issueTopup: 'Issue top-up',
      adjust: 'Adjust',
      licensesTitle: 'Top-up licences',
      noLicenses: 'No top-up licences yet',
      colLicense: 'Licence',
      colCredits: 'Credits',
      colReference: 'Reference',
      colIssued: 'Issued',
      colStatus: 'Status',
      statusActive: 'Active',
      statusVoided: 'Voided',
      void: 'Void',
      voidTitle: 'Void {{number}}?',
      voidDescription: 'This takes {{credits}} credits back out of the top-up pool. If they were already used, the pool goes negative.',
      voidConfirm: 'Void licence',
      voided: '{{number}} voided',
      issueTitle: 'Issue AI credit top-up',
      issueDescription: 'Adds credits that never expire. Each licence adds to the pool.',
      creditsLabel: 'Credits (pages)',
      creditsError: 'Enter a whole number of at least 1',
      referenceLabel: 'Reference no.',
      noteLabel: 'Note',
      issue: 'Issue',
      issued: '{{number}} issued',
      adjustTitle: 'Adjust top-up pool',
      adjustDescription: 'Adds or removes credits on the top-up pool. It never changes the monthly quota.',
      adjustCreditsLabel: 'Credits (+ or -)',
      adjustCreditsError: 'Enter a whole number other than 0',
      reasonLabel: 'Reason',
      reasonRequired: 'A reason is required (up to 500 characters)',
      adjustSave: 'Record adjustment',
      adjusted: 'Adjustment recorded',
      ledgerTitle: 'Ledger',
      noLedger: 'No ledger entries match',
      colDate: 'Date',
      colType: 'Type',
      colPool: 'Pool',
      colFeature: 'Feature',
      colAmount: 'Credits',
      colMonth: 'Month',
      colDetail: 'Detail',
      allTypes: 'All types',
      allFeatures: 'All features',
      filterType: 'Type',
      filterFeature: 'Feature',
      filterMonth: 'Month',
      clearFilters: 'Clear filters',
      type: {
        debit: 'Usage',
        topup: 'Top-up',
        topup_void: 'Top-up voided',
        adjust: 'Adjustment',
      },
      pool: {
        monthly: 'Monthly',
        topup: 'Top-up',
      },
      feature: {
        ocr_grn_po_match: 'OCR: GRN / PO match',
        ocr_ap_invoice: 'OCR: AP invoice',
        ocr_payment_reconcile: 'OCR: payment reconcile',
      },
      exportCsv: 'Export CSV',
      exportTruncated: 'Exported the first {{count}} rows only. Narrow the filters to export the rest.',
      fleetColBu: 'Business unit',
      fleetColMonthly: 'Monthly used / quota',
      fleetColBuCode: 'BU code',
      csvMonthlyUsed: 'Monthly used',
      csvMonthlyQuota: 'Monthly quota',
      fleetColTopup: 'Top-up remaining',
      fleetColAvailable: 'Available',
      fleetNone: 'No business units have AI credit yet',
      exported: 'Exported {{count}} rows',
      configSection: 'AI credit',
      configTitle: 'AI credit alerts',
      configDesc: 'When a business unit\'s available AI credit falls to or below this number, its card shows a low-balance warning.',
      configSaved: 'AI credit settings saved',
      lowThreshold: 'Low-balance threshold (credits)',
      lowThresholdHint: 'Whole number from 0 to 1,000,000. Default 100.',
      lowThresholdRange: 'Enter a whole number from 0 to 1,000,000',
    },
    storageQuota: {
      cardTitle: 'Storage quota',
      adminSection: 'Enforcement & maintenance',
      database: 'Database',
      attachment: 'Attachments',
      quotaMin: 'Enter a number of at least 1 GB, or leave blank for the default',
      sourceDefault: 'Default',
      issueLicense: 'Issue storage license',
      replaceLicense: 'Replace storage license',
      exempt: 'Exempt from block',
      exemptHint: 'Never block growth for this business unit, even when enforcement is on.',
      exemptBadge: 'Exempt',
      note: 'Internal note',
      measureNow: 'Measure now',
      measuring: 'Measuring...',
      measured: 'Measured',
      measuredWithFailure: 'Measurement finished but part of it failed; the previous figure is kept for that item',
      saved: 'Storage quota saved',
      notMeasured: 'Not measured yet',
      neverMeasured: 'Never',
      measuredAt: 'Measured {{date}}',
      exceededAt: 'Full since {{date}}',
      graceEndsAt: 'Grace ends {{date}}',
      blocking: 'Blocked',
      flagShared: 'Shared schema',
      flagNull: 'No schema',
      flagFailed: 'Measure failed',
      enforceOff: 'Enforcement is off: usage is measured and warned about, but growth is not blocked.',
      listTitle: 'Storage Usage',
      listSubtitle: 'Database and attachment usage of every business unit, fullest first (last stored measurement)',
      listEmpty: 'No business units yet',
      colBu: 'Business unit',
      colStatus: 'Status',
      colMeasured: 'Measured',
      colSource: 'Quota from',
      totalDatabase: 'Total database storage',
      totalAttachment: 'Total attachment storage',
      totalOfAllocated: 'of {{quota}} allocated across {{count}} business units',
      sumAll: 'Business units',
      sumNear: 'Near limit (≥ 80%)',
      sumOver: 'Over quota',
      sumBlocked: 'Blocked',
      sumLicensed: 'On a storage licence',
      measureAll: 'Measure all',
      measuringAll: 'Measuring {{done}}/{{total}}',
      measureAllDone: 'Measured {{total}} BUs',
      measureAllDoneWithFailures: 'Measured {{total}} BUs, {{failed}} failed',
      measureAllAlreadyRunning: 'A measurement run is already active',
      searchPlaceholder: 'Search BU code or name…',
      listNoMatch: 'No business unit matches',
      listNoMatchHint: 'Clear the search or the summary filter to see every business unit.',
      clearFilters: 'Clear filters',
      csvFile: 'storage-usage',
      csvUsedBytes: '{{kind}} used (bytes)',
      csvQuotaBytes: '{{kind}} quota (bytes)',
      csvPct: '{{kind}} %',
      configSection: 'Storage quota',
      configTitle: 'Storage quota policy',
      configDesc: 'Default per-business-unit quotas, the grace period, and who is emailed when usage nears the limit.',
      configSaved: 'Storage quota policy saved',
      defaultDbQuota: 'Default database quota (GB)',
      defaultFileQuota: 'Default attachment quota (GB)',
      teamEmails: 'Team emails',
      teamEmailsHint: 'Carmen team members who receive warning and block emails. Separate with commas.',
      noTeamEmails: 'None',
      emailInvalid: 'Enter valid email addresses',
      graceDays: 'Grace period',
      graceDaysRange: 'Enter a whole number from 0 to 365',
      daysValue: '{{count}} days',
      enforce: 'Enforcement',
      enforceOn: 'On',
      enforceOffBadge: 'Off',
      enforceCheckbox: 'Block growth of full business units after the grace period',
      enforceHint: 'When off, usage is still measured and the team is warned, but nothing is blocked and no grace clock starts.',
      confirmEnforceTitle: 'Turn on storage enforcement?',
      confirmEnforceDescription: 'Business units that are full will start their grace period at the next measurement, then be blocked from creating records and uploading files.',
      confirmEnforceAction: 'Turn on',
      reclaimAction: 'Reclaim space',
      reclaimConfirmTitle: 'Reclaim database space?',
      reclaimConfirmDescription: 'VACUUM FULL locks this business unit\'s tables while it runs, so its users cannot work for a while, and it needs free disk space equal to the largest table. Run it outside working hours.',
      reclaimConfirmAction: 'Start reclaim',
      reclaimStarted: 'Reclaim started',
      reclaimTitle: 'Reclaim space (VACUUM FULL)',
      reclaimQueued: 'Queued',
      reclaimRunning: 'Running',
      reclaimDone: 'Done',
      reclaimFailed: 'Failed',
      reclaimBefore: 'Before',
      reclaimAfter: 'After',
      reclaimStartedAt: 'Started {{date}}',
      reclaimFinishedAt: 'Finished {{date}}',
      reclaimDoneToast: 'Reclaim finished; usage re-measured',
      reclaimFailedToast: 'Reclaim failed',
      reclaimSkipped: 'Skipped (locked or timed out): {{tables}}',
    },
    // ── slice 9b: Database Pools ──
    databasePools: {
      filterDescription: 'Filter database pools by status',
      loading: 'Loading database pools...',
      title: 'Database Pools',
      subtitle: 'Manage shared database connection profiles',
      addPool: 'Add Pool',
      searchPlaceholder: 'Search database pools...',
      loadFailed: 'Failed to load database pools: {{detail}}',
      // The list collapses host/port/database/username into one address; these four stay
      // because the CSV still exports them as separate columns.
      columnHost: 'Host',
      columnPort: 'Port',
      columnDatabase: 'Database',
      columnNote: 'Note',
      columnConnection: 'Connection',
      copyDsn: 'Copy connection string',
      dsnCopied: 'Connection string copied',
      dsnCopyFailed: 'Could not copy. Select the address and copy it manually.',
      actionsAria: 'Actions',
      emptyTitle: 'No database pools yet',
      emptyDescription: 'Get started by creating your first shared database connection profile.',
      loadingAria: 'Loading database pools',
      deleteTitle: 'Delete Database Pool',
      // Names the 409 DATABASE_POOL_IN_USE rule up front. It used to surface only after the
      // user pressed Delete, which reads as a failure rather than as the rule it is.
      deleteDescription: 'Delete this database pool? This cannot be undone. A pool that any business unit still points at cannot be deleted — the attempt will name them.',
      // ── DatabasePoolEdit ──
      loadFailedOne: 'Failed to load database pool: {{detail}}',
      loadingOneAria: 'Loading database pool',
      singularTitle: 'Database Pool',
      notFoundTitle: 'Database pool not found',
      notFoundDescription: "This database pool doesn't exist, or it may have been deleted. Check the link, or pick one from the list.",
      portPlaceholder: '5432',
      backToList: 'Back to database pools',
      newTitle: 'New Database Pool',
      newSubtitle: 'Create a shared database connection profile',
      namePlaceholder: 'tenant-primary',
      descriptionPlaceholder: 'Optional description',
      hostPlaceholder: 'tenant-db.internal',
      databasePlaceholder: 'carmen_tenant',
      usernamePlaceholder: 'app_user',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter a password',
      hidePassword: 'Hide password',
      revealPassword: 'Reveal password',
      passwordKeepHint: 'Leave blank to keep the current password.',
      passwordStoredHidden: 'Stored, hidden',
      notePlaceholder: 'Optional note',
      portInvalid: 'Port must be a number between 1 and 65535',
      hostRequired: 'Host is required',
      databaseRequired: 'Database is required',
      usernameRequired: 'Username is required',
      passwordRequired: 'Password is required',
      createdToast: 'Database pool created',
      savedToast: 'Changes saved',
      createPool: 'Create Pool',
    },
    // ── slice 8: Applications ──
    applications: {
      noEndpointsGranted: 'No endpoints granted.',
      title: 'Application Management',
      subtitle: 'Manage applications and their API access',
      addApplication: 'Add Application',
      searchPlaceholder: 'Search applications...',
      filtersDescription: 'Filter applications by status and device',
      device: 'Device',
      allDevices: 'All devices',
      appId: 'App ID',
      copyAppId: 'Copy App ID',
      appIdCopied: 'App ID copied',
      copyFailed: 'Could not copy App ID',
      columnAccess: 'Access',
      allApis: 'All APIs',
      // {{count}} คือจำนวน api_name ที่แอปนี้เข้าถึงได้ — พหูพจน์อังกฤษไม่ผันตรงนี้ (APIs เสมอ)
      nApis: '{{count}} APIs',
      emptyTitle: 'No applications yet',
      emptyDescription: 'Get started by creating your first application.',
      loadingAria: 'Loading applications',
      loadingText: 'Loading applications...',
      loadFailed: 'Failed to load applications: {{detail}}',
      deleteTitle: 'Delete Application',
      deleteDescription: 'Are you sure you want to delete this application? This action cannot be undone.',
      // ApplicationRegistrySummary
      registry: 'Registry',
      registrySummaryStale: "Couldn't load the registry summary.",
      apiAccessScope: 'API access scope',
      fullAccess: 'Full access',
      scoped: 'Scoped',
      scopeChartAria: '{{full}} full access, {{scoped}} scoped',
      statusChartAria: '{{running}} running, {{maintenance}} in maintenance, {{readOnly}} read-only, {{disabled}} disabled',
      secretUnenforced: 'Not required',
      secretNone: 'No secret',
      secretChartAria: '{{enforced}} enforced, {{unenforced}} hold a secret that is not required, {{none}} without a secret',
      // ApplicationIdentityHero.accessSummary — เดิมปั้นพหูพจน์ตอนรันจากสองตัวเลข
      fullAccessEndpoints: 'Full access to every endpoint',
      noEndpointsYet: 'No endpoints granted yet',
      endpointSpread: '{{endpoints}} endpoint across {{modules}} module',
      endpointSpreadPP: '{{endpoints}} endpoints across {{modules}} modules',
      endpointSpreadPS: '{{endpoints}} endpoints across {{modules}} module',
      endpointSpreadSP: '{{endpoints}} endpoint across {{modules}} modules',
      // ApplicationReachCell — เศษส่วนเทียบ catalog แทน badge ที่อ่านเทียบกันไม่ได้
      reachAria: '{{name}}: {{count}} of {{total}} endpoints',
      reachFullAria: '{{name}}: full access to all {{total}} endpoints',
      reachUnanchoredAria: '{{name}}: {{count}} {{count#endpoint|endpoints}}',
      reachFullUnanchoredAria: '{{name}}: full access to every endpoint',
      nModules: '{{count}} module',
      nModulesPlural: '{{count}} modules',
      unnamedApplication: '(unnamed application)',
      applicationsLower: 'applications',
      devices: 'Devices',
      activeCount: '{{count}} active',
      inactiveCount: '{{count}} inactive',
      // ── ApplicationEdit ──
      loadFailedOne: 'Failed to load application: {{detail}}',
      saveFailed: 'Failed to save application: {{detail}}',
      loadingOneAria: 'Loading application',
      singularTitle: 'Application',
      notFoundTitle: 'Application not found',
      notFoundDescription: "This application doesn't exist, or it may have been deleted. Check the link, or pick one from the application list.",
      backToList: 'Back to applications',
      newSubtitle: 'Create a new application',
      apiAccess: 'API access',
      apiAccessDescription: 'Which endpoints this app may call.',
      allowAllLabel: 'Full access to every API',
      allowAllNote: 'The app can call every endpoint. Turn off to grant specific endpoints only.',
      allowAllWarning: 'This app is not restricted to specific endpoints. It can call every API in Carmen Blue.',
      catalogFetchFailed: "Couldn't load the API catalog.",
      apiNamesPlaceholder: 'Type an api_name and press Enter',
      filterPlaceholder: 'Filter by module or api_name...',
      filterAria: 'Filter API names',
      clearFilter: 'Clear filter',
      catalogLoading: 'Loading catalog…',
      catalogEmpty: 'No API endpoints are defined in the catalog yet.',
      noApiNamesMatching: 'No API names matching “{{query}}”',
      collapseAll: 'Collapse all',
      expandAll: 'Expand all',
      selectAllModule: 'Select all {{module}}',
      deselectAllModule: 'Deselect all {{module}}',
      moduleNone: 'None',
      moduleAll: 'All',
      settings: 'Settings',
      namePlaceholder: 'Application name',
      // ── ไม้บรรทัดรัศมีร่วมกับหน้ารายการ (utils/apiReach) + การไล่ระดับกริยา (isAuthorityAction) ──
      modulesReach: '{{count}} of {{total}} modules',
      authorityCount: '{{count}} can delete or approve',
      authorityLegend: '{{count}} of these delete records or approve in this app\u2019s name',
      authorityTitle: '{{api}} \u2014 deletes a record or advances a workflow',
      untouchedModules: '{{count}} more module never reached',
      untouchedModulesPlural: '{{count}} more modules never reached',
      untouchedModulesTitle: 'Modules with nothing granted: {{modules}}',
      dormantGrants: 'Still holds {{count}} scoped endpoints underneath \u2014 they take effect again if full access is turned off.',
      selectedOfCatalog: '{{count}} of {{total}} endpoints selected',
      selectedCount: '{{count}} {{count#endpoint|endpoints}} selected',
      staleGrantsTitle: '{{count}} granted {{count#endpoint|endpoints}} {{count#is|are}} no longer in the catalog',
      dormantGrantsPlural: 'Still holds {{count}} scoped endpoints underneath \u2014 they take effect again if full access is turned off.',
      createApplication: 'Create Application',
      // ── Service status (status modes) ──
      status: {
        running: 'Running',
        maintenance: 'Maintenance',
        read_only: 'Read-only',
        disabled: 'Disabled',
      },
      statusHelp: {
        running: 'Every call passes as normal.',
        maintenance: 'Most calls except sign-in are refused (503). The inventory app shows a maintenance screen; other clients show an error. Bypass users keep full access.',
        read_only: 'GET requests pass; every other request is refused (503) \u2014 including some that only read, such as previews and checks. Bypass users keep full access.',
        disabled: 'Most calls are refused (403) \u2014 sign-in and bypass users included. Clients show an error.',
      },
      statusConfirm: {
        running: 'Within about a minute, every caller using this App ID gets normal access back.',
        maintenance: 'Within about a minute, callers not on the bypass list are refused most calls except sign-in (503). The inventory app shows a maintenance screen; other clients show an error.',
        read_only: 'Within about a minute, callers not on the bypass list can only make GET requests \u2014 every other request is refused (503), including some that only read, such as previews and checks.',
        disabled: 'Within about a minute, most calls with this App ID are refused (403) \u2014 sign-in and bypass users included.',
      },
      statusCountLower: {
        running: '{{count}} running',
        maintenance: '{{count}} in maintenance',
        read_only: '{{count}} read-only',
        disabled: '{{count}} disabled',
      },
      serviceStatus: 'Service status',
      serviceStatusDescription: 'What callers using this App ID get. A change takes effect within about a minute.',
      statusCurrent: 'Current',
      statusMessage: 'Message to users',
      statusMessagePlaceholder: 'e.g. Upgrading the database',
      statusUntil: 'Expected back',
      statusUntilHint: 'Shown to users only \u2014 the app does not switch back by itself.',
      statusUntilPast: 'Expected-back time must be in the future',
      statusUntilShort: 'Expected back {{when}}',
      statusUntilPassed: 'The announced time has passed \u2014 the app stays {{status}} until someone switches it back.',
      applyStatus: 'Apply status',
      statusConfirmTitle: 'Switch {{name}} to {{status}}?',
      statusConfirmUpdateTitle: 'Update the {{status}} notice for {{name}}?',
      statusConfirmUpdateBody: 'Access does not change \u2014 only the message and expected-back time users see.',
      statusNoticeUpdated: 'Status notice updated',
      statusChangedByAt: 'Changed by {{name}} \u00b7 {{when}}',
      statusChangedBy: 'Changed by {{name}}',
      statusChangedAt: 'Changed {{when}}',
      statusChanged: 'Status changed to {{status}}',
      statusChangeFailed: 'Could not change status: {{detail}}',
      selfLockNote: 'This page itself uses this App ID. Taking it out of Running would lock this page out, with no way to switch it back.',
      selfLockRefused: 'Refused \u2014 this page uses this App ID, so it cannot leave Running',
      bypassUsers: 'Bypass users',
      bypassUsersDescription: 'Keep full access during Maintenance and Read-only. Has no effect on Disabled.',
      liveControls: 'Live controls',
      liveControlsHint: 'Each section applies with its own button and takes effect right away — not with Save.',
      accessDefinition: 'Access definition',
      accessDefinitionHint: 'Changed with Edit, applied with Save.',
      bypassUsersNone: 'No one \u2014 every user is held to the status',
      bypassUsersPlaceholder: 'Search users by name or email\u2026',
      bypassUsersSave: 'Save bypass list',
      bypassUsersSaved: 'Bypass list saved',
      bypassUsersSaveFailed: 'Could not save bypass list: {{detail}}',
      // ── App secret (x-app-secret) ──
      secret: {
        title: 'App secret',
        description: 'Clients send it as the x-app-secret header.',
        enforced: 'Enforced',
        notEnforced: 'Not enforced',
        heroChip: 'Secret required',
        none: 'No secret yet',
        generate: 'Generate secret',
        generated: 'Secret generated \u2014 copy it into the client now',
        rotated: 'Secret rotated',
        graceUntil: 'The old secret keeps working until {{when}}.',
        maskedAria: 'Secret ending in {{last4}}',
        autoHide: 'Hides again automatically after 30 seconds.',
        reveal: 'Reveal secret',
        hide: 'Hide secret',
        copy: 'Copy secret',
        copied: 'Secret copied',
        rotatedByAt: 'Rotated {{when}} by {{name}}',
        rotatedAt: 'Rotated {{when}}',
        previousValidUntil: 'Previous secret valid until {{when}}',
        requireLabel: 'Require secret',
        requireHintOn: 'Requests without a valid secret are rejected.',
        requireHintOff: 'Requests are accepted with or without the secret.',
        requireHintNoSecret: 'Generate a secret first.',
        requireHintOwnApp: 'This page uses this App ID and its build sends no secret \u2014 requiring one would lock this page out.',
        rotate: 'Rotate secret',
        rotateTitle: 'Rotate the secret for {{name}}?',
        rotateBody: 'A new secret replaces the current one. The current one keeps working for 24 hours.',
        rotateBodyEnforced: 'This app requires its secret. Every client must switch to the new secret within 24 hours, or its requests will be rejected. Rotating again within 24 hours cuts off the secret from two rotations ago immediately.',
        rotateBodyOwn: 'This page itself uses this App ID. After rotating, set REACT_APP_API_APP_SECRET to the new secret and redeploy this site within 24 hours, or it will be locked out.',
        enableTitle: 'Require the secret for {{name}}?',
        enableBody: 'Within about a minute, requests without the secret will be rejected. Make sure every client of this app already sends it.',
        enableConfirm: 'Require secret',
        disableTitle: 'Stop requiring the secret for {{name}}?',
        disableBody: 'Within about a minute, requests are accepted with or without the secret \u2014 anyone who knows the App ID can call the API as this app again.',
        disableConfirm: 'Stop requiring',
        enforcementOn: 'Secret is now required',
        enforcementOff: 'Secret is no longer required',
        generateFailed: 'Could not generate the secret',
        rotateFailed: 'Could not rotate the secret',
        revealFailed: 'Could not reveal the secret',
        enforcementFailed: 'Could not change enforcement',
        missing: 'This app has no secret yet \u2014 generate one first',
        notFound: 'This app has no secret any more \u2014 the page has been refreshed',
        selfLock: 'Refused \u2014 this page uses this App ID and its build does not send a valid secret, so requiring one would lock this page out',
        keyUnavailable: 'The server could not decrypt this app secret (the encryption key may have changed). Rotate it, or ask an operator to check SECRET_ENCRYPTION_KEY.',
      },
    },
    clusters: {
      addUserFailed: 'Failed to add user',
      userAdded: 'User added to cluster',
      title: 'Cluster Management',
      subtitle: 'Manage and configure clusters',
      // active-filter badge for the quota-expiring filter (Dashboard handoff / FleetCapacity click)
      filterQuotaExpiring: 'Quota expiring',
      addCluster: 'Add Cluster',
      searchPlaceholder: 'Search clusters...',
      filtersDescription: 'Filter clusters by status',
      deletedSectionLabel: 'Deleted',
      showSoftDeleted: 'Show soft-deleted clusters',
      deletedByTitle: 'Deleted by {{name}}',
      columnBusinessUnits: 'Business Units',
      // ป้ายคอลัมน์ CSV เท่านั้น — บนตารางคอลัมน์นี้ใช้หัวว่า Business Units
      columnBuQuota: 'BU Quota',
      columnMaxLicensedUsers: 'Max Licensed Users',
      emptyTitle: 'No clusters yet',
      emptyDescription: 'Get started by creating your first cluster to organize business units.',
      loadingAria: 'Loading clusters',
      loadingText: 'Loading clusters...',
      loadFailed: 'Failed to load clusters: {{detail}}',
      deleteTitle: 'Delete Cluster',
      deleteDescription: 'Are you sure you want to delete this cluster? This action cannot be undone.',
      // การ์ดกันลบ cluster ที่ยังมี BU อยู่ — ชื่ออาจว่างจึงมี fallback เป็นวลีของตัวเอง
      cantDelete: "Can't delete {{name}}",
      thisCluster: 'this cluster',
      // แยกเอกพจน์/พหูพจน์ที่ call site เพราะ catalog ไม่มีระบบพหูพจน์ (ไทยไม่ผันตามจำนวน)
      stillHasBu: 'It still has {{count}} business unit. Delete or move them to another cluster first.',
      stillHasBus: 'It still has {{count}} business units. Delete or move them to another cluster first.',
      // ── bulk delete (เลือกหลายแถว) — ข้อความกลางอยู่ที่ common.bulk ──
      bulkDeleteTitle: 'Delete {{count}} cluster(s)',
      bulkDeleteDescription: 'The clusters below will be deleted. This action cannot be undone.',
      bulkSkipHasBus: 'Has {{count}} BU',
      bulkDeleted: 'Deleted {{count}} cluster(s)',
      bulkDeleteFailed: 'Failed to delete {{count}} cluster(s)',
      // ── ClusterEdit + clusterManagement/ClusterCreateForm + clusterEdit/* ──
      identity: 'Identity',
      codePlaceholder: 'Cluster code',
      aliasPlaceholder: 'PEN',
      namePlaceholder: 'Cluster name',
      firstQuotaLicence: 'First quota licence',
      firstQuotaLicenceNote: 'Sets how many business units this cluster may create. Without one it can create none.',
      // ดาวบอกว่าจำเป็น อยู่ใน JSX เหมือนทุก label ในฟอร์มนี้ ไม่ใช่ในค่าคำแปล — ค่านี้ถูกใช้
      // เป็น label ของข้อความ "is required" ด้วย และ "Business units * is required" อ่านไม่ได้
      licensedBus: 'Business units',
      licensedBusPlaceholder: 'e.g. 5',
      expires: 'Expires',
      neverExpires: 'Never expires',
      creating: 'Creating...',
      createCluster: 'Create cluster',
      // ── ClusterEdit shell ──
      loadFailedOne: 'Failed to load cluster: {{detail}}',
      saveFailed: 'Failed to save cluster: {{detail}}',
      updateUserFailed: 'Failed to update user',
      removeUserFailed: 'Failed to remove user',
      loadingOneAria: 'Loading cluster',
      singularTitle: 'Cluster',
      notFoundTitle: 'Cluster not found',
      notFoundDescription: "This cluster doesn't exist, or it may have been deleted. Check the link, or pick one from the cluster list.",
      backToList: 'Back to clusters',
      tabLicensing: 'Licensing',
      tabBusinessUnits: 'Business Units',
      tabUsers: 'Users',
      tabNotes: 'Notes',
      licencesNote: 'The latest licences covering this cluster, newest expiry first',
      removeUsersTitle: 'Remove users',
      clearSelectedUser: 'Clear selected user',
      userSearchPlaceholder: 'Search by username or email...',
      allUsersAlreadyIn: 'All matching users are already in this cluster.',
      noUsersFound: 'No users found.',
      adding: 'Adding...',
      // ── clusterEdit/* ──
      clearSelection: 'Clear selection',
      sectionsNav: 'Cluster sections',
      logo: 'Logo',
      noLogo: 'No logo',
      noQuotaYet: 'No quota entered yet',
      setExpiryBelow: 'Set an expiry below',
      newCluster: 'New cluster',
      businessUnitsLower: 'Business units',
      aliasName: 'Alias name',
      maxThreeChars: 'Max 3 chars',
      notSet: 'Not set',
      notCreatedYet: 'Not created yet',
      runsTo: 'Runs to {{date}}',
      // แยกเอกพจน์/พหูพจน์ที่ call site — เดิมปั้น 's' ตอนรัน
      licence: 'licence',
      licences: 'licences',
      buLicenceCount: '{{count}} business unit licence',
      buLicenceCountPlural: '{{count}} business unit licences',
      unnamedCluster: '(unnamed cluster)',
      seats: 'Seats',
      licensedSuffix: 'licensed',
      // แถบสรุปใต้ plate — ประกอบจากหลายท่อน ผูกเป็นคีย์ทั้งท่อนแทนการต่อสตริง
      activeCount: '{{count}} active',
      inactiveCount: '{{count}} inactive',
      licenceFree: '{{count}} licence free',
      licencesFree: '{{count}} licences free',
      seatFree: '{{count}} seat free',
      seatsFree: '{{count}} seats free',
      noSeatCap: 'no seat cap set',
      searchBusinessUnits: 'Search business units',
      refreshBusinessUnits: 'Refresh business units',
      noBuInCluster: 'No business units found in this cluster.',
      noBuMatchFilters: 'No business units match your filters.',
      overLimit: 'Over limit',
      licenseLimitReached: 'License limit reached ({{used}}/{{cap}})',
      overLimitNote: '{{count}} {{count#business unit|business units}} {{count#is|are}} beyond the licensed quota of {{cap}}. {{count#It is|They are}} read-only until more quota is purchased.',
      overLimitRankTitle: 'Quota {{cap}} · this unit ranks {{rank}}',
      editBuAria: 'Edit {{name}}',
      buSingularLower: 'business unit',
      searchUsers: 'Search users',
      refreshUsers: 'Refresh users',
      noUsersInCluster: 'No users found in this cluster.',
      noUsersMatchFilters: 'No users match your filters.',
      selectAllUsers: 'Select all users',
      removeSelectedUsers: 'Remove selected users',
      removeUserFromCluster: 'Remove User from Cluster',
      selectUserAria: 'Select {{name}}',
      roleForAria: 'Role for {{name}}',
      removeUserAria: 'Remove {{name}} from this cluster',
      removeSelectedConfirm: 'Remove {{count}} user(s) from this cluster?',
      removeOneConfirm: 'Remove "{{name}}" from this cluster?',
      columnRole: 'Role',
      columnSeat: 'Seat',
      seatHoldersOnly: 'Seat holders only',
      subscriptionsHeading: 'Subscriptions',
      addUserTitle: 'Add User to Cluster',
      addUserDescription: 'Search and select a user to add',
      clusterRole: 'Cluster Role',
      showingUsers: 'Showing {{shown}} of {{total}} users',
      clusterLimitReached: 'Cluster license limit reached ({{used}}/{{cap}})',
      licensedUsersInCluster: '{{used}} of {{cap}} licensed users in this cluster',
      noSubscriptions: 'No subscriptions',
      noSubscriptionsNote: 'Create a subscription to grant this cluster its features and seats.',
      createSubscription: 'Create subscription',
      manage: 'Manage',
      subscriptionCardDescription: 'License subscriptions for this cluster',
      // สรุปหนึ่งบรรทัดใต้เลขที่สัญญา — เดิมต่อสตริงและปั้น 's' ตอนรัน
      subscriptionSummary: 'Expires {{date}} · {{used}}/{{cap}} seats',
    },
    activityTrail: {
      buttonLabel: 'Change history',
      title: 'Change history',
      description: 'Every recorded change to this record — who changed it, when, and what changed',
      // ไม่ใช่ "ไม่มีประวัติ" โดยเจตนา: เรคอร์ดที่ไม่เคยถูกแก้กับเรคอร์ดที่ถูกแก้ก่อนระบบเริ่ม
      // บันทึก หน้าตาเหมือนกันทุกประการ การเขียนว่า "ไม่มี" จะทำให้ผู้ใช้สรุปผิดในหน้าจอ audit
      emptyTitle: 'No recorded changes',
      emptyDescription: 'Recording started on {{date}}. Changes made before then were not kept.',
      loadMore: 'Load more',
      // ไม่มีระบบ plural ใน translate() — ใช้รูปเดียวที่อ่านได้ทั้ง 1 และหลายฟิลด์
      changedFields: '{{count}} field(s) changed',
      noFieldChanges: 'No field changes recorded',
      // ค่าที่ถูกปิดบังตอนบันทึก — บอกได้ว่าฟิลด์นี้เปลี่ยน แต่บอกไม่ได้ว่าเปลี่ยนเป็นอะไร
      redactedValue: 'changed (value hidden)',
      emptyValue: 'empty',
      childSummary: '{{relation}}: {{added}} added, {{removed}} removed, {{updated}} changed',
      actionCreate: 'created',
      actionUpdate: 'updated',
      actionDelete: 'deleted',
      actionRestore: 'restored',
      membershipGranted: 'added {{name}}',
      membershipRevoked: 'removed {{name}}',
      // แถวที่มาจากคำเชิญไม่ได้เก็บว่าใครถูกเพิ่ม — พูดตามที่รู้ ไม่เดาชื่อ
      membershipUnknownSubject: 'a user',
      loadError: 'Could not load the change history',
    },
  },
  // Reserved for phase 2. `errorParser.ts` is a pure module: translating these three
  // means threading `t` through 132 call sites in pages that are otherwise untouched
  // this phase, so the strings stay English in the code for now. The keys live here
  // so phase 2 only has to change the utility, not invent a catalog shape.
  error: {
    unexpected: 'An unexpected error occurred',
    tryAgainLater: 'Please try again later.',
    unknown: 'Unknown error',
    appSecretInvalidTitle: 'This app\u2019s secret was rejected',
    appSecretInvalidBody: 'The server refused the app secret this build sends \u2014 it is missing, wrong or out of date. Signing in again will not help; the site needs to be redeployed with the current secret.',
  },
  login: {
    accessDeniedBackstage: 'Access Denied. You are not authorized to access Backstage.',
    unableToLogin: 'Unable to login. Please try again later.',
    invalidCredentials: 'Invalid email/username or password.',
    tooManyAttempts: 'Too many login attempts. Please try again later.',
    noToken: 'No token received from server',
    operationsConsole: 'Operations console',
    hero: 'One place to manage your clusters, business units, and the people who run them.',
    allSystemsOperational: 'All systems operational',
    signInHeading: 'Sign in',
    signInSubtitle: 'Access Carmen Blue Backstage, the operations console.',
    usernameLabel: 'Email or username',
    usernamePlaceholder: 'you@company.com',
    usernameRequired: 'Username is required',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    passwordRequired: 'Password is required',
    accessDenied: 'Access denied',
    failed: 'Login failed',
    submit: 'Sign in',
    submitting: 'Signing in…',
    locked: 'Please wait',
    backToHome: 'Back to home',
    orDivider: 'or',
    googleContinue: 'Continue with Google',
    googleFailed: 'Google sign-in failed. Please try again.',
    googleNoAccount:
      'No Carmen Blue Backstage account exists for this Google email address. Ask an administrator to add you first.',
    googleAccountConflict:
      'This email address conflicts with another account. Please contact your administrator.',
    googleTooManyAttempts: 'Too many sign-in attempts. Please wait a moment and try again.',
    googleDisabled: 'Google sign-in is turned off. Please sign in with your email and password.',
  },
};

/** The shape of core's own strings. `th.ts` types its core part as this. */
export type CoreCatalog = typeof coreEn;
