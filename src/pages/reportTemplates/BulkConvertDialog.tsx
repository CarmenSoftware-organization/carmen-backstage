import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Loader2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import {
  bulkConvertToV2,
  issueCsvRows,
  listFastReportTemplates,
  v2NameOf,
  type BulkConvertOutcome,
  type BulkConvertResult,
  type BulkConvertSource,
} from '../../utils/reportTemplateBulkConvert';
import { downloadCSV, generateCSV } from '../../utils/csvExport';
import { reportTemplateErrorDetail } from './formatErrors';
import { useI18n } from '../../hooks/useI18n';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** เรียกตอนปิดหลังรันจบ — ให้หน้า list refetch */
  onFinished: () => void;
  /** แปลงเฉพาะรายการนี้ (เมนูของแถว) — ไม่ส่ง = รวบ FastReport ทุกตัวจาก server */
  items?: BulkConvertSource[];
}

type Phase = 'listing' | 'confirm' | 'running' | 'summary';

const OUTCOME_BADGE: Record<BulkConvertOutcome, 'success' | 'secondary' | 'destructive'> = {
  created: 'success',
  skipped: 'secondary',
  conflict: 'destructive',
  failed: 'destructive',
  error: 'destructive',
};

const OUTCOME_KEY = {
  created: 'pages.reportTemplates.bulkConvert.outcomeCreated',
  skipped: 'pages.reportTemplates.bulkConvert.outcomeSkipped',
  conflict: 'pages.reportTemplates.bulkConvert.outcomeConflict',
  failed: 'pages.reportTemplates.bulkConvert.outcomeFailed',
  error: 'pages.reportTemplates.bulkConvert.outcomeError',
} as const;

const warningCount = (r: BulkConvertResult) => r.issues.filter((i) => i.level === 'warning').length;

