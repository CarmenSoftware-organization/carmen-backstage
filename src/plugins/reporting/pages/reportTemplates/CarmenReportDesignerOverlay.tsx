import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CarmenReportDesigner, type HostDataSource, type Report } from '../../carmenReportDesigner';
import type { ReportParams } from '../../carmenReportDesigner/engine/params';
import { parseReportContent, serializeReportXml } from '../../carmenReportDesigner/engine/xml';
import { Check, X } from 'lucide-react';
import { Button } from '../../../../components/ui/button';
import { ConfirmDialog } from '../../../../components/ui/confirm-dialog';
import { useI18n } from '../../../../hooks/useI18n';
import type { Lang } from '../../../../i18n/types';

// โหลดผ่าน React.lazy จากหน้า Edit เท่านั้น: designer (src/plugins/reporting/carmenReportDesigner รวม exceljs, html2canvas) ใหญ่
// ไม่ควรเข้า bundle ของหน้าอื่น ฟอนต์ Sarabun เสิร์ฟจาก public/report-designer/fonts/
// Loaded lazily from ReportTemplateEdit only; the designer is large.

const ASSET_BASE_URL = '/report-designer/';
// onChange ยิงทุกเฟรมตอนลาก จึงหน่วงก่อนเขียนลง formData
const CHANGE_DEBOUNCE_MS = 300;

interface ReportDesignerOverlayProps {
  /** CarmenReport XML (or legacy designer JSON) in `content`, or '' to start a blank report. Read once on mount. */
  initialContent: string;
  lang: Lang;
  title: string;
  /** Receives the report as CarmenReport XML for `content`. */
  onChange: (xml: string) => void;
  /** Sources offered in the designer's Data panel; omitted = paste JSON as before. Read on mount. */
  dataSources?: HostDataSource[];
  /** List templates: the `source_name`; the designer marks/shows the main source under it. Read on mount. */
  mainSourceName?: string;
  /** Other list templates offered as dataset sources in the Data panel. */
  datasetOptions?: { id: string; name: string }[];
  /** Subreport pickers; the host passes stable (memoized) functions. */
  loadSubreportOptions?: () => Promise<{ id: string; name: string }[]>;
  loadSubreport?: (id: string) => Promise<Report | null>;
  /** FRX source pickers for attaching converter notes; stable (memoized) functions. */
  loadFrxSourceOptions?: () => Promise<{ id: string; name: string }[]>;
  loadFrxSource?: (id: string) => Promise<{ name: string; content: string; dialog?: string } | null>;
  /** Dialog control names (no `Param.` prefix) offered as tags in the Data panel. */
  parameterNames?: string[];
  /** Preview-only values by full key (`Param.DateFrom`, `BU.HotelName`). */
  previewParameters?: ReportParams;
  /** Save & close: the edits are already in `content` (via onChange); just close. */
  onClose: () => void;
  /** Cancel: put `content` back to what it was when the designer opened, then close. */
  onCancel: () => void;
}

const toXml = (r: Report) => serializeReportXml(r);

const CarmenReportDesignerOverlay: React.FC<ReportDesignerOverlayProps> = ({ initialContent, lang, title, onChange, dataSources, mainSourceName, datasetOptions, loadSubreportOptions, loadSubreport, loadFrxSourceOptions, loadFrxSource, parameterNames, previewParameters, onClose, onCancel }) => {
  const { t } = useI18n();
  // อ่านครั้งเดียว: CarmenReportDesigner ใช้ `report` แค่ตอน mount อยู่แล้ว
  const [initialReport] = React.useState<Report | undefined>(() =>
    initialContent.trim() ? parseReportContent(initialContent) : undefined,
  );

  // CarmenReportDesigner wants a stable dataSources identity; the overlay mounts once per open.
  const [sources] = React.useState(dataSources);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<Report | null>(null);
  // มีการแก้ตั้งแต่เปิดไหม (ใช้ตัดสินว่ากด ยกเลิก ต้องถามยืนยันก่อนหรือไม่)
  const dirtyRef = useRef(false);
  // ยกเลิกแล้ว: ห้าม flush ตอน unmount ไม่งั้นค่าที่เพิ่งทิ้งจะถูกเขียนกลับเข้าฟอร์ม
  const discardedRef = useRef(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const flush = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    if (discardedRef.current) return;
    if (pendingRef.current) onChangeRef.current(toXml(pendingRef.current));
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
      dirtyRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, CHANGE_DEBOUNCE_MS);
    },
    [],
  );

  // ปุ่ม "บันทึกและปิด" (ribbon และแถบหัว): เขียนลงฟอร์มทันทีแล้วปิด การบันทึกจริงยังเป็นปุ่ม Save ของหน้า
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

  const discard = () => {
    discardedRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pendingRef.current = null;
    onCancel();
  };

  // ปุ่ม "ยกเลิก": ไม่ได้แก้อะไรก็ปิดเลย แก้แล้วถามก่อนทิ้ง
  const handleCancel = () => {
    if (dirtyRef.current) setConfirmDiscard(true);
    else discard();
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
        <Button type="button" variant="outline" size="sm" onClick={handleCancel}>
          <X className="mr-1.5 h-4 w-4" />
          {t('pages.reportTemplates.designer.cancel')}
        </Button>
        <Button type="button" size="sm" onClick={handleClose}>
          <Check className="mr-1.5 h-4 w-4" />
          {t('pages.reportTemplates.designer.saveAndClose')}
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <CarmenReportDesigner
          report={initialReport}
          locale={lang}
          assetBaseUrl={ASSET_BASE_URL}
          onChange={handleChange}
          onSave={handleSave}
          onCancel={handleCancel}
          dataSources={sources}
          mainSourceName={mainSourceName}
          datasetOptions={datasetOptions}
          loadSubreportOptions={loadSubreportOptions}
          loadSubreport={loadSubreport}
          loadFrxSourceOptions={loadFrxSourceOptions}
          loadFrxSource={loadFrxSource}
          parameterNames={parameterNames}
          previewParameters={previewParameters}
          className="h-full"
        />
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title={t('pages.reportTemplates.designer.discardTitle')}
        description={t('pages.reportTemplates.designer.discardDescription')}
        confirmText={t('pages.reportTemplates.designer.discardConfirm')}
        confirmVariant="destructive"
        onConfirm={discard}
      />
    </div>,
    document.body,
  );
};

export default CarmenReportDesignerOverlay;
