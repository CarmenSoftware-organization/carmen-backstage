/**
 * @carmen/backstage-plugin-sdk/hooks
 *
 * hooks และ context ของ host (i18n, auth, feature flags, …)
 * Host hooks and React contexts.
 *
 * สัญญากับ plugin: ห้ามลบหรือเปลี่ยนชื่อ export ในไฟล์นี้โดยไม่ขึ้น major ของ SDK_VERSION
 * Contract: removing or renaming an export here is a breaking change (bump the SDK major).
 */
export { useAuth } from '../context/AuthContext';
export { ExpiryThresholdProvider, useExpiryThresholds } from '../context/ExpiryThresholdContext';
export { FeatureFlagProvider, useFeatureFlags } from '../context/FeatureFlagContext';
export type { BusinessUnitOption } from '../hooks/useBusinessUnitSearch';
export { type ClusterOption, toClusterOption } from '../hooks/useClusterSearch';
export { useDbQuotaOn } from '../hooks/useDbQuotaOn';
export { useDebouncedValue } from '../hooks/useDebouncedValue';
export { useFeature } from '../hooks/useFeature';
export { useHandoffParam } from '../hooks/useHandoffParam';
export { hydrateByKeys, useHydratedOptions } from '../hooks/useHydratedOptions';
export { useI18n } from '../hooks/useI18n';
export { LICENSE_INTAKES_CHANGED_EVENT } from '../hooks/useLicenseIntakePendingCount';
export { useMediaQuery } from '../hooks/useMediaQuery';
export { type PagedPage, type PagedSearchResult, usePagedSearch } from '../hooks/usePagedSearch';
export { useUnsavedChanges } from '../hooks/useUnsavedChanges';
export { displayName, useUserSearch } from '../hooks/useUserSearch';
