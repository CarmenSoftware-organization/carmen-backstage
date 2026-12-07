import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Save, X, Loader2 } from 'lucide-react';
import ClusterAdminLayout from '../../../../components/ClusterAdminLayout';
import ClusterAccessLost from './ClusterAccessLost';
import { Button } from '../../../../components/ui/button';
import { Card } from '../../../../components/ui/card';
import { Skeleton } from '../../../../components/ui/skeleton';
import { DevDebugSheet } from '../../../../components/ui/dev-debug-sheet';
import businessUnitService from '../../../../services/businessUnitService';
import { validateField } from '../../../../utils/validation';
import { devLog, getErrorDetail, parseApiError } from '../../../../utils/errorParser';
import { getDocVersion, isVersionConflict, notifyVersionConflict } from '../../../../utils/docVersion';
import { useUnsavedChanges } from '../../../../hooks/useUnsavedChanges';
import { useGlobalShortcuts } from '../../../../components/KeyboardShortcuts';
import { useI18n } from '../../../../hooks/useI18n';
import { initialFormData, aliasBound, type BusinessUnitFormData, type DefaultCurrency } from '../../../../shared/tenancy/businessUnitEdit/types';
import { ConfigurationReadout } from './businessUnitForm/ConfigurationReadout';
import { ClusterBuDocument, type TabSummary } from './businessUnitForm/ClusterBuDocument';
import { BuPropertyPlate } from './businessUnitForm/BuPropertyPlate';
import {
  clusterBuTabsWithErrors,
  parseClusterBuTab,
  type ClusterBuTab,
  type ClusterBuTabId,
} from './businessUnitForm/ClusterBuTabs';
import { useBusinessUnitUsers } from '../../../../shared/tenancy/businessUnitEdit/useBusinessUnitUsers';
import businessUnitLicenseService from '../../../../services/businessUnitLicenseService';
import { useLicenseLedger } from '../../../../shared/tenancy/licenses/useLicenseLedger';
import BusinessUnitUsersCard from '../../../../shared/tenancy/businessUnitEdit/BusinessUnitUsersCard';
import { LicenseTypeTabs } from './businessUnitForm/LicenseTypeTabs';
import { BuSeatLicensesCard } from './businessUnitForm/BuSeatLicensesCard';
import { BuSubscriptionsCard } from './businessUnitForm/BuSubscriptionsCard';
import { BuInterfaceLicensesCard } from './businessUnitForm/BuInterfaceLicensesCard';
import businessUnitInterfaceLicenseService from '../../../../services/businessUnitInterfaceLicenseService';
import { useBusinessUnitSubscriptions } from '../../../../shared/tenancy/businessUnitEdit/useBusinessUnitSubscriptions';
import type { BusinessUnitLicense, InterfaceLicense } from '../../../../types';
import type { TKey } from '../../../../i18n/types';

/**
 * ฟิลด์ที่ API ไม่ยอมให้ล้างค่า — ตรวจกับ BusinessUnitUpdateDto บน swagger 2026-08-19:
 *   name → minLength: 3   ·   hotel_email, company_email → format: email
 * ส่ง '' ไปจะได้ 400 ไม่ใช่การล้างค่า จึงต้องกันที่ UI ไม่ใช่ปล่อยให้ผู้ใช้ไปเจอ error
 * จาก backend (alias_name ถอดออกแล้ว: backend รับ '' เป็นการล้าง เก็บเป็น NULL)
 */
// Holds i18n KEYS, not the user-visible strings themselves — a module-scope const cannot
// call `t()`, so `name`'s "Name is required" message (identical to validateRequired's own
// check below, composed from common.validation.requiredMessage + common.field.name) and the
// other three's "cannot be cleared" sentences are both resolved inside the component, in
// validateRequired.
//
// Final-review fix (F3): this is a TOTAL Record over its own literal key union (not
// Partial<Record<keyof BusinessUnitFormData, TKey>>) so the compiler — not a hand-kept
// second list — is what guarantees every key here has a TKey. NOT_CLEARABLE_FIELDS below is
// derived from this map's own keys instead of being a separately hand-typed array, so the
// two cannot drift: adding, removing, or renaming a field here changes the guard loop too.
const NOT_CLEARABLE_KEYS: Record<'hotel_email' | 'company_email', TKey> = {
  hotel_email: 'pages.clusterAdmin.hotelEmailCannotBeCleared',
  company_email: 'pages.clusterAdmin.companyEmailCannotBeCleared',
};
// Fields checked by the not-clearable guard in validateRequired — 'name' (different message
// composition, see above) plus every key of NOT_CLEARABLE_KEYS, derived rather than
// hand-duplicated.
const NOT_CLEARABLE_FIELDS: ('name' | keyof typeof NOT_CLEARABLE_KEYS)[] = [
  'name',
  ...(Object.keys(NOT_CLEARABLE_KEYS) as (keyof typeof NOT_CLEARABLE_KEYS)[]),
];

