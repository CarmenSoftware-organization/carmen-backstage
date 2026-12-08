/**
 * @carmen/backstage-plugin-sdk/utils
 *
 * ฟังก์ชันช่วยที่ไม่ผูกกับหน้าจอ
 * Helpers: errors, permissions, CSV, licences, formatting, …
 *
 * สัญญากับ plugin: ห้ามลบหรือเปลี่ยนชื่อ export ในไฟล์นี้โดยไม่ขึ้น major ของ SDK_VERSION
 * Contract: removing or renaming an export here is a breaking change (bump the SDK major).
 */
export { FEATURE_STATES, type FeatureState } from '../constants/featureFlags';
export { carmenEditorTheme, carmenHighlightStyle } from '../lib/codemirrorTheme';
export { HIT_SLOP_44 } from '../lib/hitSlop';
export { cn } from '../lib/utils';
export { actionOf, countAuthority, groupApiNames, isAuthorityAction, moduleOf } from '../utils/apiCatalog';
export { APP_SECRET_ERROR, maskedSecret, REMASK_MS, secretErrorCode } from '../utils/applicationSecret';
export { APPLICATION_STATUSES, formatStatusTime, fromDatetimeLocal, isApplicationStatus, isOwnApp, isPastUntil, isSelfLockError, STATUS_BADGE_VARIANT, STATUS_CONFIRM_KEY, STATUS_HELP_KEY, STATUS_LABEL_KEY, statusOf, toDatetimeLocal } from '../utils/applicationStatus';
export { type AuditActor, auditCsvFields, isUnknownActor, latestActor, normalizeAudit, type NormalizedAudit } from '../utils/audit';
export { buHueColor, buInitials } from '../utils/buHue';
export { licenseStatus as buLicenseStatus, isExpiringSoon as isBuLicenseExpiringSoon, isMigratedPlaceholder, sumActiveLicenses } from '../utils/buLicense';
export { buildQuery } from '../utils/buildQuery';
export { countOverLimit, rankBusinessUnits } from '../utils/businessUnitRank';
export { type CapLevel, seatUtilization } from '../utils/capacity';
export { activeLicense, licenseStatus as clusterLicenseStatus, isExpiringSoon as isClusterLicenseExpiringSoon, isPerpetual, PERPETUAL_END_DATE, statusMap } from '../utils/clusterLicense';
export { mapWithConcurrency } from '../utils/concurrent';
export { downloadCSV, generateCSV } from '../utils/csvExport';
export { generateSchemaName, isDerivedName, poolDsn } from '../utils/databasePool';
export { getDocVersion, isVersionConflict, notifyVersionConflict } from '../utils/docVersion';
export { devLog, getErrorCode, getErrorDetail, isNotFoundError, licenseActionErrorMessage, parseApiError } from '../utils/errorParser';
export { fetchAllBusinessUnits } from '../utils/fetchAllBusinessUnits';
export { fetchAllPages, type PagedResponse } from '../utils/fetchAllPages';
export { hugColumns } from '../utils/hugColumns';
export { lineTone } from '../utils/logLineTone';
export { handleMigrationError, migrationStatusCode, parseFailedMigration } from '../utils/migrationError';
export { outOfRangePage, readStoredPerpage } from '../utils/pageRange';
export { BACKSTAGE_SCOPED_RECORD, PERMISSIONS, UNRESOLVED_CLUSTER_ID } from '../utils/permissions';
export { relativeTime } from '../utils/relativeTime';
export { formatRevision, nextRevision, revisionOf, type RevisionParts } from '../utils/reportRevision';
export { ROLE_LABEL_KEYS, roleLabel } from '../utils/roleLabels';
export { toSeatPool } from '../utils/seatPool';
export { handleSeedError } from '../utils/seedError';
export { BYTES_PER_GB, bytesToGbInput, fmtPct, formatBytes, gbInputToBytes, isValidQuotaInput, meterWidth, usedPct } from '../utils/storageQuota';
export { cycleSort, sortRows, type SortState } from '../utils/tableSort';
export { isValidEmail, validateField } from '../utils/validation';
