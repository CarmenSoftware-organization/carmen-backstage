import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useGlobalShortcuts } from '../../../../components/KeyboardShortcuts';
import { useNavigate, Link } from 'react-router-dom';
import { useHandoffParam } from '../../../../hooks/useHandoffParam';
import Layout from '../../../../components/Layout';
import { PageHeader } from '../../../../components/PageHeader';
import subscriptionService from '../../../../services/subscriptionService';
import { getErrorDetail, devLog } from '../../../../utils/errorParser';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Card, CardContent, CardHeader } from '../../../../components/ui/card';
import { Label } from '../../../../components/ui/label';
import { DataTable } from '../../../../components/ui/data-table';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from '../../../../components/ui/sheet';
import { Plus, Filter, X, CreditCard, Download } from 'lucide-react';
import { toast } from 'sonner';
import { SearchInput } from '../../../../components/SearchInput';
import { ListEmptyState } from '../../../../components/ListEmptyState';
import { generateCSV, downloadCSV } from '../../../../utils/csvExport';
import { TableSkeleton } from '../../../../components/TableSkeleton';
import { DevDebugSheet } from '../../../../components/ui/dev-debug-sheet';
import Can from '../../../../components/Can';
import { SubscriptionSummary, type SummaryFilterKey } from './subscriptionManagement/SubscriptionSummary';
import { DeletedLicenseTable, type DeletedViewControl } from './DeletedLicenseTable';
import { buildAdvance, type SubscriptionFilters } from '../../../../shared/tenancy/licenses/subscriptionManagement/buildAdvance';
import { isExpiringSoon } from '../../utils/subscriptionState';
import { daysLeft, isPerpetual } from '../../../../shared/tenancy/licenses/licenseDates';
import { useAuth } from '../../../../context/AuthContext';
import { ClusterPicker, useClusterById } from '../../../../components/ClusterPicker';
import type { ClusterOption } from '../../../../hooks/useClusterSearch';
import { auditColumns } from '../../../../components/auditColumns';
import { hugColumns } from '../../../../utils/hugColumns';
import { normalizeAudit, auditCsvFields } from '../../../../utils/audit';
import { useI18n } from '../../../../hooks/useI18n';
import { useExpiryThresholds } from '../../../../context/ExpiryThresholdContext';
import type { Subscription, SubscriptionState, SubscriptionSummary as SummaryType, PaginateParams } from '../../../../types';
import type { ColumnDef } from '@tanstack/react-table';
import type { TKey } from '../../../../i18n/types';
import { readStoredPerpage } from '../../../../utils/pageRange';
import { useFeature } from '../../../../hooks/useFeature';

// สถานะที่แสดงผล (`state`) ชุดเดียวกับที่ badge ในตารางและการ์ด summary ใช้ — ไม่ใช่ `status` ดิบ
// การกรองแปลงกลับเป็นเงื่อนไขบนคอลัมน์จริงใน `buildAdvance`
const STATE_OPTIONS: SubscriptionState[] = ['active', 'scheduled', 'inactive', 'expired'];
// คอลัมน์ Days Left เรียงด้วย end_date บนสาย — ดู handleSortChange
const DAYS_LEFT_SORT_ID = 'days_left';
// เกินนี้ยุบเป็น +N — เซลล์ต้องสูงเท่าแถวอื่น ไม่ใช่ห่อเป็นก้อนสามบรรทัดเมื่อใบไหนถือหลายกลุ่ม
const MAX_GROUP_CHIPS = 3;

// backend ไม่มี default sort เลย (`orderBy: {}`) ถ้าไม่ส่ง `sort` — ลำดับแถวข้ามหน้าจะไม่นิ่ง
// (phase-b-backend-contract.md §8.3) จึงต้องมีค่านี้เสมอ ไม่ปล่อยให้ตกไปเป็นสตริงว่าง
const DEFAULT_SORT_ID = 'end_date';
const DEFAULT_SORT_DESC = true;
// ...และคอลัมน์เดียวยังไม่ใช่ลำดับสมบูรณ์: สเปก §9 สั่ง backfill ให้ทุก cluster ได้สัญญาที่
// `end_date` ไกล ๆ เท่ากันหมด → แถวที่ค่าเท่ากันจะสลับตำแหน่งระหว่างคำขอของแต่ละหน้า แล้วแถวซ้ำ/
// แถวหายข้ามหน้าโดยไม่มี error ใด ๆ · `id` เป็น primary key จึง unique เสมอและตัดเสมอทุกกรณี
// (backend รับ multi-sort คั่นด้วย `,`/`;` — contract §8.3)
const SORT_TIEBREAKER = 'id:asc';
const DEFAULT_SORT = `${DEFAULT_SORT_ID}:${DEFAULT_SORT_DESC ? 'desc' : 'asc'},${SORT_TIEBREAKER}`;

/**
 * ต่อ tiebreaker ให้ค่า sort **ทุกค่า** ที่ `DataTable` ส่งมา ไม่ใช่เฉพาะค่าเริ่มต้น — เรียงตาม
 * `status` หรือ `subscription_number` ก็มีค่าซ้ำได้เหมือนกัน · ค่าว่าง (header toggle วนกลับมาที่
 * "ไม่เรียง") ตกกลับไปเป็น DEFAULT_SORT ไม่ใช่ส่งสตริงว่างให้ backend
 */
