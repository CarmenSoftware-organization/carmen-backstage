import { useCallback, useEffect, useState } from 'react';
import reportTemplateService from '../../../../services/reportTemplateService';
import { devLog } from '../../../../utils/errorParser';

export interface ReportGroupOption {
  name: string;
  count: number;
}

const PERPAGE = 100;
// template เป็นชุดที่คัดมาแล้ว (หลักสิบ–ร้อย) — เพดานกันลูปไม่จบถ้า paginate เพี้ยน
const MAX_PAGES = 20;
const ADVANCE = JSON.stringify({ where: { template_type: 'list', deleted_at: null } });

type Row = { report_group?: string | null };

// envelope ซ้อนไม่แน่นอน — แกะแบบเดียวกับ handleBackupAll ของ ReportTemplateManagement
function unwrapPage(res: any): { items: Row[]; total: number | undefined } {
  const inner = res?.data?.data ?? res?.data ?? res;
  const items = Array.isArray(inner) ? inner : (inner?.data ?? []);
  const pag = inner?.paginate ?? res?.data?.paginate ?? res?.paginate;
  return { items: Array.isArray(items) ? items : [], total: pag?.total };
}

/**
 * รายชื่อ report_group ที่ list template ใช้อยู่ + จำนวน template ต่อกลุ่ม
 * backend ไม่มี endpoint distinct groups — ไล่หน้า list endpoint แล้วรวมเอง (spec Part 2)
 * `enabled: false` หยุดยิง แต่ไม่ล้างผลเดิม
 */
export function useReportGroups(enabled: boolean): {
  groups: ReportGroupOption[];
  loading: boolean;
  error: boolean;
  retry: () => void;
} {
  const [groups, setGroups] = useState<ReportGroupOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || loaded) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    (async () => {
      try {
        const counts = new Map<string, number>();
        let seen = 0;
        for (let page = 1; page <= MAX_PAGES; page++) {
          const res = await reportTemplateService.getAll({ page, perpage: PERPAGE, advance: ADVANCE });
          if (cancelled) return;
          const { items, total } = unwrapPage(res);
          for (const row of items) {
            const name = (row.report_group ?? '').trim();
            if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
          }
          seen += items.length;
          if (items.length === 0 || seen >= (total ?? seen)) break;
        }
        setGroups(
          Array.from(counts, ([name, count]) => ({ name, count })).sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
        setLoaded(true);
      } catch (err) {
        if (cancelled) return;
        devLog('useReportGroups', err);
        setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, loaded, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { groups, loading, error, retry };
}
