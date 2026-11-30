import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import reportTemplateService, { type ReportTemplate } from '../../services/reportTemplateService';
import { duplicatePayload } from '../../utils/reportTemplatePayload';
import { getErrorCode } from '../../utils/errorParser';
import { reportTemplateErrorDetail } from './formatErrors';
import { useI18n } from '../../hooks/useI18n';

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
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState('');

  // ตั้งชื่อเริ่มต้นใหม่ทุกครั้งที่เปิด
  useEffect(() => {
    if (templateId !== null) {
      setName(`${sourceName} ${t('pages.reportTemplates.duplicate.copySuffix')}`);
      setNameError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, sourceName]);

  const canSubmit = name.trim().length > 0 && !busy;

  const submit = async () => {
    if (!templateId || !canSubmit) return;
    setBusy(true);
    setNameError('');
    try {
      const res = await reportTemplateService.getById(templateId);
      const source = (res?.data ?? res) as ReportTemplate;
      const created = await reportTemplateService.create(duplicatePayload(source, name));
      const newId = (created?.data ?? created)?.id as string | undefined;
      toast.success(t('pages.reportTemplates.duplicate.done', { name: name.trim() }));
      onOpenChange(false);
      navigate(newId ? `/report-templates/${newId}/edit` : '/report-templates');
    } catch (err: unknown) {
      if (getErrorCode(err) === 'REPORT_TEMPLATE_NAME_ALREADY_EXISTS') {
        setNameError(t('pages.reportTemplates.duplicate.nameTaken'));
      } else {
        toast.error(reportTemplateErrorDetail(err, t));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent>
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
          />
          {nameError && <p className="text-destructive-ink text-xs">{nameError}</p>}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Copy className="mr-2 h-4 w-4" />}
            {t('pages.reportTemplates.duplicate.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