/**
 * A cluster administrator's reach into one business unit — a narrowed Edit-only page (see
 * ClusterProfile.tsx for the canonical orchestration this mirrors, and BusinessUnitEdit.tsx +
 * businessUnitEdit/sections/ for the full platform-admin form this is scoped down from).
 * There is no create path here: `buId` is always present (the route only matches
 * `/cluster-admin/:clusterId/business-units/:buId/edit`), and creating a BU consumes
 * `max_license_bu`, which is a platform decision — see the 2026-08-05 cluster-admin-layout
 * spec's B5 and the 2026-08-06 addendum removing BU create from this view.
 *
 * Two things are deliberately absent:
 * - The config table (`ConfigurationSection`): key-value entries are set up once when the BU is
 *   provisioned and read by the apps, not something a cluster admin tunes. It stays on the
 *   platform form. `config` still loads into formData and still ships in the save payload —
 *   same treatment as `code` — so a save from this page cannot wipe entries it never showed.
 *
 * - The database-pool section: pools are a platform-wide resource and the backend gates any
 *   write that touches `database_pool_id`/`db_schema` on a platform role (not on cluster
 *   membership), so this view neither reads nor writes them.
 *
 * Licensing has been read-only everywhere since the License Center shipped: the User Licenses
 * card is a permanent summary now (no `readOnly` prop, no write callbacks, no internal `<Can>`
 * at all — see the note above `BusinessUnitLicensesCard`) and its "Manage licences" link points
 * at `/cluster-admin/:clusterId/licenses` here, because cluster admin does not hold
 * `subscription.read` and cannot pass `PrivateRoute` on the platform `/licenses/*` routes.
 * (There used to be a single `max_license_users` column on the BU row covering this same
 * decision — Task 6.1 dropped it now that `tb_business_unit_license` fully replaces it.)
 *
 * The BU-users card lives here now. It was deliberately excluded when this page was written,
 * before seat enforcement existed: membership was purely an access question and the Users page
 * owned it. Seats changed that — an over-quota cluster is blocked from writing until someone
 * deactivates users, and that someone is the cluster admin, who cannot reach the platform
 * Business Unit page. Cluster membership (tb_cluster_user) is still managed on the Users page;
 * this card manages BU membership (tb_user_tb_business_unit), which is what seats count.
 * การ์ดผู้ใช้ของ BU ย้ายมาอยู่ที่นี่แล้ว เดิมถูกกันออกโดยตั้งใจตอนที่ยังไม่มีการบังคับที่นั่ง
 * แต่ตอนนี้ cluster ที่เกินโควตาจะเขียนอะไรไม่ได้จนกว่าจะมีคนปิดผู้ใช้ และคนนั้นคือ cluster admin
 * ซึ่งเข้าหน้า Business Unit ของ platform ไม่ได้ cluster membership (tb_cluster_user) ยังจัดการที่
 * หน้า Users เหมือนเดิม การ์ดนี้จัดการ BU membership (tb_user_tb_business_unit) ซึ่งเป็นตัวที่ seat นับ
 */
