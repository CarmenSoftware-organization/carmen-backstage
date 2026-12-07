import { Plug } from 'lucide-react';
import { CoverageCard, type CoverageRowItem } from './CoverageCard';
import { fmtCoverageRange } from '../../../../../shared/tenancy/licenses/licenseDates';
import { useI18n } from '../../../../../hooks/useI18n';
import { useExpiryThresholds } from '../../../../../context/ExpiryThresholdContext';
import type { InterfaceRow } from '../../../hooks/useClusterInterfaceLicenses';

export interface InterfaceLicensesCardProps {
  rows: InterfaceRow[];
  failedBus: { id: string; name?: string; code?: string }[];
  loading: boolean;
  clusterId: string;
  onRetry: () => void;
  now?: Date;
}

/**
 * ใบสิทธิ์ interface ทุกใบใน cluster — **ใบไหนคุ้มครองอยู่ ตัดสินจาก `in_force` ของ backend**
 * ใบที่วันยังไม่หมดแต่ `in_force=false` คือ "ถูกครอบด้วยสัญญาหลัก" ห้ามคำนวณจากวันที่เอง
 * แถวลิงก์ไปแท็บ Licenses ของ BU ในเชลล์ cluster-admin — ไม่ใช่ `/licenses/interface/:id/edit`
 * ซึ่งบังคับ `subscription.read`
 */
export function InterfaceLicensesCard({ rows, failedBus, loading, clusterId, onRetry, now = new Date() }: InterfaceLicensesCardProps) {
  const { t } = useI18n();
  const { thresholds } = useExpiryThresholds();

  // วาดเฉพาะใบที่ `in_force` — ใบที่หมด/ถูกครอบ/ยังไม่เริ่ม เหลือแค่ตัวนับบนหัวการ์ด (ผู้ใช้เคาะไว้)
  const items: CoverageRowItem[] = rows.filter((r) => r.license.in_force).map(({ bu, license: l }) => {
    const buLabel = bu.name || bu.code || t('pages.clusterAdmin.unnamed');
    return {
      id: l.id,
      start_date: l.start_date,
      end_date: l.end_date,
      live: l.in_force,
      primary: (
        <>
          {l.group?.code ?? l.license_feature_group_id}{' '}
          <span className="text-muted-foreground">· {l.license_number}</span>
        </>
      ),
      secondary: `${l.group?.name ?? ''} · ${fmtCoverageRange(l.start_date, l.end_date, t('common.state.noExpiry'))}`,
      href: `/cluster-admin/${clusterId}/business-units/${bu.id}/edit?tab=licenses`,
      ariaLabel: t('pages.clusterAdmin.openBusinessUnitLicences', { name: bu.name || buLabel }),
      group: { key: bu.id, label: bu.name && bu.code ? `${bu.name} (${bu.code})` : buLabel },
    };
  });

  return (
    <CoverageCard
      icon={Plug}
      label={t('pages.clusterAdmin.coverageInterfaceLabel')}
      items={items}
      totalCount={rows.length}
      loading={loading}
      partialFailText={failedBus.length > 0 ? t('pages.clusterAdmin.coverageLoadFailedPartial', { count: failedBus.length }) : undefined}
      emptyText={t('pages.clusterAdmin.noInterfaceLicensesInCluster')}
      onRetry={onRetry}
      soonDays={thresholds.interface_days}
      now={now}
    />
  );
}
