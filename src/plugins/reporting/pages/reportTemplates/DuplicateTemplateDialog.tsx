import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Badge } from '../../../../components/ui/badge';
import { Label } from '../../../../components/ui/label';
import reportTemplateService, { type ReportTemplate } from '../../../../services/reportTemplateService';
import { convertedDuplicatePayload, duplicatePayload } from '../../utils/reportTemplatePayload';
import { templateFormat } from '../../utils/designerReport';
import { convertFrxToXml, FrxConvertError, type ConversionIssue } from '../../carmenReportDesigner/convert/frx';
import { getErrorCode } from '../../../../utils/errorParser';
import { reportTemplateErrorDetail } from './formatErrors';
import { useI18n } from '../../../../hooks/useI18n';

interface Props {
  /** เปิดเมื่อไม่เป็น null — id ของ template ต้นฉบับ */
  templateId: string | null;
  sourceName: string;
  onOpenChange: (open: boolean) => void;
}

export function DuplicateTemplateDialog({ templateId, sourceName, onOpenChange }: Props) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const open = templateId !== null;
  // sourceName is read at seed time only, so a parent refetch while open cannot reset the form
  const sourceNameRef = useRef(sourceName);
  sourceNameRef.current = sourceName;
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState('');
  const [source, setSource] = useState<ReportTemplate | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [convert, setConvert] = useState(true);
  const [converted, setConverted] = useState<{ xml: string; issues: ConversionIssue[]; count: number } | null>(null);
  const [convertError, setConvertError] = useState('');

  // ตั้งชื่อเริ่มต้นใหม่ + โหลดต้นฉบับทุกครั้งที่เปิด (ต้องรู้ format ก่อน submit เพื่อแสดงตัวเลือกแปลง)
  useEffect(() => {
    if (templateId === null) return;
    setName(`${sourceNameRef.current} ${t('pages.reportTemplates.duplicate.copySuffix')}`);
    setNameError('');
    setSource(null);
    setConverted(null);
    setConvertError('');
    setConvert(true);
    setLoadingSource(true);
    let cancelled = false;
    reportTemplateService.getById(templateId)
      .then((res) => { if (!cancelled) setSource((res?.data ?? res) as ReportTemplate); })
      .catch((err: unknown) => { if (!cancelled) toast.error(reportTemplateErrorDetail(err, t)); })
      .finally(() => { if (!cancelled) setLoadingSource(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId]);

  const isFastReport = !!source && templateFormat(source) === 'fastreport';
  const willConvert = isFastReport && convert;
  const reviewing = converted !== null;
  const canSubmit = name.trim().length > 0 && !busy && !!source;

  const create = async (payload: Partial<ReportTemplate>) => {
    const created = await reportTemplateService.create(payload);
    const newId = (created?.data ?? created)?.id as string | undefined;
    toast.success(t('pages.reportTemplates.duplicate.done', { name: name.trim() }));
    onOpenChange(false);
    navigate(newId ? `/report-templates/${newId}/edit` : '/report-templates');
  };

  const submit = async () => {
    if (!source || !canSubmit) return;
    setNameError('');
    setConvertError('');
    // ขั้น A: แปลงแล้วแสดงสรุป — ยังไม่สร้างอะไร
    if (willConvert && !reviewing) {
      try {
        const r = convertFrxToXml(source.content, { name: name.trim(), dialogXml: source.dialog });
        setConverted({ xml: r.xml, issues: r.issues, count: r.elementCount });
      } catch (err: unknown) {
        if (err instanceof FrxConvertError) {
          setConvertError(t('pages.reportTemplates.duplicate.convertFailed', { detail: err.message }));
        } else {
          toast.error(reportTemplateErrorDetail(err, t));
        }
      }
      return;
    }
    setBusy(true);
    try {
      const payload = willConvert && converted
        ? convertedDuplicatePayload(source, name, converted.xml)
        : duplicatePayload(source, name);
      await create(payload);
    } catch (err: unknown) {
      if (getErrorCode(err) === 'REPORT_TEMPLATE_NAME_ALREADY_EXISTS') {
        setNameError(t('pages.reportTemplates.duplicate.nameTaken'));
        setConverted(null);
      } else {
        toast.error(reportTemplateErrorDetail(err, t));
      }
    } finally {
      setBusy(false);
    }
  };

  const warnings = converted ? converted.issues.filter((i) => i.level === 'warning').length : 0;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent className={reviewing ? 'sm:max-w-2xl' : undefined}>
        <DialogHeader>
          <DialogTitle>{t('pages.reportTemplates.duplicate.title')}</DialogTitle>
          <DialogDescription>{t('pages.reportTemplates.duplicate.inactiveNote')}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => { e.preventDefault(); void submit(); }}
        >
          <Label htmlFor="duplicate-template-name">{t('pages.reportTemplates.duplicate.nameLabel')}</Label>
          <Input
            id="duplicate-template-name"
            value={name}
            onChange={(e) => { setName(e.target.value); setNameError(''); }}
            aria-invalid={!!nameError}
            disabled={reviewing}
          />
          {nameError && <p className="text-destructive-ink text-xs">{nameError}</p>}
          {loadingSource && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t('pages.reportTemplates.duplicate.loadingSource')}
            </p>
          )}
          {isFastReport && !reviewing && (
            <label className="flex items-center gap-2 pt-1 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={convert}
                onChange={(e) => { setConvert(e.target.checked); setConvertError(''); }}
              />
              {t('pages.reportTemplates.duplicate.convertLabel')}
            </label>
          )}
          {convertError && <p className="text-destructive-ink text-xs">{convertError}</p>}
        </form>
        {converted && (
          <div className="space-y-2">
            <p className="text-sm">
              {t('pages.reportTemplates.duplicate.convertSummary', { count: converted.count, warnings })}
            </p>
            {converted.issues.length > 0 && (
              <ul className="max-h-64 space-y-2 overflow-y-auto rounded-md border p-2">
                {converted.issues.map((i, idx) => (
                  <li key={idx} className="space-y-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={i.level === 'warning' ? 'warning' : 'info'}>
                        {t(i.level === 'warning' ? 'pages.reportTemplates.duplicate.levelWarning' : 'pages.reportTemplates.duplicate.levelInfo')}
                      </Badge>
                      {(i.band || i.element) && (
                        <span className="text-xs text-muted-foreground">{[i.band, i.element].filter(Boolean).join(' / ')}</span>
                      )}
                    </div>
                    <p>{i.message}</p>
                    {i.original && (
                      <p className="break-all font-mono text-[11px] text-muted-foreground">{i.original}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          {reviewing ? (
            <Button type="button" variant="outline" onClick={() => setConverted(null)} disabled={busy}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t('pages.reportTemplates.duplicate.back')}
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              {t('common.cancel')}
            </Button>
          )}
          <Button onClick={() => void submit()} disabled={!canSubmit}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Copy className="mr-2 h-4 w-4" />}
            {t(reviewing ? 'pages.reportTemplates.duplicate.convertAnyway' : 'pages.reportTemplates.duplicate.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