const BusinessUnitForm: React.FC = () => {
  const { t } = useI18n();
  const { clusterId, buId } = useParams<{ clusterId: string; buId: string }>();
  const navigate = useNavigate();

  const [formData, setFormData] = useState<BusinessUnitFormData>({ ...initialFormData, cluster_id: clusterId ?? '' });
  const [savedFormData, setSavedFormData] = useState<BusinessUnitFormData>({ ...initialFormData, cluster_id: clusterId ?? '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [logoUrl, setLogoUrl] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState<DefaultCurrency | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [accessLost, setAccessLost] = useState(false);
  const [rawResponse, setRawResponse] = useState<unknown>(null);
  const [docVersion, setDocVersion] = useState<number | undefined>(undefined);
  // Cluster-wide seat pool for this BU's cluster — { used, cap } from the BU detail response
  // (Task 4b.1's `cluster_seat`). Optional and undefined until a deployed backend sends it.
  const [clusterSeat, setClusterSeat] = useState<{ used: number; cap: number } | undefined>(undefined);

  // Deep-linkable: ?tab= survives a reload and can be shared/bookmarked. Seeded from the URL
  // once — the state is the authority afterwards, so an unknown value degrades to Overview.
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<ClusterBuTabId>(() => {
    return parseClusterBuTab(searchParams.get('tab')) ?? 'overview';
  });
  // ลิงก์เก่า ?tab=people → เขียน URL ใหม่เป็น ?tab=users ครั้งเดียว ให้ลิงก์ที่ถูกคัดลอกต่อจากนี้เป็นค่าปัจจุบัน
  useEffect(() => {
    const raw = searchParams.get('tab');
    const parsed = parseClusterBuTab(raw);
    if (raw && parsed && raw !== parsed) {
      const next = new URLSearchParams(searchParams);
      next.set('tab', parsed);
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Re-reads only `cluster_seat`, not the whole record: fetchBusinessUnit() would also
  // overwrite formData/savedFormData, discarding any edit in progress elsewhere on the page.
  // The BU-users card mutates `buUsers` locally and never touches this figure, so without this
  // the meter goes stale the moment the admin does the exact thing it told them to do — see
  // useBusinessUnitUsers's `onMutate` below, called once per successful add/edit/delete, never
  // from an effect, so this cannot loop.
  const refreshClusterSeat = async () => {
    try {
      const data = await businessUnitService.getById(buId!);
      const bu = data.data || data;
      setClusterSeat(
        bu.cluster_seat && typeof bu.cluster_seat.used === 'number' && typeof bu.cluster_seat.cap === 'number'
          ? { used: bu.cluster_seat.used, cap: bu.cluster_seat.cap }
          : undefined,
      );
    } catch (err: unknown) {
      // Silent — the meter simply keeps showing its last known value.
      devLog('refreshClusterSeat', err);
    }
  };

  const users = useBusinessUnitUsers(buId, formData.cluster_id, false, refreshClusterSeat);
  const licenses = useLicenseLedger<BusinessUnitLicense>(buId, businessUnitLicenseService);
  const interfaceLicenses = useLicenseLedger<InterfaceLicense>(buId, businessUnitInterfaceLicenseService);
  // ผ่าน route ราย cluster ที่ตรวจด้วยสมาชิกภาพ — shell นี้ไม่มี `subscription.read`
  const buSubscriptions = useBusinessUnitSubscriptions(buId, { clusterId });
  // แท็บย่อย Modules นับ module (กลุ่ม feature) ที่ BU ถือ ไม่ใช่จำนวนสัญญา — ตัวเลขบนแท็บต้องตรงกับชื่อแท็บ
  // backend ที่ยังไม่ส่ง `groups` (ไม่มีฟิลด์ ≠ ไม่มีกลุ่ม) ตกไปนับสัญญาแทน เพื่อไม่ให้ขึ้น 0 หลอก
  const buModuleCount = buSubscriptions.items.every((sub) => Array.isArray(sub.groups))
    ? new Set(buSubscriptions.items.flatMap((sub) => sub.groups!.map((g) => g.id))).size
    : buSubscriptions.items.length;

  // สิทธิ์เท่าเดิมเป๊ะ: ใครเข้า route ได้ก็แก้ได้ (route คุมด้วย ClusterAdminRoute)
  // การเปลี่ยนขอบเขตสิทธิ์เป็นงานคนละชิ้นที่ต้องมีสเปกของตัวเอง — spec §5.3
  const canEdit = !accessLost;

  // นับเป็นราย key ไม่ใช่ JSON.stringify ทั้งก้อน เพราะแถบ Save ต้องบอกได้ว่า *กี่* ช่อง
  const changedKeys = (Object.keys(formData) as (keyof BusinessUnitFormData)[]).filter(
    (k) => JSON.stringify(formData[k]) !== JSON.stringify(savedFormData[k]),
  );
  const hasChanges = changedKeys.length > 0;
  useUnsavedChanges(hasChanges);

  const tabs: ClusterBuTab[] = (() => {
    const errored = clusterBuTabsWithErrors(fieldErrors);
    const base: ClusterBuTab[] = [
      { id: 'overview', label: t('pages.clusterAdmin.overview') },
      { id: 'hotel', label: t('common.section.hotel') },
      { id: 'company', label: t('common.section.company') },
      { id: 'configuration', label: t('common.section.configuration') },
      {
        id: 'licenses',
        label: t('pages.businessUnits.licensesTab'),
        // ผลรวมระหว่างที่บางก้อนยังโหลดอยู่คือตัวเลขที่ผิด — ซ่อนจนครบทั้งสามก้อน
        count: licenses.loading || buSubscriptions.loading || interfaceLicenses.loading
          ? undefined
          : licenses.licenses.length + buSubscriptions.items.length + interfaceLicenses.licenses.length,
      },
      { id: 'users', label: t('pages.businessUnits.usersLabel'), count: users.buUsers.length },
    ];
    return base.map((tab) => ({ ...tab, hasError: errored.includes(tab.id) }));
  })();

  const handleTabChange = (tab: ClusterBuTabId) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    // Overview is the default: leave it out so the plain URL stays the canonical one.
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    // แท็บย่อยประเภทไลเซนส์มีความหมายเฉพาะใต้ Licenses — ไม่พามันติดไปแท็บอื่น
    if (tab !== 'licenses') next.delete('license');
    // replace, not push — a tab switch is not a navigation step, and stacking them would
    // make Back walk through every tab the user touched instead of leaving the page.
    setSearchParams(next, { replace: true });
  };

  useGlobalShortcuts({
    onSave: () => { if (!saving && hasChanges) void handleSave(); },
    onCancel: () => { if (hasChanges) handleCancel(); },
  });

  useEffect(() => {
    fetchBusinessUnit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buId]);

  const toJsonString = (val: unknown, fallback: string): string => {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val) || fallback;
  };

  const fetchBusinessUnit = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await businessUnitService.getById(buId!);
      setRawResponse(data);
      const bu = data.data || data;
      // A stale bookmark or hand-edited URL can name the wrong cluster for this BU
      // (/cluster-admin/<A>/business-units/<B's BU>/edit). Every piece of chrome — sidebar,
      // ClusterSwitcher label, breadcrumbs — keys off the URL's :clusterId, not the loaded
      // record, so leaving the URL as-is renders this BU under the wrong cluster's shell.
      // Correct the URL in place; the rest of this function still runs so the page has data
      // to show immediately instead of sitting on a stale loading state.
      if (bu.cluster_id && bu.cluster_id !== clusterId) {
        navigate(`/cluster-admin/${bu.cluster_id}/business-units/${buId}/edit`, { replace: true });
      }
      const defaultFormat = '{"locales":"th-TH","minimumIntegerDigits":2}';
      const loaded: BusinessUnitFormData = {
        ...initialFormData,
        cluster_id: bu.cluster_id || clusterId || '',
        code: bu.code || '',
        name: bu.name || '',
        alias_name: bu.alias_name || '',
        description: bu.description || '',
        is_hq: bu.is_hq ?? false,
        is_active: bu.is_active ?? true,
        hotel_name: bu.hotel_name || '',
        hotel_tel: bu.hotel_tel || '',
        hotel_email: bu.hotel_email || '',
        hotel_address_line1: bu.hotel_address_line1 || '',
        hotel_address_line2: bu.hotel_address_line2 || '',
        hotel_sub_district: bu.hotel_sub_district || '',
        hotel_district: bu.hotel_district || '',
        hotel_city: bu.hotel_city || '',
        hotel_province: bu.hotel_province || '',
        hotel_postal_code: bu.hotel_postal_code || '',
        hotel_country: bu.hotel_country || '',
        hotel_latitude: bu.hotel_latitude || '',
        hotel_longitude: bu.hotel_longitude || '',
        company_name: bu.company_name || '',
        company_tel: bu.company_tel || '',
        company_email: bu.company_email || '',
        company_address_line1: bu.company_address_line1 || '',
        company_address_line2: bu.company_address_line2 || '',
        company_sub_district: bu.company_sub_district || '',
        company_district: bu.company_district || '',
        company_city: bu.company_city || '',
        company_province: bu.company_province || '',
        company_postal_code: bu.company_postal_code || '',
        company_country: bu.company_country || '',
        company_latitude: bu.company_latitude || '',
        company_longitude: bu.company_longitude || '',
        tax_no: bu.tax_no || '',
        branch_no: bu.branch_no || '',
        date_format: bu.date_format || '',
        date_time_format: bu.date_time_format || '',
        time_format: bu.time_format || '',
        long_time_format: bu.long_time_format || '',
        short_time_format: bu.short_time_format || '',
        timezone: bu.timezone || '',
        amount_format: toJsonString(bu.amount_format, defaultFormat),
        quantity_format: toJsonString(bu.quantity_format, defaultFormat),
        recipe_format: toJsonString(bu.recipe_format, defaultFormat),
        calculation_method: bu.calculation_method || '',
        default_currency_id: bu.default_currency_id || '',
        config: Array.isArray(bu.config) ? bu.config : [],
        // The pool fields (database_pool_id, db_schema, database_pool_name) are intentionally
        // left at their initialFormData defaults — this page never reads or writes any of them.
      };
      setFormData(loaded);
      setSavedFormData(loaded);
      setDocVersion(getDocVersion(bu));
      setLogoUrl(bu.logo?.url || '');
      setAvatarUrl(bu.avatar?.url || '');
      setDefaultCurrency(bu.default_currency || null);
      users.setBuUsers(Array.isArray(bu.users) ? bu.users : []);
      setClusterSeat(
        bu.cluster_seat && typeof bu.cluster_seat.used === 'number' && typeof bu.cluster_seat.cap === 'number'
          ? { used: bu.cluster_seat.used, cap: bu.cluster_seat.cap }
          : undefined,
      );
      setAccessLost(false);
    } catch (err: unknown) {
      // A 403 here means the admin membership was revoked while this page was open. Same guard
      // as BusinessUnitList.tsx / ClusterUsers.tsx.
      if ((err as { response?: { status?: number } })?.response?.status === 403) {
        setError('');
        setAccessLost(true);
        return;
      }
      setError(t('pages.clusterAdmin.loadFailedDetail') + getErrorDetail(err, t));
    } finally {
      setLoading(false);
    }
  };

  const handleUploadLogo = async (file: File) => {
    const res = await businessUnitService.uploadLogo(buId!, file);
    setLogoUrl((res?.data?.url ?? res?.url ?? '') as string);
  };

  const handleUploadAvatar = async (file: File) => {
    const res = await businessUnitService.uploadAvatar(buId!, file);
    setAvatarUrl((res?.data?.url ?? res?.url ?? '') as string);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
    setError('');
  };

  // commit ลง formData เท่านั้น การบันทึกยังเป็น PUT ครั้งเดียวตอนกด Save
  // (ท่าเดียวกับ BusinessUnitEdit.tsx:111-121 ของหน้า platform)
  const handleInlineCommit = (name: string, value: string) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    setError('');
  };
  const handleInlineToggle = (name: string, value: boolean) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError('');
  };
  const handleInlineValidate = (name: string, value: string) => {
    // An unchanged alias is never sent (see buildPayload), so a legacy value longer than the
    // current 3-char rule must not light up an error the user did nothing to cause.
    const unchangedAlias = name === 'alias_name' && value === savedFormData.alias_name;
    setFieldErrors((prev) => ({ ...prev, [name]: unchangedAlias ? '' : validateField(name, value, aliasBound(name), t) }));
  };

  // One-way copy: hotel address -> company address, same as the platform page.
  const copyHotelAddressToCompany = () => {
    setFormData((prev) => ({
      ...prev,
      company_address_line1: prev.hotel_address_line1,
      company_address_line2: prev.hotel_address_line2,
      company_sub_district: prev.hotel_sub_district,
      company_district: prev.hotel_district,
      company_city: prev.hotel_city,
      company_province: prev.hotel_province,
      company_postal_code: prev.hotel_postal_code,
      company_country: prev.hotel_country,
      company_latitude: prev.hotel_latitude,
      company_longitude: prev.hotel_longitude,
    }));
    toast.success(t('pages.clusterAdmin.copiedHotelAddressToCompany'));
  };

  const getCalculationMethodLabel = (method: string): string => {
    switch (method) {
      case 'average': return t('common.option.average');
      case 'fifo': return t('common.option.fifo');
      case 'average_per_location': return t('common.option.averagePerLocation');
      default: return '-';
    }
  };

  // Discard edits, restoring the last-fetched values.
  const handleCancel = () => {
    setFormData(savedFormData);
    setFieldErrors({});
    setError('');
  };

  // Backend requires name; cluster_id is guaranteed by the route guard, not a form field, so
  // it needs no client-side check here.
  //
  // No `code` check here on purpose (final review, bu-auto-code): the update DTO now ignores
  // `code` entirely, so a blank/malformed one can no longer produce the opaque 400 a prior
  // version of this guard was defending against. This page also renders no Code field, so a
  // "Code is required" error here would have blocked Save with no control on screen to fix it
  // — a dead end, not a safety net. Don't re-add it.
  const validateRequired = (): boolean => {
    // "Name is required" is used both here and by the not-clearable guard below — composed
    // once from the generic required-field template so both stay in sync (same pattern as
    // BroadcastEdit.tsx/NewsEdit.tsx's own required-title checks).
    const nameRequiredMessage = t('common.validation.requiredMessage', { label: t('common.field.name') });
    const errs: Record<string, string> = {};
    if (!formData.name.trim()) errs.name = nameRequiredMessage;
    // ล้างค่าฟิลด์กลุ่มนี้ = 400 จาก backend จับที่นี่ก่อนยิง
    for (const key of NOT_CLEARABLE_FIELDS) {
      const before = String(savedFormData[key] ?? '');
      const after = String(formData[key] ?? '');
      if (before === '' || after.trim() !== '') continue;
      errs[key] = key === 'name' ? nameRequiredMessage : t(NOT_CLEARABLE_KEYS[key]);
    }
    // fieldErrors already carries any standing onBlur error (e.g. "Alias must be 1-3
    // alphanumeric characters" still showing under the field) — Save must not fire while one
    // of those is on screen, even when this pass finds nothing new wrong. `errs` wins over a
    // stale entry for the same key since it is the freshest check.
    // alias_name is optional and clearable: a changed non-empty value must be 1-3 alphanumerics
    // (the inline commit only renders the error, it never blocks Save). An unchanged value is
    // skipped — it is not sent, and a legacy row may hold up to 10 characters.
    if (formData.alias_name !== savedFormData.alias_name) {
      errs.alias_name = formData.alias_name ? validateField('alias_name', formData.alias_name, aliasBound('alias_name'), t) : '';
    } else {
      errs.alias_name = '';
    }
    const combined: Record<string, string> = { ...fieldErrors, ...errs };
    const active = Object.fromEntries(Object.entries(combined).filter(([, v]) => v));
    setFieldErrors((prev) => ({ ...prev, ...errs }));
    if (Object.keys(active).length > 0) {
      toast.error(t('pages.clusterAdmin.fixHighlightedFields'), { description: Object.values(active).join(', ') });
      // A failed Save can highlight a field on a tab the user cannot see — Company's tax_no
      // while they were reading Hotel, say. Jump to the first tab holding one; without it
      // Save just looks like it did nothing. `name` maps to no tab (it lives in the plate,
      // visible from everywhere), so a name-only failure leaves the current tab alone.
      const target = clusterBuTabsWithErrors(active)[0];
      if (target && target !== activeTab) handleTabChange(target);
      return false;
    }
    return true;
  };

  // cluster_id and the three database pool fields (database_pool_id, db_schema,
  // database_pool_name) are never sent to the backend: cluster_id is immutable on update (the
  // record's cluster is fixed), and the pool fields are platform-only concerns gated on
  // platform roles — this page does not expose them.
  const buildPayload = (
    data: BusinessUnitFormData,
    changed: (keyof BusinessUnitFormData)[],
  ): Record<string, unknown> => {
    const tryParseJson = (val: string): unknown => {
      if (!val) return undefined;
      try { return JSON.parse(val); } catch { return val; }
    };

    const changedSet = new Set<string>(changed as string[]);
    const payload: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(data)) {
      // An unchanged alias must not be sent: the backend re-checks the 3-char rule whenever the
      // field is present, which would 400 a legacy 10-char alias on an unrelated edit.
      if (key === 'alias_name' && !changedSet.has(key)) continue;
      if (
        key === 'cluster_id' ||
        key === 'database_pool_id' ||
        key === 'db_schema' ||
        key === 'database_pool_name'
      ) continue;
      if (typeof val === 'boolean') {
        payload[key] = val;
      } else if (val !== '' && val !== undefined && val !== null) {
        payload[key] = val;
      } else if (val === '' && changedSet.has(key)) {
        // ผู้ใช้ลบค่าออกเอง → ส่ง '' เพื่อล้างจริง (DTO ไม่มีฟิลด์ไหน nullable, null จึงไม่ใช่คำตอบ)
        // ฟิลด์ที่ล้างไม่ได้ถูก validateRequired ดักไปแล้วก่อนถึงตรงนี้
        payload[key] = '';
      }
    }

    for (const key of ['amount_format', 'quantity_format', 'recipe_format'] as const) {
      if (data[key]) payload[key] = tryParseJson(data[key]);
    }

    const validConfig = data.config.filter((c) => c.key && c.label);
    if (validConfig.length > 0) payload.config = validConfig;
    else delete payload.config;

    return payload;
  };

  const handleSave = async () => {
    if (!validateRequired()) return;
    setSaving(true);
    try {
      const payload = buildPayload(formData, changedKeys);
      await businessUnitService.update(buId!, {
        ...payload,
        ...(docVersion != null ? { doc_version: docVersion } : {}),
      });
      toast.success(t('toast.saved'));
      await fetchBusinessUnit();
    } catch (err: unknown) {
      if (isVersionConflict(err)) {
        notifyVersionConflict(t);
        await fetchBusinessUnit();
      } else {
        const status = (err as { response?: { status?: number } })?.response?.status;
        const code = (err as { response?: { data?: { error?: { code?: string } } } })?.response?.data?.error?.code;
        // BUSINESS_UNIT_ALIAS_TAKEN (409): the message names no field, so route it onto alias_name
        // by hand. isVersionConflict() above is false for it, so notifyVersionConflict never fires.
        const isAliasTaken = status === 409 && code === 'BUSINESS_UNIT_ALIAS_TAKEN';
        const { message, fields } = parseApiError(err, t);
        const aliasTakenMessage = t('pages.businessUnits.aliasTakenError');
        toast.error(t('pages.clusterAdmin.updateFailed'), { description: isAliasTaken ? aliasTakenMessage : message });
        if (fields || isAliasTaken) {
          setFieldErrors((prev) => ({ ...prev, ...fields, ...(isAliasTaken ? { alias_name: aliasTakenMessage } : {}) }));
        }
      }
    } finally {
      setSaving(false);
    }
  };

  // สิ่งที่อีก 4 tab ถืออยู่จริง แสดงบน Overview — ชื่อ tab เปล่า ๆ บังคับให้คลิกทีละใบ
  // เพื่อรู้ว่าข้างในว่างหรือมีของ ซึ่งทำลายงาน "ดูว่า BU นี้ตั้งค่าไว้ยังไง"
  // Hotel ขึ้นต้นด้วยชื่อโรงแรมเหมือนแถว Company ขึ้นต้นด้วยชื่อบริษัท — เดิมตัดชื่อออกเพราะแผ่นป้าย
  // มีอยู่แล้ว แต่ผู้ใช้อ่านแถวนี้แล้วไม่เห็นว่าโรงแรมไหน (ผู้ใช้ขอ 2026-10-27)
  const summaries: TabSummary[] = [
    {
      id: 'hotel',
      label: t('common.section.hotel'),
      value:
        [formData.hotel_name, formData.hotel_tel, formData.hotel_email].filter(Boolean).join(' · ') ||
        t('pages.clusterAdmin.noContactDetails'),
    },
    {
      id: 'company',
      label: t('common.section.company'),
      value:
        [formData.company_name, formData.tax_no && t('pages.clusterAdmin.taxLabel', { taxNo: formData.tax_no })]
          .filter(Boolean).join(' · ') || t('pages.clusterAdmin.notSet'),
    },
    {
      id: 'configuration',
      label: t('common.section.configuration'),
      // ไม่นับ config: หน้านี้ไม่แสดงตาราง config แล้ว การบอกจำนวนของที่กดเข้าไปดูไม่ได้
      // คือคำเชิญให้คลิกหาสิ่งที่ไม่มี
      value: [formData.timezone, formData.calculation_method && getCalculationMethodLabel(formData.calculation_method)]
        .filter(Boolean).join(' · ') || t('pages.clusterAdmin.configDefaults'),
    },
    {
      id: 'licenses',
      label: t('pages.businessUnits.licensesTab'),
      value: t('pages.clusterAdmin.licensesSummary', {
        subs: buSubscriptions.items.filter((sub) => sub.state === 'active').length,
        inf: interfaceLicenses.licenses.filter((l) => l.in_force).length,
      }),
    },
    {
      id: 'users',
      label: t('pages.businessUnits.usersLabel'),
      value: t(
        users.buUsers.length === 1 ? 'pages.clusterAdmin.userCount' : 'pages.clusterAdmin.userCountPlural',
        { count: users.buUsers.length },
      ),
    },
  ];

  if (loading) {
    return (
      <ClusterAdminLayout>
        {/* ทรงเดียวกับหน้าที่โหลดเสร็จ (BackLink → แผ่นป้าย → TabStrip → การ์ด Group) จอจึงไม่กระโดดตอนข้อมูลมา */}
        <div className="space-y-4 sm:space-y-6" role="status" aria-label={t('pages.clusterAdmin.loadingBusinessUnitAria')}>
          <div className="space-y-3">
            <Skeleton className="h-5 w-32" />
            <Card className="p-0">
              <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-8 sm:p-6">
                <div className="flex min-w-0 gap-4">
                  <Skeleton className="size-12 shrink-0 rounded-lg" />
                  <div className="space-y-2">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-56" />
                    <Skeleton className="h-6 w-40" />
                  </div>
                </div>
                <div className="space-y-2 sm:min-w-56">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-7 w-28" />
                  <Skeleton className="h-2 w-full" />
                </div>
              </div>
            </Card>
          </div>
          <div className="space-y-4">
            <div className="flex gap-6 border-b pb-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-5 w-16" />
              ))}
            </div>
            <Card className="space-y-3 p-4 sm:px-6 sm:py-5">
              <Skeleton className="h-5 w-24" />
              {Array.from({ length: 4 }).map((_, j) => (
                <div key={j} className="grid grid-cols-1 gap-1 sm:grid-cols-[150px_1fr] sm:gap-3">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-5 w-2/3" />
                </div>
              ))}
            </Card>
          </div>
        </div>
      </ClusterAdminLayout>
    );
  }

  return (
    <ClusterAdminLayout>
      <div className="space-y-4 pb-20 sm:space-y-6">
        <BuPropertyPlate
          formData={formData}
          logoUrl={logoUrl}
          avatarUrl={avatarUrl}
          canEdit={canEdit}
          backTo={`/cluster-admin/${clusterId}/business-units`}
          licensesTo={`/cluster-admin/${clusterId}/licenses`}
          clusterSeat={clusterSeat}
          onCommit={handleInlineCommit}
          onToggle={handleInlineToggle}
        />

        {error && (
          <div className="text-destructive-ink bg-destructive/10 rounded-md p-3 text-sm" role="alert">{error}</div>
        )}

        {!error && (accessLost ? <ClusterAccessLost /> : (
          <ClusterBuDocument
            formData={formData}
            fieldErrors={fieldErrors}
            canEdit={canEdit}
            onCommit={handleInlineCommit}
            onValidate={handleInlineValidate}
            onChange={handleChange}
            onCopyHotelAddress={copyHotelAddressToCompany}
            tabs={tabs}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            summaries={summaries}
            logoUrl={logoUrl}
            avatarUrl={avatarUrl}
            onUploadLogo={handleUploadLogo}
            onUploadAvatar={handleUploadAvatar}
            usersSlot={<BusinessUnitUsersCard users={users} canEdit={canEdit} linkToUser={false} />}
            licensesSlot={
              <LicenseTypeTabs
                // ระหว่างโหลดไม่ส่งตัวเลข — "0" บนแท็บอ่านว่า BU นี้ไม่มีของ ซึ่งไม่จริง TabStrip ซ่อน badge เมื่อเป็น undefined
                seatsCount={licenses.loading ? undefined : licenses.licenses.length}
                modulesCount={buSubscriptions.loading ? undefined : buModuleCount}
                interfaceCount={interfaceLicenses.loading ? undefined : interfaceLicenses.licenses.length}
                manageHref={`/cluster-admin/${clusterId}/licenses`}
                /* ทุกการ์ดอ่านอย่างเดียว — ออก/แก้/ลบทำที่ License Center ซึ่ง shell นี้เข้าไม่ได้
                   (`/licenses/*` บังคับ `subscription.read`) `manageHref` จึงชี้ route ไลเซนส์ของ shell เอง
                   และส่งให้แถวแท็บย่อยครั้งเดียว ไม่ใช่ทุกการ์ด
                   แท็บ Seats รับ clusterSeat เพื่อแจกแจงว่า pool มาจาก BU นี้เท่าไร BU อื่นเท่าไร
                   ไม่ใช่พิมพ์ 11 / 15 ซ้ำแผ่นป้าย */
                seats={
                  <BuSeatLicensesCard
                    licenses={licenses.licenses}
                    loading={licenses.loading}
                    clusterSeat={clusterSeat}
                    buActive={savedFormData.is_active !== false}
                  />
                }
                modules={
                  <BuSubscriptionsCard
                    subscriptions={buSubscriptions}
                  />
                }
                interface={
                  <BuInterfaceLicensesCard
                    licenses={interfaceLicenses.licenses}
                    loading={interfaceLicenses.loading}
                  />
                }
              />
            }
            configurationSlot={
              /* ทั้ง tab เป็นของอ่านอย่างเดียว: รูปแบบวันที่ เวลา ตัวเลข และวิธีคิดต้นทุน
                 ถูกตั้งตอน provision BU และมีระบบอื่นอ่านค่าเหล่านี้ไปใช้ การแก้จึงเป็นงาน
                 ของ platform admin ไม่ใช่ของ cluster admin — ค่าทั้งหมดยังโหลดและยังถูกส่ง
                 กลับไปใน payload ตอน Save เหมือนเดิม การบันทึกจากหน้านี้จึงไม่ล้างของที่ไม่ได้แก้ */
              <ConfigurationReadout
                formData={formData}
                fieldErrors={fieldErrors}
                defaultCurrency={defaultCurrency}
                getCalculationMethodLabel={getCalculationMethodLabel}
              />
            }
          />
        ))}

        {hasChanges && (
          <div className="bg-background fixed inset-x-0 bottom-0 z-40 border-t p-3 md:left-16 lg:left-60">
            <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
              <span className="text-muted-foreground mr-auto text-sm" role="status">
                {t(
                  changedKeys.length === 1 ? 'pages.clusterAdmin.unsavedChangeCount' : 'pages.clusterAdmin.unsavedChangeCountPlural',
                  { count: changedKeys.length },
                )}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={handleCancel} disabled={saving}>
                <X className="mr-2 h-4 w-4" />
                {t('common.cancel')}
              </Button>
              <Button type="button" size="sm" onClick={() => void handleSave()} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                {saving ? t('common.busy.saving') : t('pages.clusterAdmin.saveChangesButton')}
              </Button>
            </div>
          </div>
        )}
      </div>

      <DevDebugSheet
        title="Business Unit Debug"
        tabs={[
          { key: 'bu', label: 'Business Unit', data: rawResponse, endpoint: `GET /api-system/business-units/${buId}` },
        ]}
      />
    </ClusterAdminLayout>
  );
};

export default BusinessUnitForm;
