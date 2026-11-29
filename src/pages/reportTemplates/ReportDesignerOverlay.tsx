import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ReportDesigner, type HostDataSource, type Report } from '@carmen/report-designer';
import '@carmen/report-designer/style.css';
import { X } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useI18n } from '../../hooks/useI18n';
import type { Lang } from '../../i18n/types';

// โหลดผ่าน React.lazy จากหน้า Edit เท่านั้น: แพ็กเกจ designer (รวม xlsx, html2canvas) ใหญ่
// ไม่ควรเข้า bundle ของหน้าอื่น WASM และฟอนต์เสิร์ฟจาก public/report-designer/ (ดู vendor/README.md)
// Loaded lazily from ReportTemplateEdit only; the designer package is large.

const ASSET_BASE_URL = '/report-designer/';
// onChange ยิงทุกเฟรมตอนลาก จึงหน่วงก่อนเขียนลง formData
const CHANGE_DEBOUNCE_MS = 300;

interface ReportDesignerOverlayProps {
  /** Designer JSON in `content`, or '' to start a blank report. Read once on mount. */
  initialContent: string;
  lang: Lang;
  title: string;
  /** Receives the report as pretty-printed JSON for `content`. */
  onChange: (json: string) => void;
  /** Sources offered in the designer's Data panel; omitted = paste JSON as before. Read on mount. */
  dataSources?: HostDataSource[];
  onClose: () => void;
}

const toJson = (r: Report) => JSON.stringify(r, null, 2);

const ReportDesignerOverlay: React.FC<ReportDesignerOverlayProps> = ({ initialContent, lang, title, onChange, dataSources, onClose }) => {
  const { t } = useI18n();
  // อ่านครั้งเดียว: ReportDesigner ใช้ `report` แค่ตอน mount อยู่แล้ว
  const [initialReport] = React.useState<Report | undefined>(() =>
    initialContent.trim() ? (JSON.parse(initialContent) as Report) : undefined,
  );

  // ReportDesigner wants a stable dataSources identity; the overlay mounts once per open.
  const [sources] = React.useState(dataSources);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<Report | null>(null);

  const flush = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    if (pendingRef.current) onChangeRef.current(toJson(pendingRef.current));
    pendingRef.current = null;
  };

  // ปิดหรือ unmount กลางช่วงหน่วง: เขียนค่าล่าสุดลงฟอร์มก่อน ไม่ให้การแก้ครั้งสุดท้ายหาย
  useEffect(() => flush, []);

  // ล็อกการเลื่อนของหน้าข้างหลังระหว่างเปิด
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const handleChange = useMemo(
    () => (r: Report) => {
      pendingRef.current = r;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, CHANGE_DEBOUNCE_MS);
    },
    [],
  );

  // ปุ่ม Save ใน ribbon ของ designer: เขียนลงฟอร์มทันทีแล้วปิด การบันทึกจริงยังเป็นปุ่ม Save ของหน้า
  const handleSave = useMemo(
    () => (r: Report) => {
      pendingRef.current = r;
      flush();
      onClose();
    },
    [onClose],
  );

  const handleClose = () => {
    flush();
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('pages.reportTemplates.designer.overlayAria')}
      className="fixed inset-0 z-50 flex flex-col bg-background"
    >
      <div className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</span>
        <span className="hidden text-xs text-muted-foreground sm:inline">{t('pages.reportTemplates.designer.overlayHint')}</span>
        <Button type="button" variant="outline" size="sm" onClick={handleClose}>
          <X className="mr-1.5 h-4 w-4" />
          {t('pages.reportTemplates.designer.close')}
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <ReportDesigner
          report={initialReport}
          locale={lang}
          assetBaseUrl={ASSET_BASE_URL}
          onChange={handleChange}
          onSave={handleSave}
          dataSources={sources}
          className="h-full"
        />
      </div>
    </div>,
    document.body,
  );
};

export default ReportDesignerOverlay;