export function BulkConvertDialog({ open, onOpenChange, onFinished, items: givenItems }: Props) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>('listing');
  const [items, setItems] = useState<BulkConvertSource[]>([]);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<BulkConvertResult[]>([]);

  // นับ FastReport ใหม่ทุกครั้งที่เปิด
  useEffect(() => {
    if (!open) return;
    setPhase('listing');
    setItems([]);
    setResults([]);
    setProgress({ done: 0, total: 0 });
    if (givenItems) {
      setItems(givenItems);
      setPhase('confirm');
      return;
    }
    let cancelled = false;
    listFastReportTemplates()
      .then((list) => {
        if (cancelled) return;
        setItems(list);
        setPhase('confirm');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        toast.error(reportTemplateErrorDetail(err, t));
        onOpenChange(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const counts = useMemo(() => {
    const c = { created: 0, withWarnings: 0, skipped: 0, conflict: 0, failed: 0, error: 0 };
    for (const r of results) {
      c[r.outcome] += 1;
      if (r.outcome === 'created' && warningCount(r) > 0) c.withWarnings += 1;
    }
    return c;
  }, [results]);

  const run = async () => {
    setPhase('running');
    setProgress({ done: 0, total: items.length });
    const out = await bulkConvertToV2(
      items,
      (done, total) => setProgress({ done, total }),
      (err) => reportTemplateErrorDetail(err, t),
    );
    setResults(out);
    setPhase('summary');
    const problems = out.filter((r) => r.outcome === 'conflict' || r.outcome === 'failed' || r.outcome === 'error').length;
    const created = out.filter((r) => r.outcome === 'created').length;
    const skipped = out.filter((r) => r.outcome === 'skipped').length;
    if (problems > 0) toast.warning(t('pages.reportTemplates.bulkConvert.partialToast', { created, problems }));
    else toast.success(t('pages.reportTemplates.bulkConvert.doneToast', { created, skipped }));
  };

  const downloadIssues = () => {
    const csv = generateCSV(issueCsvRows(results), [
      { key: 'template', label: t('pages.reportTemplates.bulkConvert.csvTemplate') },
      { key: 'outcome', label: t('pages.reportTemplates.bulkConvert.csvOutcome') },
      { key: 'band', label: t('pages.reportTemplates.bulkConvert.csvBand') },
      { key: 'element', label: t('pages.reportTemplates.bulkConvert.csvElement') },
      { key: 'level', label: t('pages.reportTemplates.bulkConvert.csvLevel') },
      { key: 'message', label: t('pages.reportTemplates.bulkConvert.csvMessage') },
      { key: 'original', label: t('pages.reportTemplates.bulkConvert.csvOriginal') },
    ]);
    downloadCSV(csv, `fastreport-v2-conversion-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const handleOpenChange = (next: boolean) => {
    // ระหว่างรันห้ามปิด — สรุปผลครึ่งทางจะหาย
    if (phase === 'running') return;
    if (!next && phase === 'summary') onFinished();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={phase === 'summary' ? 'sm:max-w-3xl' : undefined}>
        <DialogHeader>
          <DialogTitle>{t('pages.reportTemplates.bulkConvert.title')}</DialogTitle>
          {phase === 'confirm' && (
            <DialogDescription>
              {givenItems && items.length === 1
                ? t('pages.reportTemplates.bulkConvert.confirmOne', { name: v2NameOf(items[0].name) })
                : items.length > 0
                ? t('pages.reportTemplates.bulkConvert.confirm', { count: items.length })
                : t('pages.reportTemplates.bulkConvert.none')}
            </DialogDescription>
          )}
        </DialogHeader>

        {phase === 'listing' && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('pages.reportTemplates.bulkConvert.listing')}
          </p>
        )}

        {phase === 'running' && (
          <p className="flex items-center gap-2 text-sm" role="status" aria-live="polite">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('pages.reportTemplates.bulkConvert.progress', progress)}
          </p>
        )}

        {phase === 'summary' && (
          <div className="space-y-3">
            <p className="text-sm">{t('pages.reportTemplates.bulkConvert.summary', counts)}</p>
            <div className="max-h-80 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t('pages.reportTemplates.bulkConvert.colName')}</th>
                    <th className="px-3 py-2 font-medium">{t('pages.reportTemplates.bulkConvert.colOutcome')}</th>
                    <th className="px-3 py-2 text-right font-medium">{t('pages.reportTemplates.bulkConvert.colWarnings')}</th>
                    <th className="px-3 py-2 font-medium">{t('pages.reportTemplates.bulkConvert.colDetail')}</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.sourceId} className="border-t align-top">
                      <td className="px-3 py-2">
                        {r.outcome === 'created' && r.newId ? (
                          <Link to={`/report-templates/${r.newId}/edit`} className="text-primary hover:underline">
                            {r.v2Name}
                          </Link>
                        ) : (
                          r.v2Name
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant={OUTCOME_BADGE[r.outcome]}>{t(OUTCOME_KEY[r.outcome])}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.outcome === 'created' ? warningCount(r) : ''}</td>
                      <td className="break-words px-3 py-2 text-xs text-muted-foreground">
                        {r.outcome === 'skipped'
                          ? t('pages.reportTemplates.bulkConvert.skippedDetail')
                          : r.outcome === 'conflict'
                            ? t('pages.reportTemplates.bulkConvert.conflictDetail', { name: r.v2Name })
                            : r.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <DialogFooter className="flex-wrap gap-2">
          {phase === 'summary' ? (
            <>
              <Button type="button" variant="outline" onClick={downloadIssues}>
                <Download className="mr-2 h-4 w-4" />
                {t('pages.reportTemplates.bulkConvert.downloadCsv')}
              </Button>
              <Button type="button" onClick={() => handleOpenChange(false)}>
                {t('pages.reportTemplates.bulkConvert.close')}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={phase === 'running'}>
                {t('common.cancel')}
              </Button>
              <Button type="button" onClick={() => void run()} disabled={phase !== 'confirm' || items.length === 0}>
                {phase === 'running' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                {t('pages.reportTemplates.bulkConvert.start')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