const withTiebreaker = (sort: string): string => {
  const s = sort.trim();
  if (!s) return DEFAULT_SORT;
  const alreadyHasId = s.split(/[;,]/).some((part) => part.trim().startsWith('id:'));
  return alreadyHasId ? s : `${s},${SORT_TIEBREAKER}`;
};

const getStoredJSON = <T,>(key: string, fallback: T): T => {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
};

const fmtDate = (v?: string) => {
  if (!v) return '-';
  const d = new Date(v);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

interface SubscriptionTableProps {
  /**
   * true เมื่อ render อยู่ใต้ License Center (`/licenses`) — เนื้อหาจะไม่ห่อ `<Layout>` ของตัวเอง
   * และไม่แสดง `PageHeader` ของตัวเอง เพราะหน้าแม่ห่อ Layout ให้แล้ว หน้าเดียวห่อ Layout สองชั้นจะ
   * ได้ sidebar ซ้อนกัน ค่าเริ่มต้น false รักษาพฤติกรรมเดิมของสมัยที่ยังมี route แบบเต็มหน้าไว้ทุก
   * อย่าง — route นั้นถูกถอดออกไปแล้ว (ตอนนี้มุมมอง "By subscription" ของ `/licenses` เรียกด้วย
   * `embedded` เสมอ) `embedded=false` จึงเหลือแค่เส้นทางที่เทสต์เดิม `SubscriptionTable.test.tsx`
   * render แบบไม่ส่ง prop นี้ใช้อยู่ ไม่ใช่เส้นทางที่ผู้ใช้จริงเจอ
   */
  embedded?: boolean;
  /** มุมมองใบที่ลบแล้ว (superadmin) — การ์ด "ลบแล้ว" ในแถบสรุปเป็นทางเข้า ดู `DeletedViewControl` */
  deletedView?: DeletedViewControl;
}

const SubscriptionTable: React.FC<SubscriptionTableProps> = ({ embedded = false, deletedView }) => {
  const { t } = useI18n();
  const aiCreditOn = useFeature('license_ai_credit') === 'active';
  const { thresholds } = useExpiryThresholds();
  // Single lookup for every place `state`/`s` (a raw SubscriptionState value) is rendered —
  // the row badge, the filter buttons, the active-filter chips, and the CSV export — so a
  // state can never be named two different ways on the same screen (review I1). `|| s`
  // is a genuine fallback, not a hidden missing key: the union members ('active',
  // 'scheduled', 'inactive', 'expired' — src/types/index.ts) all resolve via common.status.*, and
  // this only fires for a value outside that union (translate() returns '' on a miss).
  const stateLabel = useCallback((s: string) => t(`common.status.${s}` as TKey) || s, [t]);
  const navigate = useNavigate();
  const [items, setItems] = useState<Subscription[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<SummaryType | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  // `?filter=expiring|expired` from the Dashboard attention band: show exactly the set its count
  // described — so it also drops a stored search and cluster filter that would hide part of it.
  const handoffRaw = useHandoffParam('filter');
  const handoff = handoffRaw === 'expiring' || handoffRaw === 'expired' ? handoffRaw : null;
  const storedSearch = handoff ? '' : localStorage.getItem('search_subscriptions') || '';
  const storedStates: SubscriptionState[] =
    handoff === 'expired' ? ['expired'] : handoff === 'expiring' ? [] : getStoredJSON<SubscriptionState[]>('filters_subscription_state', []);
  const storedExpiringSoon = handoff ? handoff === 'expiring' : getStoredJSON<boolean>('filter_subscription_expiring_soon', false);
  const storedCluster = handoff ? '' : localStorage.getItem('filter_subscription_cluster') || '';
  const storedPage = handoff ? 1 : Number(localStorage.getItem('page_subscriptions')) || 1;
  const storedSort = withTiebreaker(localStorage.getItem('sort_subscriptions') || '');

  const [searchTerm, setSearchTerm] = useState(storedSearch);
  const [stateFilter, setStateFilter] = useState<SubscriptionState[]>(storedStates);
  const [expiringSoonFilter, setExpiringSoonFilter] = useState<boolean>(storedExpiringSoon);
  const [clusterFilter, setClusterFilter] = useState<string>(storedCluster);
  const [showFilters, setShowFilters] = useState(false);
  const [rawResponse, setRawResponse] = useState<unknown>(null);

  // รายชื่อ cluster สำหรับตัวกรอง — โหลดเฉพาะเมื่อผู้ใช้อ่าน cluster ได้จริง ด้วยเหตุผลเดียวกับ
  // SubscriptionCard (review C1): ยิงคำขอที่ผู้ใช้ไม่มีสิทธิ์คือการเสี่ยงให้ interceptor เด้งออกจาก
  // ระบบโดยที่หน้าเจ้าของคำขอห้ามไม่ได้
  const { hasPermission } = useAuth();
  const canReadClusters = hasPermission('cluster.read');
  // ชื่อ cluster ของ chip — option ล่าสุดจาก picker ถ้ามี ไม่งั้น hydrate จาก id ที่เก็บไว้เอง
  // (picker อยู่ใน Sheet ที่ unmount ตอนปิด จึงไม่มีใครแจ้งชื่อตอน cold load) · ส่ง '' เมื่อไม่มีสิทธิ์อ่าน
  const [clusterOption, setClusterOption] = useState<ClusterOption | null>(null);
  // option ที่ picker แจ้งมาแล้ว = ไม่ดึงซ้ำ · กลับกัน picker รับแถวนี้ผ่าน knownOption
  const hydratedCluster = useClusterById(canReadClusters ? clusterFilter : '', clusterOption);
  // Escape ขณะ dropdown ของ picker เปิดอยู่ ต้องปิดแค่ dropdown ไม่ปิด Sheet — ใช้ ref ไม่ใช่ state
  const clusterPickerOpenRef = useRef(false);

  const [paginate, setPaginate] = useState<PaginateParams>({
    page: storedPage,
    perpage: readStoredPerpage('perpage_subscription', 10),
    sort: storedSort,
    advance: buildAdvance(
      {
        search: storedSearch,
        states: storedStates,
        expiringSoon: storedExpiringSoon,
        clusterId: storedCluster,
      },
      thresholds.subscription_days,
    ),
  });

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Persist a handed-off filter the way a click would, so a reload keeps showing the same set.
  useEffect(() => {
    if (!handoff) return;
    localStorage.setItem('search_subscriptions', '');
    localStorage.setItem('filters_subscription_state', JSON.stringify(storedStates));
    localStorage.setItem('filter_subscription_expiring_soon', JSON.stringify(storedExpiringSoon));
    localStorage.setItem('filter_subscription_cluster', '');
    localStorage.setItem('page_subscriptions', '1');
    // once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useGlobalShortcuts({
    onSearch: () => searchInputRef.current?.focus(),
  });

  // `summary` มากับ response เดียวกับ `data[]` เสมอตั้งแต่วันแรก (ไม่เหมือน cluster/application ที่
  // เพิ่ง deploy summary ตามหลัง) จึงไม่ต้องมี fallback fetch ที่สอง — summaryLoading/summaryError
  // จึงแค่สะท้อนสถานะของคำขอเดียวกันนี้ตรง ๆ
  const fetchSubscriptions = useCallback(async (params: PaginateParams) => {
    setLoading(true);
    setSummaryLoading(true);
    try {
      const data = await subscriptionService.getAll(params);
      setRawResponse(data);
      const rows = data.data ?? [];
      setItems(rows);
      setTotalRows(data.paginate?.total ?? rows.length);
      setError('');
    } catch (err: unknown) {
      setError(t('pages.subscriptions.loadFailedPrefix') + getErrorDetail(err, t));
      devLog('Error fetching subscriptions:', err);
    } finally {
      setLoading(false);
    }
  }, [t]);

  /**
   * แถบสรุปอ่านจาก endpoint เฉพาะที่ไม่รับตัวกรองเลย ไม่ใช่ `summary` ที่แนบมากับ list
   *
   * `data.summary` ของ list ถูกจำกัดด้วยตัวกรองของคำขอนั้น ซึ่งเป็นคำตอบที่ถูกสำหรับคำถาม "สิ่งที่
   * กำลังดูอยู่มีเท่าไร" แต่ผิดสำหรับแถบที่กดเพื่อกรองได้ — วัดจริง: กรอง expiring_soon แล้ว
   * All 14→1 · Active 11→1 · Expired 3→0 · Deleted 5→0 คลิกแรกจะทำให้การ์ดที่เหลือเป็น 0 หมด
   * แล้วกดกลับไม่ได้ ตัวเลขในแถบจึงต้องนิ่งกับตัวกรองเสมอ (ท่าเดียวกับ FleetCapacity บน /clusters)
   *
   * โหลดครั้งเดียวตอน mount ไม่ผูกกับ `paginate` — ตัวเลขไม่ขึ้นกับตัวกรองอยู่แล้ว การยิงซ้ำทุกครั้ง
   * ที่กรองจึงเป็นคำขอที่ได้คำตอบเดิมเป๊ะ ๆ ส่วนการสร้าง/แก้/ลบสัญญาเกิดที่หน้าอื่นทั้งหมด กลับมา
   * หน้านี้เมื่อไรคอมโพเนนต์ก็ mount ใหม่และได้ตัวเลขสด
   */
  const fetchSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      setSummary(await subscriptionService.getSummary());
      setSummaryError('');
    } catch (err: unknown) {
      setSummaryError(t('pages.subscriptions.summaryLoadFailed'));
      devLog('Error fetching subscription summary:', err);
    } finally {
      setSummaryLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchSubscriptions(paginate);
  }, [fetchSubscriptions, paginate]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // ตัวกรองปัจจุบันทั้งชุด — ทุก handler ส่งเฉพาะสิ่งที่ตัวเองเปลี่ยนผ่าน `over` ที่เหลือมาจาก
  // state ของ render ปัจจุบัน (ค่าถูกเสมอเพราะ handler ถูกสร้างใหม่ทุก render)
  const advanceFor = (over: Partial<SubscriptionFilters> = {}) =>
    buildAdvance(
      {
        search: searchTerm,
        states: stateFilter,
        expiringSoon: expiringSoonFilter,
        clusterId: clusterFilter,
        ...over,
      },
      thresholds.subscription_days,
    );

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    localStorage.setItem('search_subscriptions', value);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      localStorage.setItem('page_subscriptions', '1');
      setPaginate(prev => ({ ...prev, page: 1, advance: advanceFor({ search: value }) }));
    }, 400);
  };

  const handlePaginateChange = ({ page, perpage }: { page: number; perpage: number }) => {
    localStorage.setItem('perpage_subscription', String(perpage));
    localStorage.setItem('page_subscriptions', String(page));
    setPaginate(prev => ({ ...prev, page, perpage }));
  };

  const handleStateFilter = (state: SubscriptionState) => {
    if (expiringSoonFilter) return; // ต้องปิด "ใกล้หมดอายุ" ก่อน — ดู UI disabled state ด้านล่าง
    const next = stateFilter.includes(state)
      ? stateFilter.filter((s) => s !== state)
      : [...stateFilter, state];
    setStateFilter(next);
    localStorage.setItem('filters_subscription_state', JSON.stringify(next));
    localStorage.setItem('page_subscriptions', '1');
    setPaginate(prev => ({ ...prev, page: 1, advance: advanceFor({ states: next }) }));
  };

  const handleExpiringSoonToggle = () => {
    const next = !expiringSoonFilter;
    setExpiringSoonFilter(next);
    // buildAdvance ignores `states` entirely once expiringSoon is on (it forces active) — leaving
    // stateFilter populated would make the Filters badge count a filter that has no effect on
    // the request, so clear it here rather than just disabling its buttons (review B2#4: "what
    // the user sees on screen must equal what's sent to the backend").
    const nextStates = next ? [] : stateFilter;
    if (next) setStateFilter([]);
    localStorage.setItem('filter_subscription_expiring_soon', JSON.stringify(next));
    if (next) localStorage.setItem('filters_subscription_state', JSON.stringify([]));
    localStorage.setItem('page_subscriptions', '1');
    setPaginate(prev => ({ ...prev, page: 1, advance: advanceFor({ states: nextStates, expiringSoon: next }) }));
  };

  const handleClusterFilter = (clusterId: string) => {
    setClusterFilter(clusterId);
    localStorage.setItem('filter_subscription_cluster', clusterId);
    localStorage.setItem('page_subscriptions', '1');
    setPaginate(prev => ({ ...prev, page: 1, advance: advanceFor({ clusterId }) }));
  };

  const handleClearStateFilter = () => {
    setStateFilter([]);
    localStorage.setItem('filters_subscription_state', JSON.stringify([]));
    localStorage.setItem('page_subscriptions', '1');
    setPaginate(prev => ({ ...prev, page: 1, advance: advanceFor({ states: [] }) }));
  };

  const handleClearAllFilters = () => {
    setStateFilter([]);
    setExpiringSoonFilter(false);
    setClusterFilter('');
    localStorage.setItem('filters_subscription_state', JSON.stringify([]));
    localStorage.setItem('filter_subscription_expiring_soon', JSON.stringify(false));
    localStorage.setItem('filter_subscription_cluster', '');
    localStorage.setItem('page_subscriptions', '1');
    setPaginate(prev => ({
      ...prev,
      page: 1,
      advance: advanceFor({ states: [], expiringSoon: false, clusterId: '' }),
    }));
  };

  const activeFilterCount =
    (stateFilter.length > 0 ? 1 : 0) + (expiringSoonFilter ? 1 : 0) + (clusterFilter ? 1 : 0);

  /**
   * การ์ดในแถบสรุปกดเพื่อกรอง — ทุกใบเรียก handler ตัวเดียวกับที่ filter Sheet ใช้ ไม่มีเส้นทาง
   * ที่สองที่แก้ state ตัวกรอง ทั้งสองที่จึงเห็นค่าเดียวกันเสมอและป้ายตัวกรองที่ขึ้นก็ตรงกัน
   */
  const handleSummaryFilter = (key: SummaryFilterKey) => {
    if (key === 'total') return handleClearAllFilters();
    if (key === 'expiring_soon') return handleExpiringSoonToggle();
    handleStateFilter(key); // 'active' | 'expired' — ตรงกับค่าใน SubscriptionState
  };

  // 'total' ติดไฟเมื่อไม่มีตัวกรองไหนเปิดอยู่ = "กำลังดูทั้งหมด" ตรงกับตัวเลขบนการ์ดพอดี
  const summaryActiveKeys: SummaryFilterKey[] = [
    ...(activeFilterCount === 0 ? (['total'] as const) : []),
    ...(expiringSoonFilter ? (['expiring_soon'] as const) : []),
    ...stateFilter.filter((s): s is 'active' | 'expired' => s === 'active' || s === 'expired'),
  ];

  // buildAdvance เมิน `states` ทั้งหมดเมื่อ expiringSoon เปิดอยู่ (บังคับเป็น active แทน) และ
  // handleStateFilter ก็ return ทิ้งตั้งแต่บรรทัดแรก — การ์ดสองใบนี้จึงต้อง**ดู**ว่ากดไม่ได้
  // ไม่ใช่กดแล้วเงียบ เหมือนที่ปุ่มใน Sheet ถูก disabled ไว้ด้วยเหตุผลเดียวกัน
  const summaryDisabledKeys: SummaryFilterKey[] = expiringSoonFilter ? ['active', 'expired'] : [];

  // กดการ์ดกรองระหว่างดูใบที่ลบ = กลับไปตารางปกติที่กรองตามการ์ดนั้น — ถ้าตัวกรองนั้นเปิดอยู่แล้ว
  // แค่กลับเฉย ๆ ไม่ส่งต่อให้ handleSummaryFilter ที่จะ toggle มันปิดทิ้งแทน
  const showingDeleted = !!deletedView?.open;
  const handleSummaryCardFilter = (key: SummaryFilterKey) => {
    if (!showingDeleted) return handleSummaryFilter(key);
    deletedView.onToggle();
    if (!summaryActiveKeys.includes(key)) handleSummaryFilter(key);
  };

  const handleSortChange = (sort: string) => {
    // DataTable's 3-state header toggle can cycle back to "" (unsorted) — never let that
    // through, or the next fetch drops `orderBy` entirely (see DEFAULT_SORT comment above).
    // Every value gets the id tiebreaker, not just the default one.
    const next = withTiebreaker(
      sort.startsWith(`${DAYS_LEFT_SORT_ID}:`) ? sort.replace(DAYS_LEFT_SORT_ID, 'end_date') : sort,
    );
    localStorage.setItem('sort_subscriptions', next);
    localStorage.setItem('page_subscriptions', '1');
    setPaginate(prev => ({ ...prev, sort: next, page: 1 }));
  };

  const handleExport = () => {
    const rows = items.map((item) => ({
      ...item,
      ...auditCsvFields(normalizeAudit(item)),
      state: stateLabel(item.state),
      groups: (item.groups ?? []).map((g) => g.code).join(', '),
    }));
    const csv = generateCSV(rows, [
      { key: 'subscription_number', label: t('pages.subscriptions.subscriptionNumber') },
      { key: 'cluster_name', label: t('common.label.cluster') },
      { key: 'cluster_code', label: t('pages.subscriptions.clusterCode') },
      { key: 'state', label: t('pages.subscriptions.state') },
      { key: 'start_date', label: t('common.field.startDate') },
      { key: 'end_date', label: t('common.field.endDate') },
      { key: 'seat_used', label: t('pages.subscriptions.seatsUsed') },
      { key: 'seat_cap', label: t('pages.subscriptions.seatsCap') },
      { key: 'bu_code', label: t('entity.businessUnit.title') },
      { key: 'bu_name', label: t('pages.subscriptions.businessUnitName') },
      { key: 'groups', label: t('pages.subscriptions.featureGroups') },
      { key: 'feature_count', label: t('pages.subscriptions.featureCount') },
      ...(aiCreditOn ? [{ key: 'ai_credits_per_month' as const, label: t('pages.subscriptions.aiCreditsColumn') }] : []),
      { key: 'created_at', label: t('common.audit.createdAt') },
      { key: 'created_by', label: t('common.audit.createdBy') },
      { key: 'updated_at', label: t('common.audit.updatedAt') },
      { key: 'updated_by', label: t('common.audit.updatedBy') },
    ]);
    downloadCSV(csv, `subscriptions-${new Date().toISOString().slice(0, 10)}.csv`);
    toast.success(t('toast.exported'));
  };

  const columns = useMemo<ColumnDef<Subscription, unknown>[]>(() => {
    // `hideUpdatedOnCard` keeps the mobile-card behaviour identical to before this change.
    const [createdColumn, updatedColumn] = auditColumns<Subscription>({ hideUpdatedOnCard: true, t });
    return [
      {
        accessorKey: 'subscription_number',
        header: t('entity.subscription.title'),
        meta: { card: 'title' },
        cell: ({ row }) => (
          <Link to={`/licenses/subscriptions/${row.original.id}/edit`} className="text-primary hover:underline whitespace-nowrap">
            {row.original.subscription_number}
          </Link>
        ),
      },
      {
        // id คือคีย์ sort บนสาย: `tb_cluster.name` เป็นคีย์แบบจุดที่ QueryParams.orderBy ฝั่ง backend
        // แปลงเป็น `{ tb_cluster: { name } }` ให้ Prisma (แบบเดียวกับคอลัมน์ Cluster ของ /business-units)
        // — cluster_name ไม่ใช่คอลัมน์ของ tb_subscription ส่งชื่อนั้นตรง ๆ backend จะเรียงไม่ได้
        id: 'tb_cluster.name',
        accessorKey: 'cluster_name',
        header: t('common.label.cluster'),
        // mobile card header: both Subscription and Cluster are 'title' — the same dual-title
        // pattern as ClusterManagement's Code+Name columns (data-table.tsx joins multiple title
        // cells with a middot). Cluster must be one of them per the B2 review corrections.
        meta: { card: 'title' },
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span>{row.original.cluster_name}</span>
            <span className="text-xs text-muted-foreground font-mono">{row.original.cluster_code}</span>
          </div>
        ),
      },
      {
        // `bu_code` เป็นคีย์ sort ที่ backend คำนวณให้ (DERIVED_SORT_KEYS ใน subscription.service.ts —
        // เรียงในหน่วยความจำแล้วค่อยตัดหน้า เพราะ BU มาจาก relation to-many ที่ Prisma orderBy ไม่รับ)
        // เซลล์แสดงชื่อเป็นบรรทัดเด่น รหัสเป็นบรรทัดรอง แต่คีย์ sort บนสายยังเป็น bu_code (backend ไม่มีคีย์ชื่อ BU)
        id: 'bu_code',
        accessorKey: 'bu_code',
        header: t('entity.businessUnit.title'),
        // ต่างจาก bu_count เดิมที่ซ่อนบนมือถือ (ตัวเลขล้วนไม่มีบริบท): BU คือคู่สัญญา ไม่ใช่ตัวนับ
        // การ์ดที่ไม่บอกว่าใบนี้ของใครทำให้ต้องเปิดทีละใบเพื่อหา
        cell: ({ row }) =>
          row.original.bu_code ? (
            <div className="min-w-0">
              <div className="truncate font-medium">{row.original.bu_name || row.original.bu_code}</div>
              <div className="text-muted-foreground truncate font-mono text-xs">{row.original.bu_code}</div>
            </div>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          ),
      },
      {
        id: 'state',
        // "State" ไม่ใช่ "Status": ค่าที่แสดงคือ `state` ที่ backend คำนวณให้ และตัวกรองในฟิลเตอร์ชีต
        // ก็ใช้ชุดเดียวกัน — ป้ายสองที่บนจอเดียวกันต้องเรียกของสิ่งเดียวกันด้วยชื่อเดียวกัน (review I1)
        header: t('pages.subscriptions.state'),
        accessorKey: 'state',
        meta: { card: 'badge' },
        // `state` ไม่ใช่คอลัมน์จริง แต่ backend รับเป็นคีย์ sort ที่คำนวณให้ (DERIVED_SORT_KEYS) — ลำดับ
        // asc คือ active → inactive → expired ตามวงจรชีวิต ตรงกับลำดับปุ่มกรอง STATE_OPTIONS ไม่ใช่ตัวอักษร
        cell: ({ row }) => {
          const { state, end_date } = row.original;
          const soon = isExpiringSoon(state, end_date, thresholds.subscription_days);
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {/* No `capitalize` class: the catalog values are already Title Case
                  ('Active'/'Inactive'/'Expired'), and stateLabel is the same lookup the
                  filter buttons/chips and the CSV export use — see the stateLabel comment
                  above for why. */}
              <Badge variant={state === 'active' ? 'success' : 'secondary'}>
                {stateLabel(state)}
              </Badge>
              {soon && <Badge variant="warning">{t('common.state.expiringSoon')}</Badge>}
            </div>
          );
        },
      },
      {
        // กลุ่มคือสิ่งที่ขายจริง (หน้าแก้สัญญาเลือกเป็นกลุ่ม) — ตัวเลข feature_count ล้วนบอกไม่ได้ว่าใบนี้
        // ได้อะไร ยอด feature distinct ย้ายไปอยู่ใน title ของเซลล์ · เรียงไม่ได้: รายการกลุ่มไม่มีลำดับที่มีความหมาย
        id: 'groups',
        header: t('pages.subscriptions.featureGroups'),
        // ชิป flex-wrap ไม่โดน white-space — hugColumns ให้คอลัมน์สุดท้าย w-full ซึ่งบีบคอลัมน์นี้
        // เหลือชิปละบรรทัด · ตอนกล่องกว้างให้ได้ความกว้างเท่าเพดาน max-w-[16rem] ของชิปเอง
        meta: { headerClassName: '@[1340px]:min-w-[16rem]' },
        enableSorting: false,
        cell: ({ row }) => {
          const { groups, feature_count } = row.original;
          const featuresLabel = t('pages.licenseFeatureGroups.featuresOnly', { count: feature_count });
          // ไม่มีฟิลด์ = backend ยังไม่ deploy ตัวที่ส่ง groups — แสดงยอด feature แทนช่องว่างที่ดูเหมือน "ไม่มีกลุ่ม"
          if (!groups) {
            return <span className="text-muted-foreground text-xs tabular-nums">{featuresLabel}</span>;
          }
          if (groups.length === 0) return <span className="text-muted-foreground text-xs">—</span>;
          const shown = groups.slice(0, MAX_GROUP_CHIPS);
          const rest = groups.length - shown.length;
          return (
            <div
              className="flex max-w-[16rem] flex-wrap gap-1"
              title={`${groups.map((g) => g.name).join(', ')} · ${featuresLabel}`}
            >
              {shown.map((g) => (
                <Badge key={g.id} variant="outline" className="font-mono text-[11px] font-normal">
                  {g.code}
                </Badge>
              ))}
              {rest > 0 && (
                <Badge variant="secondary" className="text-[11px] font-normal tabular-nums">
                  +{rest}
                </Badge>
              )}
            </div>
          );
        },
      },
      // ซ่อนทั้งคอลัมน์เมื่อ feature flag `license_ai_credit` ไม่ active
      ...(aiCreditOn
        ? ([
          {
            // ไม่ได้ผูกกับคีย์เรียงฝั่ง backend — ปิดการเรียงไว้ก่อน · 0 = ไม่มีโควตารายเดือน แสดง "—"
            id: 'ai_credits_per_month',
            accessorFn: (r) => r.ai_credits_per_month ?? 0,
            header: t('pages.subscriptions.aiCreditsColumn'),
            enableSorting: false,
            cell: ({ row }) => {
              const n = row.original.ai_credits_per_month ?? 0;
              return n > 0 ? (
                <span className="text-xs tabular-nums">{n.toLocaleString()}</span>
              ) : (
                <span className="text-muted-foreground text-xs">—</span>
              );
            },
          },
          ] as ColumnDef<Subscription, unknown>[])
        : []),
      {
        accessorKey: 'end_date',
        id: 'end_date',
        header: t('pages.subscriptions.period'),
        cell: ({ row }) => (
          <div className="text-[11px] leading-tight text-muted-foreground whitespace-nowrap">
            {fmtDate(row.original.start_date)} → {fmtDate(row.original.end_date)}
          </div>
        ),
      },
      {
        // นับจาก end_date ล้วน ไม่ดู state — ใบ inactive ที่วันยังไม่ถึงก็ยังมีวันเหลือจริง ส่วนป้าย State
        // ข้าง ๆ บอกอยู่แล้วว่าใช้งานได้ไหม · `days_left` ไม่ใช่คีย์ที่ backend รู้จัก handleSortChange
        // แปลงเป็น `end_date` บนสาย (ลำดับเดียวกันเป๊ะ) · เริ่ม asc = ใบที่ใกล้หมดก่อน คือสิ่งที่คนเปิดคอลัมน์นี้หา
        id: DAYS_LEFT_SORT_ID,
        accessorFn: (r) => r.end_date,
        header: t('common.field.daysLeft'),
        sortDescFirst: false,
        cell: ({ row }) => {
          const { state, end_date } = row.original;
          if (isPerpetual(end_date)) {
            return <span className="text-muted-foreground text-xs">{t('common.state.noExpiry')}</span>;
          }
          const left = daysLeft(end_date, new Date());
          if (left < 0) {
            return (
              <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                {t('pages.licenses.expiredDaysAgo', { count: -left })}
              </span>
            );
          }
          // สีเตือนใช้เกณฑ์เดียวกับป้าย "ใกล้หมดอายุ" ในคอลัมน์ State — ห้ามตั้งเกณฑ์ของตัวเอง
          const soon = isExpiringSoon(state, end_date, thresholds.subscription_days);
          return (
            <span className={`text-xs whitespace-nowrap tabular-nums ${soon ? 'text-warning-ink font-medium' : ''}`}>
              {t('common.state.daysLeft', { count: left })}
            </span>
          );
        },
      },
      createdColumn,
      updatedColumn,
    ];
  }, [t, stateLabel, thresholds.subscription_days, aiCreditOn]);
  // คอลัมน์ข้อมูลกว้างเท่าเนื้อหา คอลัมน์ข้อมูลสุดท้ายรับที่ว่างที่เหลือ — ดู utils/hugColumns
  const huggedColumns = useMemo(() => hugColumns(columns), [columns]);
  // No actions column: the only row action would be "Edit", which just duplicates the
  // already-clickable Subscription/Cluster links above — a one-item navigate-only dropdown is
  // redundant chrome. Soft-delete lives on the edit page (the place you decide), and deleted
  // subscriptions are visible/restorable in the superadmin "deleted" view of this tab (review
  // B2#1's "can never surface a soft-deleted subscription" no longer holds).

  // Export + Add Subscription — same buttons regardless of embedded: spec §3.2 requires the
  // subscription view to keep every capability of the standalone `/subscriptions` page when
  // hosted inside License Center, and CSV export is mandatory on every Management page
  // (root CLAUDE.md). Only the `<PageHeader>` chrome around them (title/subtitle/Layout) is
  // embedding-specific — the actions themselves render in both modes.
  const actions = (
    <>
      <Button variant="outline" size="sm" onClick={handleExport} disabled={loading || items.length === 0}>
        <Download className="mr-2 h-4 w-4" />
        {t('common.action.export')}
      </Button>
      <Can permission="subscription.manage">
        <Button size={embedded ? 'sm' : 'default'} onClick={() => navigate('/licenses/subscriptions/new')}>
          <Plus className="mr-2 h-4 w-4" />
          <span className="hidden sm:inline">{t('pages.subscriptions.addSubscription')}</span>
          <span className="sm:hidden">{t('common.action.add')}</span>
        </Button>
      </Can>
    </>
  );

  const content = (
    <div className="space-y-6 sm:space-y-8">
        {/* embedded: ปุ่มย้ายไปอยู่แถวเดียวกับช่องค้นหา (toolbar ชั้นเดียว) แทนแถวลอยของมันเอง */}
        {!embedded && (
          <PageHeader
            title={t('common.label.subscriptions')}
            subtitle={t('pages.subscriptions.subtitle')}
            actions={actions}
          />
        )}

        <SubscriptionSummary
          summary={summary}
          loading={summaryLoading}
          error={summaryError}
          onRetry={fetchSummary}
          onFilter={handleSummaryCardFilter}
          activeKeys={summaryActiveKeys}
          disabledKeys={summaryDisabledKeys}
          onDeletedClick={deletedView?.onToggle}
          deletedActive={showingDeleted}
        />

        {showingDeleted ? (
          <DeletedLicenseTable kind="subscription" onExit={deletedView.onToggle} onChanged={fetchSummary} />
        ) : (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                ref={searchInputRef}
                value={searchTerm}
                onValueChange={handleSearchChange}
                placeholder={t('pages.subscriptions.searchNumber')}
                className="flex-1 sm:max-w-sm"
              />
              <Sheet open={showFilters} onOpenChange={setShowFilters}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm" className="shrink-0">
                    <Filter className="mr-2 h-4 w-4" />
                    {t('common.label.filters')}
                    {activeFilterCount > 0 && (
                      <Badge className="ml-2 h-5 w-5 rounded-full p-0 flex items-center justify-center text-xs">
                        {activeFilterCount}
                      </Badge>
                    )}
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="right"
                  className="w-full sm:max-w-sm p-4 sm:p-6"
                  onEscapeKeyDown={(e) => { if (clusterPickerOpenRef.current) e.preventDefault(); }}
                >
                  <SheetHeader>
                    <SheetTitle>{t('common.label.filters')}</SheetTitle>
                    <SheetDescription>{t('pages.subscriptions.filterDescription')}</SheetDescription>
                  </SheetHeader>
                  <div className="mt-6 space-y-6 px-1">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        {/* ป้ายชุดเดียวกับ badge ในตาราง: กรองด้วย `state` (สถานะที่แสดงผล)
                            ไม่ใช่ `status` ดิบ — review I1 */}
                        <span className="text-sm font-medium">{t('pages.subscriptions.state')}</span>
                        {stateFilter.length > 0 && (
                          <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={handleClearStateFilter}>
                            {t('common.action.clear')}
                          </Button>
                        )}
                      </div>
                      {expiringSoonFilter && (
                        <p className="text-xs text-muted-foreground">
                          {t('pages.subscriptions.lockedToActive')}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1">
                        {STATE_OPTIONS.map((s) => (
                          <Button
                            key={s}
                            variant={stateFilter.includes(s) ? 'default' : 'outline'}
                            size="sm"
                            className="h-7 text-xs"
                            disabled={expiringSoonFilter}
                            onClick={() => handleStateFilter(s)}
                          >
                            {stateLabel(s)}
                          </Button>
                        ))}
                      </div>
                    </div>
                    {canReadClusters && (
                      <div className="space-y-3">
                        <Label htmlFor="cluster-filter" className="text-sm font-medium">{t('common.label.cluster')}</Label>
                        <ClusterPicker
                          id="cluster-filter"
                          value={clusterFilter}
                          knownOption={hydratedCluster.option}
                          canSearch={canReadClusters}
                          pinned={[{ value: '', label: t('pages.subscriptions.allClusters') }]}
                          onOpenChange={(o) => { clusterPickerOpenRef.current = o; }}
                          onChange={(id, option) => {
                            setClusterOption(option);
                            if (id !== clusterFilter) handleClusterFilter(id);
                          }}
                        />
                      </div>
                    )}
                    <div className="space-y-3">
                      <span className="text-sm font-medium">{t('pages.subscriptions.expiry')}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="expiringSoon"
                          checked={expiringSoonFilter}
                          onChange={handleExpiringSoonToggle}
                          className="h-4 w-4 rounded border-input"
                        />
                        <Label htmlFor="expiringSoon" className="text-sm text-muted-foreground cursor-pointer">
                          {t('common.state.expiringWithinDays', { days: thresholds.subscription_days })}
                        </Label>
                      </div>
                    </div>
                    {activeFilterCount > 0 && (
                      <Button variant="outline" size="sm" className="w-full" onClick={handleClearAllFilters}>
                        {t('common.action.clearAllFilters')}
                      </Button>
                    )}
                  </div>
                </SheetContent>
              </Sheet>
              {embedded && <div className="ml-auto flex items-center gap-2">{actions}</div>}
            </div>
            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">{t('common.action.filtersLabel')}</span>
                {expiringSoonFilter ? (
                  <Badge variant="secondary" className="text-xs gap-1 pr-1">
                    {t('common.state.expiringSoon')}
                    <button onClick={handleExpiringSoonToggle} className="ml-0.5 hover:text-foreground">
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : (
                  stateFilter.map((s) => (
                    <Badge key={s} variant="secondary" className="text-xs gap-1 pr-1">
                      {stateLabel(s)}
                      <button onClick={() => handleStateFilter(s)} className="ml-0.5 hover:text-foreground">
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))
                )}
                {clusterFilter && (
                  <Badge variant="secondary" className="text-xs gap-1 pr-1">
                    {((clusterOption?.id === clusterFilter ? clusterOption : null) ?? hydratedCluster.option)?.name ?? clusterFilter}
                    <button
                      onClick={() => handleClusterFilter('')}
                      className="ml-0.5 hover:text-foreground"
                      aria-label={t('pages.subscriptions.clearClusterFilter')}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                <button onClick={handleClearAllFilters} className="text-xs text-muted-foreground hover:text-foreground underline">
                  {t('common.action.clearAll')}
                </button>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {error && <div className="text-sm text-destructive-ink bg-destructive/10 p-3 rounded-md" role="alert">{error}</div>}

            {!error && items.length === 0 && !loading ? (
              <ListEmptyState
                searchTerm={searchTerm}
                activeFilterCount={activeFilterCount}
                icon={CreditCard}
                emptyTitle={t('pages.subscriptions.emptyTitle')}
                emptyDescription={t('pages.subscriptions.emptyDescription')}
                addAction={
                  <Can permission="subscription.manage">
                    <Button size="sm" onClick={() => navigate('/licenses/subscriptions/new')}>
                      <Plus className="mr-2 h-4 w-4" />
                      {t('pages.subscriptions.addSubscription')}
                    </Button>
                  </Can>
                }
              />
            ) : !error ? (
              <div className="relative @container">
                {loading && items.length === 0 ? (
                  <TableSkeleton columns={columns.length + 1} rows={paginate.perpage || 10} />
                ) : (
                  <>
                    {loading && (
                      <div className="absolute inset-0 bg-background/50 flex items-center justify-center z-10" role="status" aria-label={t('pages.subscriptions.loading')}>
                        <div className="text-muted-foreground">{t('pages.subscriptions.loadingEllipsis')}</div>
                      </div>
                    )}
                    <DataTable
                      columns={huggedColumns}
                      data={items}
                      serverSide
                      tableLayout="auto"
                      totalRows={totalRows}
                      page={paginate.page}
                      perpage={paginate.perpage}
                      onPaginateChange={handlePaginateChange}
                      onSortChange={handleSortChange}
                      defaultSort={{ id: DEFAULT_SORT_ID, desc: DEFAULT_SORT_DESC }}
                    />
                  </>
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>
        )}
    </div>
  );

  const debugSheet = (
    <DevDebugSheet title="API Response" endpoint="GET /api-system/backstage/subscriptions" data={rawResponse} />
  );

  if (embedded) {
    return (
      <>
        {content}
        {debugSheet}
      </>
    );
  }

  return (
    <Layout>
      {content}
      {debugSheet}
    </Layout>
  );
};

export default SubscriptionTable;
