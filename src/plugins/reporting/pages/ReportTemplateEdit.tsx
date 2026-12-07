import React, { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import Layout from '../../../components/Layout';
import { PageHeader } from '../../../components/PageHeader';
import { ActivityTrailSheet } from '../../../components/activityTrail/ActivityTrailSheet';
import { AUDIT_RECORDING_STARTED_ON_PHASE_2 } from '../../../components/activityTrail/constants';
import { BACKSTAGE_SCOPED_RECORD } from '../../../utils/permissions';
import reportTemplateService, { type ReportTemplate, type CalculationMethod, type DesignerSourcesResult } from '../../../services/reportTemplateService';
import { CALCULATION_METHODS, CALCULATION_METHOD_KEYS, CalculationMethodBadges, sortCalculationMethods } from './reportTemplates/calculationMethods';
import { toBackupTemplate, buildBackup, backupFileName, downloadJSON } from '../utils/reportTemplateBackup';
import { ReportTemplateVersionsSheet } from './reportTemplates/ReportTemplateVersionsSheet';
import { DuplicateTemplateDialog } from './reportTemplates/DuplicateTemplateDialog';
import { SourceLineage } from './reportTemplates/SourceLineage';
import { useGlobalShortcuts } from '../../../components/KeyboardShortcuts';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Badge } from '../../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { DevDebugSheet } from '../../../components/ui/dev-debug-sheet';
import { TabStrip, type TabStripItem } from '../../../components/TabStrip';
import { Skeleton } from '../../../components/ui/skeleton';
import { XmlEditor } from '../components/XmlEditor';
import { DialogPreview } from '../components/DialogPreview';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { EmptyState } from '../../../components/EmptyState';
import { FetchErrorState } from '../../../components/FetchErrorState';
import { Save, Pencil, X, Loader2, SearchX, Download, AlertTriangle, LayoutTemplate, Copy } from 'lucide-react';
import { toast } from 'sonner';
import Can from '../../../components/Can';
import { validateField } from '../../../utils/validation';
import { reportTemplateErrorDetail } from './reportTemplates/formatErrors';
import { getErrorDetail, getErrorCode, devLog, isNotFoundError } from '../../../utils/errorParser';
import { getDocVersion, isVersionConflict, notifyVersionConflict } from '../../../utils/docVersion';
import { formatRevision, revisionOf } from '../../../utils/reportRevision';
import { RevisionBumpToggle } from './reportTemplates/RevisionBumpToggle';
import { BuScopeField } from './reportTemplates/BuScopeField';
import { BusinessUnitCodePicker } from '../../../components/BusinessUnitCodePicker';
import { ReportGroupCombobox } from './reportTemplates/ReportGroupCombobox';
import { useReportGroups } from './reportTemplates/useReportGroups';
import { templateAvailableForBu } from '../utils/templateAvailableForBu';
import { buScopePayload, deriveBuScope, normalizeCodes, type BuScope } from './reportTemplates/buScope';
import { normalizeAudit } from '../../../utils/audit';
import { useUnsavedChanges } from '../../../hooks/useUnsavedChanges';
import { countLines, type XmlValidation } from '../utils/xml';
import { bindPreviewSources, dialogParamNames, previewParams, templateFormat, type TemplateFormat } from '../utils/designerReport';
import { parseReportContent, ReportXmlError } from '../carmenReportDesigner/engine/xml';
import type { Report as DesignerReport } from '../carmenReportDesigner/types';
import { TEMPLATE_FORMAT_LABEL_KEYS } from './reportTemplates/templateFormat';
import { lintExportXml } from '../utils/exportXml';
import { ReadOnlyField } from '../../../components/ReadOnlyField';
import { HIT_SLOP_44 } from '../../../lib/hitSlop';
import { FORM_REPORT_GROUPS } from '../constants/reportGroups';
import { useI18n } from '../../../hooks/useI18n';
import { pickLocalized } from '../utils/localized';
import type { TKey } from '../../../i18n/types';

/** ป้ายฟิลด์บังคับ เก็บเป็นคีย์ไม่ใช่ข้อความ — const ระดับโมดูลเรียก hook ไม่ได้ */
const REQUIRED_FIELD_LABEL_KEYS: Record<string, TKey> = {
  name: 'common.field.name',
  report_group: 'pages.reportTemplates.fieldLabelReportGroup',
  template_type: 'pages.reportTemplates.fieldLabelTemplateType',
  template_format: 'pages.reportTemplates.fieldLabelTemplateFormat',
};

const SOURCE_NAME_PLACEHOLDER_KEYS: Record<'view' | 'function' | 'procedure', TKey> = {
  view: 'pages.reportTemplates.sourceNamePlaceholderView',
  function: 'pages.reportTemplates.sourceNamePlaceholderFunction',
  procedure: 'pages.reportTemplates.sourceNamePlaceholderProcedure',
};

/** ชื่อชนิดวัตถุ DB เอกพจน์/พหูพจน์ — เดิมโค้ดปั้น 's' ต่อท้ายค่า enum ตอนรัน */
const OBJECT_LABEL_KEYS: Record<'view' | 'function' | 'procedure', { one: TKey; many: TKey }> = {
  view: { one: 'pages.reportTemplates.objectView', many: 'pages.reportTemplates.objectsView' },
  function: { one: 'pages.reportTemplates.objectFunction', many: 'pages.reportTemplates.objectsFunction' },
  procedure: { one: 'pages.reportTemplates.objectProcedure', many: 'pages.reportTemplates.objectsProcedure' },
};

const TEMPLATE_TYPE_OPTION_KEYS: Record<'form' | 'list', TKey> = {
  form: 'pages.reportTemplates.templateTypeForm',
  list: 'pages.reportTemplates.templateTypeList',
};

const SOURCE_TYPE_OPTION_KEYS: Record<'view' | 'function' | 'procedure', TKey> = {
  view: 'pages.reportTemplates.sourceTypeView',
  function: 'pages.reportTemplates.sourceTypeFunction',
  procedure: 'pages.reportTemplates.sourceTypeProcedure',
};

// ตัวแก้ XML ปักอยู่ใต้แถบบน — สูงพอดีจอหลังหักแถบบน แท็บ ปุ่มเครื่องมือ แถบสถานะ และแถบบันทึกด้านล่าง
const EDITOR_MAX_HEIGHT = 'calc(100vh - 21rem)';

// แพ็กเกจ designer ใหญ่ โหลดเมื่อเปิดใช้เท่านั้น
const CarmenReportDesignerOverlay = lazy(() => import('./reportTemplates/CarmenReportDesignerOverlay'));

interface SourceParamRow {
  filter: string;
  type: string;
  nullable: boolean;
}

interface ReportTemplateFormData {
  name: string;
  name_th: string;
  description: string;
  description_th: string;
  report_group: string;
  dialog: string;
  content: string;
  export_xml: string;
  template_type: '' | 'form' | 'list';
  // เลือกตอนสร้างเท่านั้น (create-only) · ของเดิมอ่านอย่างเดียว ไม่ส่งตอน update
  template_format: '' | TemplateFormat;
  is_standard: boolean;
  is_default: boolean;
  allow_run: boolean;
  allow_export: boolean;
  // allow/deny ของ DB ในรูปโหมดเดียว — แปลงกลับตอนบันทึกด้วย buScopePayload
  bu_scope: BuScope;
  calculation_methods: CalculationMethod[];
  is_active: boolean;
  builder_key: string;
  source_type: "view" | "function" | "procedure";
  source_name: string;
  source_params: SourceParamRow[];
}

const initialFormData: ReportTemplateFormData = {
  name: '',
  name_th: '',
  description: '',
  description_th: '',
  report_group: '',
  dialog: '',
  content: '',
  export_xml: '',
  template_type: '',
  template_format: '',
  is_standard: true,
  is_default: false,
  allow_run: true,
  allow_export: false,
  bu_scope: { mode: 'all', codes: [] },
  calculation_methods: [],
  is_active: true,
  builder_key: '',
  source_type: 'view',
  source_name: '',
  source_params: [],
};

// When navigated to the "new" route with pre-fill state (from the Form Groups
// page "+ Add"), seed the form with the given template_type / report_group.
// Direct visits to /report-templates/new (no state) keep the plain defaults.
function seedInitialFormData(
  isNew: boolean,
  state: unknown,
): ReportTemplateFormData {
  const st = (state ?? null) as { template_type?: 'form' | 'list'; report_group?: string } | null;
  if (!isNew || !st) return initialFormData;
  return {
    ...initialFormData,
    ...(st.template_type ? { template_type: st.template_type } : {}),
    ...(st.report_group ? { report_group: st.report_group } : {}),
  };
}

const ReportTemplateEdit: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const isNew = !id;
  const location = useLocation();

  const [formData, setFormData] = useState<ReportTemplateFormData>(() => seedInitialFormData(isNew, location.state));
  const [savedFormData, setSavedFormData] = useState<ReportTemplateFormData>(() => seedInitialFormData(isNew, location.state));
  // Raw template record from the last successful fetch — kept separate from `formData` (the
  // useUnsavedChanges diff target) so `normalizeAudit()` at the PageHeader call site has the
  // full record (nested `audit.*` or flat `created_at`/`created_by_name`).
  const [templateRecord, setTemplateRecord] = useState<unknown>(null);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [loading, setLoading] = useState(!isNew);
  const [editing, setEditing] = useState(isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [docVersion, setDocVersion] = useState<number | undefined>(undefined);
  // เลข revision ท้ายกระดาษรายงานที่บันทึกครั้งนี้จะบวก — เริ่มที่ minor ทุกครั้งที่กดแก้
  const [revisionBump, setRevisionBump] = useState<'minor' | 'major'>('minor');
  const [rawResponse, setRawResponse] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<'dialog' | 'content' | 'export' | 'designer'>('dialog');
  // ตั้งแต่ 2xl (default ของ Tailwind = 1536px) แท็บ Dialog วาง editor คู่ตัวอย่าง — ต้องตรงกับ 2xl: ใน panel
  // ค่า 1400px ใน tailwind.config.js อยู่ใต้ container.screens ไม่ใช่ breakpoint · ที่ 1400 แต่ละฝั่งเหลือ ~320px แคบเกิน
  const splitView = useMediaQuery('(min-width: 1536px)');
  // designer เปิดเต็มจอทับหน้า ระหว่างนั้นปิด Ctrl+S / Esc ของหน้า ไม่งั้น Esc ใน designer จะยกเลิกการแก้ทั้งหน้า
  const [designerOpen, setDesignerOpen] = useState(false);
  // แหล่งข้อมูลที่ส่งให้ designer (micro-report อ่านจาก .frx ของกลุ่ม หรือข้อมูลจริงของรายงาน list)
  // null = ยังไม่ได้โหลด / โหลดไม่ได้ → designer เปิดแบบ paste JSON เหมือนเดิม
  const [designerSources, setDesignerSources] = useState<DesignerSourcesResult | null>(null);
  const [designerSourcesError, setDesignerSourcesError] = useState('');
  const [loadingDesignerSources, setLoadingDesignerSources] = useState(false);
  // รายการเทมเพลตแบบ list อื่น ๆ ให้ designer เลือกเป็น dataset source (โหลดครั้งเดียวต่อการเปิด)
  const [datasetOptions, setDatasetOptions] = useState<{ id: string; name: string }[]>([]);
  // เลือกแท็บเริ่มต้นครั้งเดียวตอนโหลดแรก — refetch หลังบันทึก/กู้คืนเวอร์ชันต้องไม่ดึงผู้ใช้ออกจากแท็บที่เปิดอยู่
  const initialTabPickedRef = useRef(false);
  // dnd-kit ใช้ Esc ยกเลิกการลากด้วยคีย์บอร์ด และ useGlobalShortcuts ก็ฟัง Esc บน window เหมือนกัน
  // ลำดับของ listener ไม่แน่นอน จึงล้าง flag ใน tick ถัดไป ไม่ให้ Esc เดียวกันหลุดไปกด Cancel ของทั้งหน้า
  const dialogDragActiveRef = useRef(false);
  // dropdown ของ picker (BU / report group) เปิดอยู่ → Esc ปิดแค่ dropdown ไม่ใช่ Cancel ทั้งหน้า
  // ล้าง flag ใน tick ถัดไปด้วยเหตุผลเดียวกับ dialogDragActiveRef
  const pickerOpenRef = useRef(false);
  const handlePickerOpenChange = useCallback((open: boolean) => {
    if (open) pickerOpenRef.current = true;
    else
      setTimeout(() => {
        pickerOpenRef.current = false;
      }, 0);
  }, []);
  const [buScopeSimplified, setBuScopeSimplified] = useState(false);
  // กลุ่มของ list template — ดึงครั้งเดียวตอนเข้าโหมดแก้ (form ใช้ FORM_REPORT_GROUPS)
  const reportGroups = useReportGroups(editing && formData.template_type === 'list');
  const handleDialogDragActive = useCallback((active: boolean) => {
    if (active) dialogDragActiveRef.current = true;
    else
      setTimeout(() => {
        dialogDragActiveRef.current = false;
      }, 0);
  }, []);
  const [dialogValidation, setDialogValidation] = useState<XmlValidation>({ valid: true });
  const [contentValidation, setContentValidation] = useState<XmlValidation>({ valid: true });
  const [exportValidation, setExportValidation] = useState<XmlValidation>({ valid: true });
  const formRef = useRef<HTMLFormElement>(null);
  const exportWarnings = useMemo(
    () => lintExportXml(formData.export_xml, formData.content),
    [formData.export_xml, formData.content],
  );

  // Probe BU + DB-objects picker — lets admin browse views/functions/procedures
  // that actually exist in a chosen tenant schema instead of typing source_name from memory.
  const [probeBuCode, setProbeBuCode] = useState<string>(
    () => localStorage.getItem('report_template_probe_bu') || '',
  );
  const [dbObjects, setDbObjects] = useState<{
    views: Array<{ name: string; kind: string }>;
    functions: Array<{ name: string; kind: string }>;
    procedures: Array<{ name: string; kind: string }>;
  } | null>(null);
  const [loadingDbObjects, setLoadingDbObjects] = useState(false);
  const [dbObjectsFailed, setDbObjectsFailed] = useState(false);

  const loadDbObjects = async (bu: string) => {
    if (!bu) {
      setDbObjects(null);
      setDbObjectsFailed(false);
      return;
    }
    setLoadingDbObjects(true);
    setDbObjectsFailed(false);
    try {
      const data = await reportTemplateService.listDbObjects(bu);
      setDbObjects(data);
    } catch (err) {
      toast.error(t('pages.reportTemplates.dbObjectsToastFailed', { bu, detail: getErrorDetail(err, t) }));
      setDbObjects(null);
      setDbObjectsFailed(true);
    } finally {
      setLoadingDbObjects(false);
    }
  };

  useEffect(() => {
    if (probeBuCode) loadDbObjects(probeBuCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasChanges = editing && JSON.stringify(formData) !== JSON.stringify(savedFormData);
  useUnsavedChanges(hasChanges);

  const handleCancelEdit = useCallback(() => {
    setFormData(savedFormData);
    setEditing(false);
    setError('');
    setFieldErrors({});
  }, [savedFormData]);

  useGlobalShortcuts({
    onSave: () => {
      if (designerOpen) return;
      if (editing && !saving) formRef.current?.requestSubmit();
    },
    onCancel: () => {
      if (designerOpen || dialogDragActiveRef.current || pickerOpenRef.current) return;
      if (editing && !isNew) handleCancelEdit();
    },
  });

  const handleEditToggle = () => {
    setSavedFormData(formData);
    setRevisionBump('minor');
    setEditing(true);
  };


  const fetchTemplate = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      // A prior fetch on this same mounted instance may have gated the shell on
      // not-found (e.g. a client-side nav from a bad id to a valid one) — clear
      // it so a successful fetch here can actually recover the shell.
      setNotFound(false);
      const data = await reportTemplateService.getById(id);
      setRawResponse(data);
      const template = data.data || data;
      // A 200 carrying no record is a not-found too — don't fall through and
      // render the shell over blank data.
      if (!template?.id) {
        setNotFound(true);
        return;
      }
      // savedFormData ได้ค่าที่ derive แล้วเหมือนกัน → record เก่าที่มีทั้งสองรายการไม่นับว่าแก้แล้ว
      const { simplified, ...buScope } = deriveBuScope(template.allow_business_unit, template.deny_business_unit);
      setBuScopeSimplified(simplified);
      const loaded: ReportTemplateFormData = {
        // EN อ่านจากคอลัมน์เดิม (ค่าจริง): ผู้เขียนนอกระบบแก้แค่ name/description — อ่าน *_i18n.en ก่อนจะเห็นค่าเก่าและบันทึกทับกลับ
        name: template.name || template.name_i18n?.en || '',
        name_th: template.name_i18n?.th || '',
        description: template.description ?? template.description_i18n?.en ?? '',
        description_th: template.description_i18n?.th || '',
        report_group: template.report_group || '',
        dialog: template.dialog || '',
        content: template.content || '',
        export_xml: template.export_xml ?? '',
        template_type: (template.template_type as 'form' | 'list') || '',
        // backend รุ่นเก่าไม่ส่ง template_format → เดาจากเนื้อหา
        template_format: templateFormat({ template_format: template.template_format, content: template.content || '' }),
        is_standard: template.is_standard ?? true,
        is_default: template.is_default ?? false,
        allow_run: template.allow_run ?? true,
        allow_export: template.allow_export ?? false,
        bu_scope: buScope,
        calculation_methods: sortCalculationMethods(
          Array.isArray(template.calculation_methods) ? template.calculation_methods : [],
        ),
        is_active: template.is_active ?? true,
        builder_key: template.builder_key || '',
        source_type: (template.source_type as 'view' | 'function' | 'procedure') || 'view',
        source_name: template.source_name || template.view_name || '',
        source_params: Array.isArray(template.source_params?.params)
          ? template.source_params.params.map((p: { filter?: string; type?: string; nullable?: boolean }) => ({
              filter: p.filter || '',
              type: p.type || '',
              nullable: !!p.nullable,
            }))
          : [],
      };
      setFormData(loaded);
      setSavedFormData(loaded);
      setDocVersion(getDocVersion(template));
      setTemplateRecord(template);
      if (!initialTabPickedRef.current) {
        initialTabPickedRef.current = true;
        // Form template ส่วนใหญ่ไม่มี dialog — เปิดมาเจอ editor ว่างแทน Content ที่มีอยู่จริง
        if (!loaded.dialog.trim() && loaded.content.trim()) setActiveTab('content');
      }
    } catch (err: unknown) {
      // A bad/deleted id gates the whole shell (see the notFound branch below);
      // a transient failure keeps the retryable inline banner.
      if (isNotFoundError(err)) {
        setNotFound(true);
      } else {
        setError(t('pages.reportTemplates.loadFailedOne', { detail: getErrorDetail(err, t) }));
        devLog('Error fetching report template:', err);
      }
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    if (!isNew) fetchTemplate();
  }, [isNew, fetchTemplate]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
    setError('');
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    // validateField has no case for name/report_group (it can't express
    // required-ness), so the required check layers on top — same OR-pattern
    // ApplicationEdit's pre-submit validation uses.
    const labelKey = REQUIRED_FIELD_LABEL_KEYS[name];
    const error =
      validateField(name, value) ||
      (labelKey && !value.trim()
        ? t('common.validation.requiredMessage', { label: t(labelKey) })
        : '');
    setFieldErrors((prev) => ({ ...prev, [name]: error }));
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFieldErrors((prev) => ({ ...prev, [e.target.name]: '' }));
  };

  // โหลดแหล่งข้อมูลจาก BU ในช่อง "browse in BU" แล้วจึงเปิด designer · ไม่มี BU หรือโหลดไม่ได้ก็ยังเปิดได้ (paste JSON)
  // content ตอนเปิด designer · ปุ่ม ยกเลิก คืนค่านี้ (onChange เขียนลงฟอร์มสดระหว่างแก้)
  const designerSnapshotRef = useRef('');
  // List templates other than this one, for dataset sources. Pages of 100, capped at 500; failure = toast + empty list.
  const loadDatasetOptions = async (): Promise<{ id: string; name: string }[]> => {
    const PER_PAGE = 100;
    const CAP = 500;
    const out: { id: string; name: string }[] = [];
    try {
      for (let page = 1; out.length < CAP; page++) {
        const res: any = await reportTemplateService.getAll({
          page,
          perpage: PER_PAGE,
          sort: 'name:asc',
          advance: JSON.stringify({ where: { template_type: 'list', deleted_at: null } }),
        });
        const inner = res?.data?.data ?? res?.data ?? res;
        const items: ReportTemplate[] = Array.isArray(inner) ? inner : (inner?.data ?? []);
        for (const it of items) if (it.id !== id && templateAvailableForBu(it, probeBuCode)) out.push({ id: it.id, name: it.name });
        const total = (inner?.paginate ?? res?.paginate)?.total ?? items.length;
        if (items.length < PER_PAGE || page * PER_PAGE >= total) break;
      }
    } catch (err) {
      toast.error(t('pages.reportTemplates.designer.datasetOptionsFailed', { error: getErrorDetail(err, t) }));
      return [];
    }
    return out.slice(0, CAP);
  };
  // Designer templates other than this one, for subreports. Same paging and cap as loadDatasetOptions; the list endpoint does
  // not return `content`, so the format filter runs on the server (template_format), as ReportTemplateManagement does.
  const loadSubreportOptions = useCallback(async (): Promise<{ id: string; name: string }[]> => {
    const PER_PAGE = 100;
    const CAP = 500;
    const out: { id: string; name: string }[] = [];
    try {
      for (let page = 1; out.length < CAP; page++) {
        const res: any = await reportTemplateService.getAll({
          page,
          perpage: PER_PAGE,
          sort: 'name:asc',
          advance: JSON.stringify({ where: { template_format: 'carmen_report_designer', deleted_at: null } }),
        });
        const inner = res?.data?.data ?? res?.data ?? res;
        const items: ReportTemplate[] = Array.isArray(inner) ? inner : (inner?.data ?? []);
        for (const it of items) {
          if (it.id !== id && templateAvailableForBu(it, probeBuCode)) out.push({ id: it.id, name: it.name });
        }
        const total = (inner?.paginate ?? res?.paginate)?.total ?? items.length;
        if (items.length < PER_PAGE || page * PER_PAGE >= total) break;
      }
    } catch (err) {
      toast.error(t('pages.reportTemplates.designer.subreportOptionsFailed', { error: getErrorDetail(err, t) }));
      return [];
    }
    return out.slice(0, CAP);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, probeBuCode]);
  // The picked child template, parsed; any failure (missing, not designer, bad XML) = null = that subreport prints empty.
  const loadSubreport = useCallback(async (rid: string): Promise<DesignerReport | null> => {
    try {
      const res = await reportTemplateService.getById(rid);
      const tpl = res?.data || res;
      return parseReportContent(tpl?.content || '');
    } catch {
      return null;
    }
  }, []);
  // FastReport templates, to attach the converter's notes from. Same paging and cap as loadSubreportOptions; not filtered by BU
  // (the FRX is the source this report was converted from, whichever BU it was made for).
  const loadFrxSourceOptions = useCallback(async (): Promise<{ id: string; name: string }[]> => {
    const PER_PAGE = 100;
    const CAP = 500;
    const out: { id: string; name: string }[] = [];
    try {
      for (let page = 1; out.length < CAP; page++) {
        const res: any = await reportTemplateService.getAll({
          page,
          perpage: PER_PAGE,
          sort: 'name:asc',
          advance: JSON.stringify({ where: { template_format: 'fastreport', deleted_at: null } }),
        });
        const inner = res?.data?.data ?? res?.data ?? res;
        const items: ReportTemplate[] = Array.isArray(inner) ? inner : (inner?.data ?? []);
        for (const it of items) out.push({ id: it.id, name: it.name });
        const total = (inner?.paginate ?? res?.paginate)?.total ?? items.length;
        if (items.length < PER_PAGE || page * PER_PAGE >= total) break;
      }
    } catch (err) {
      toast.error(t('pages.reportTemplates.designer.frxSourceOptionsFailed', { error: getErrorDetail(err, t) }));
      return [];
    }
    return out.slice(0, CAP);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const loadFrxSource = useCallback(async (rid: string): Promise<{ name: string; content: string; dialog?: string } | null> => {
    try {
      const res = await reportTemplateService.getById(rid);
      const tpl = res?.data || res;
      if (!tpl?.content) return null;
      return { name: tpl.name, content: tpl.content, dialog: tpl.dialog || undefined };
    } catch {
      return null;
    }
  }, []);
  const openDesigner = async () => {
    // ตรวจเนื้อหาก่อนเปิด: XML เสียต้องไม่ทำให้ designer ล้ม — แจ้ง toast แล้วพาไปแท็บ Content
    if (formData.content.trim()) {
      try {
        parseReportContent(formData.content);
      } catch (err) {
        toast.error(t('pages.reportTemplates.designer.openFailed', { error: describeContentError(err) }));
        setActiveTab('content');
        return;
      }
    }
    setDesignerSources(null);
    setDesignerSourcesError('');
    setDatasetOptions([]);
    const wantsSources = !!(probeBuCode && formData.report_group && formData.template_type);
    const wantsDatasets = formData.template_type === 'list';
    if (wantsSources || wantsDatasets) {
      setLoadingDesignerSources(true);
      try {
        const [, options] = await Promise.all([
          wantsSources
            ? reportTemplateService
                .designerSources(probeBuCode, {
                  template_id: id,
                  report_group: formData.report_group,
                  template_type: formData.template_type,
                })
                .then(setDesignerSources)
                .catch((err) =>
                  // 403 REPORT_TEMPLATE_UNAVAILABLE: BU นี้อยู่นอก scope / วิธีคิดต้นทุนของเทมเพลต ลองใหม่ก็ไม่หาย
                  // ต้องบอกให้เลือก BU อื่น ไม่ใช่ "ลองใหม่ภายหลัง" ที่ getErrorDetail ให้ใน production
                  setDesignerSourcesError(
                    getErrorCode(err) === 'REPORT_TEMPLATE_UNAVAILABLE'
                      ? t('pages.reportTemplates.designer.sourcesUnavailableForBu', { bu: probeBuCode })
                      : t('pages.reportTemplates.designer.sourcesFailed', {
                          // ข้อความ error ลงท้ายด้วย "." อยู่แล้ว ตัดออกไม่ให้ซ้อนกับจุดของประโยค
                          error: getErrorDetail(err).replace(/\.\s*$/, ''),
                        }),
                  ),
                )
            : Promise.resolve(),
          wantsDatasets ? loadDatasetOptions() : Promise.resolve([]),
        ]);
        setDatasetOptions(options);
      } finally {
        setLoadingDesignerSources(false);
      }
    }
    designerSnapshotRef.current = formData.content;
    setDesignerOpen(true);
  };

  // แถวตัวอย่างจาก BU ผูกกับแหล่งของเทมเพลต (กฎเดียวกับ micro-report) เพื่อให้ Preview มีข้อมูล · ไม่บันทึกลง content
  // อ่าน content ณ ตอนเปิด designer (snapshot) — ผูกครั้งเดียวต่อการเปิด ไม่คำนวณใหม่ทุกครั้งที่แก้
  const designerPreviewSources = useMemo(
    () =>
      designerOpen && designerSources?.sources.length
        ? bindPreviewSources(designerSnapshotRef.current, designerSources.sources, formData.template_type, formData.source_name.trim())
        : undefined,
    [designerOpen, designerSources, formData.template_type, formData.source_name],
  );

  // ชื่อพารามิเตอร์จาก Dialog และค่าตัวอย่างสำหรับ Preview — designer อ่านค่าตอนกด Preview ภายในการเปิดครั้งเดียว
  // Date uses the browser time zone: the page has no BU time zone.
  const parameterNames = useMemo(() => dialogParamNames(formData.dialog), [formData.dialog]);
  const previewParameters = useMemo(
    () =>
      designerOpen
        ? previewParams(parameterNames, designerSources?.bu, new Intl.DateTimeFormat('en-CA').format(new Date()))
        : undefined,
    [designerOpen, parameterNames, designerSources],
  );

  // "Line L, column C: message" — ReportXmlError ต่อ "(line L, column C)" ท้ายข้อความอยู่แล้ว ตัดออกก่อนจัดรูป
  const describeContentError = (err: unknown): string => {
    if (err instanceof ReportXmlError) {
      return t('pages.reportTemplates.designer.contentError', {
        line: err.line,
        column: err.column,
        message: err.message.replace(/\s*\(line \d+, column \d+\)$/, ''),
      });
    }
    return err instanceof Error ? err.message : String(err);
  };

  const isDesignerFormat = formData.template_format === 'carmen_report_designer';
  // designer: ตรวจด้วย parser ของ designer (รับ XML หรือ JSON เดิม) · fastreport: ตรวจ XML ตามเดิม
  const contentError = useMemo(() => {
    if (!isDesignerFormat || !formData.content.trim()) return '';
    try {
      parseReportContent(formData.content);
      return '';
    } catch (err) {
      return describeContentError(err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesignerFormat, formData.content, t]);

  const handleXmlChange = (field: 'dialog' | 'content' | 'export_xml') => (val: string) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
    setError('');
  };

  // เรียงตาม CALCULATION_METHODS เสมอ — ติ๊กออกแล้วติ๊กกลับต้องได้ array เดิม ไม่งั้น hasChanges ค้างเป็น true
  const toggleCalculationMethod = (method: CalculationMethod) => {
    setFormData((prev) => {
      const set = new Set(prev.calculation_methods);
      if (set.has(method)) set.delete(method);
      else set.add(method);
      return { ...prev, calculation_methods: CALCULATION_METHODS.filter((m) => set.has(m)) };
    });
  };

  const handleBuScopeChange = (next: BuScope) => {
    setFormData((prev) => ({ ...prev, bu_scope: { ...next, codes: normalizeCodes(next.codes) } }));
    setFieldErrors((prev) => ({ ...prev, bu_scope: '' }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const errs: Record<string, string> = {};
    if (!formData.template_type)
      errs.template_type = t('common.validation.selectRequired', {
        label: t('pages.reportTemplates.fieldLabelTemplateType'),
      });
    if (isNew && !formData.template_format)
      errs.template_format = t('common.validation.selectRequired', {
        label: t('pages.reportTemplates.fieldLabelTemplateFormat'),
      });
    if (!formData.name.trim())
      errs.name = t('common.validation.requiredMessage', { label: t('common.field.name') });
    if (!formData.report_group.trim())
      errs.report_group = t('common.validation.requiredMessage', {
        label: t('pages.reportTemplates.fieldLabelReportGroup'),
      });
    // รายการว่าง = ทุก BU ที่ backend — โหมด only/except ที่ไม่เลือกเลยจะขยายสิทธิ์เงียบ ๆ ห้ามบันทึก
    if (!isForm && formData.bu_scope.mode !== 'all' && formData.bu_scope.codes.length === 0)
      errs.bu_scope = t('pages.reportTemplates.buScopeCodesRequired');
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setSaving(false);
      return;
    }

    // designer: Content ที่ parse ไม่ได้ต้องไม่ถูกบันทึก — พาไปแท็บ Content พร้อมบรรทัด/คอลัมน์
    if (isDesignerFormat && contentError) {
      setActiveTab('content');
      toast.error(t('pages.reportTemplates.designer.saveBlocked', { error: contentError }));
      setSaving(false);
      return;
    }

    if ((formData.source_type === 'function' || formData.source_type === 'procedure') && !formData.source_name.trim()) {
      setFieldErrors(prev => ({ ...prev, source_name: `source_name is required when source_type is ${formData.source_type}` }));
      setSaving(false);
      return;
    }

    const cleanParams = formData.source_params
      .map(p => ({ filter: p.filter.trim(), type: p.type.trim(), nullable: p.nullable }))
      .filter(p => p.filter.length > 0);

    // bu_scope เป็นรูปฝั่งหน้าเท่านั้น — ส่งเป็น allow/deny ด้านล่าง ห้ามหลุดไปใน body
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { name_th, description_th, template_format, bu_scope, ...rest } = formData;
    // list: ใช้ตัวสะกดของกลุ่มเดิมถ้าตรงแบบไม่สนตัวพิมพ์ — snap ตอน blur ไม่ทำงานถ้ากด Ctrl/⌘+S โดยไม่ออกจากช่อง
    const typedGroup = formData.report_group.trim();
    const reportGroup = isForm
      ? formData.report_group
      : (reportGroups.groups.find((g) => g.name.toLowerCase() === typedGroup.toLowerCase())?.name ?? typedGroup);
    const nameEn = rest.name.trim();
    const nameTh = name_th.trim();
    const descEn = rest.description.trim();
    const descTh = description_th.trim();
    const payload = {
      ...rest,
      report_group: reportGroup,
      // ส่งคอลัมน์เดิมคู่ด้วย: backend รุ่นเก่าอ่าน name/description / รุ่นใหม่ใช้ *_i18n เป็นหลัก
      name: nameEn,
      name_i18n: { en: nameEn, ...(nameTh ? { th: nameTh } : {}) },
      description: descEn,
      description_i18n: descEn || descTh ? { ...(descEn ? { en: descEn } : {}), ...(descTh ? { th: descTh } : {}) } : null,
      // formData.template_type is validated non-empty by the errs check above;
      // narrow it here since ReportTemplateFormData widens it to '' | 'form' | 'list'.
      template_type: formData.template_type as 'form' | 'list',
      // create-only: backend ตอบ 400 ถ้า update ส่งค่าที่ต่างจากที่เก็บ จึงไม่ส่งตอน update เลย
      ...(isNew ? { template_format: template_format as TemplateFormat } : {}),
      is_standard: isForm ? true : formData.is_standard,
      // Meaningful only for form templates — omit for list templates so the
      // server's "omitting on update preserves the stored value" rule applies
      // rather than us asserting a value for a field that isn't ours to own here.
      is_default: isForm ? formData.is_default : undefined,
      // ปุ่มรัน/ส่งออกมีเฉพาะหน้ารายการรายงาน — form ไม่ส่ง
      allow_run: isForm ? undefined : formData.allow_run,
      allow_export: isForm ? undefined : formData.allow_export,
      ...(isForm ? { allow_business_unit: '', deny_business_unit: '' } : buScopePayload(formData.bu_scope)),
      // form = เอกสารพิมพ์ ไม่ขึ้นกับวิธีคิดต้นทุน — ล้างเหมือน allow/deny
      calculation_methods: isForm ? [] : formData.calculation_methods,
      // null ล้างค่าที่เก็บไว้ตอน update (undefined = ไม่แตะ ทำให้ลบชื่อ source ไม่ได้); create รับ null เท่ากับไม่มี
      source_name: formData.source_name.trim() || null,
      source_params: { params: cleanParams },
      // ว่าง = ไม่มี Export XML — backend เก็บเป็น null
      export_xml: formData.export_xml.trim() ? formData.export_xml : null,
    };

    try {
      if (isNew) {
        const result = await reportTemplateService.create(payload);
        const created = result.data || result;
        toast.success(t('toast.created', { entity: t('entity.reportTemplate.title') }));
        if (created?.id) {
          navigate(`/report-templates/${created.id}/edit`, { replace: true });
        } else {
          navigate('/report-templates');
        }
      } else {
        await reportTemplateService.update(id!, {
          ...payload,
          ...(docVersion != null ? { doc_version: docVersion } : {}),
          revision_bump: revisionBump,
        });
        toast.success(t('toast.saved'));
        await fetchTemplate();
        setEditing(false);
      }
    } catch (err: unknown) {
      if (isVersionConflict(err)) {
        notifyVersionConflict(t);
        await fetchTemplate();
      } else {
        setError(t('pages.reportTemplates.saveFailed', { detail: reportTemplateErrorDetail(err, t) }));
      }
    } finally {
      setSaving(false);
    }
  };

  // Not-found gate: a bad/deleted id must never render the edit shell (form,
  // data source, XML tabs) over blank data with just a banner on top.
  // เลข revision ที่บันทึกไว้ (ไม่ใช่ formData) · null = backend ยังไม่มีคอลัมน์นี้ → ซ่อนป้ายและตัวเลือก
  const revision = isNew ? null : revisionOf(templateRecord as Record<string, unknown> | null);

  if (notFound) {
    return (
      <Layout>
        <div className="space-y-4 sm:space-y-6">
          <PageHeader backTo="/report-templates" title={t('pages.reportTemplates.singularTitle')} />
          <Card>
            <CardContent className="p-0">
              <EmptyState
                icon={SearchX}
                title={t('pages.reportTemplates.notFoundTitle')}
                description={t('pages.reportTemplates.notFoundDescription')}
                action={
                  <Button size="sm" onClick={() => navigate('/report-templates')}>
                    {t('pages.reportTemplates.backToList')}
                  </Button>
                }
              />
            </CardContent>
          </Card>
        </div>
      </Layout>
    );
  }

  const isForm = formData.template_type === 'form';
  const dialogLines = countLines(formData.dialog);
  const contentLines = countLines(formData.content);
  const exportLines = countLines(formData.export_xml);

  const XML_TABS: TabStripItem<typeof activeTab>[] = [
    { id: 'dialog', label: t('pages.reportTemplates.dialogXmlTab'), count: dialogLines, hasError: !dialogValidation.valid },
    ...(isDesignerFormat ? [{ id: 'designer' as const, label: t('pages.reportTemplates.designer.tab') }] : []),
    { id: 'content', label: t('pages.reportTemplates.contentXmlTab'), count: contentLines, hasError: isDesignerFormat ? contentError !== '' : !contentValidation.valid },
    { id: 'export', label: t('pages.reportTemplates.exportXmlTab'), count: exportLines, hasError: !exportValidation.valid },
  ];

  return (
    <Layout>
      <div
        className="space-y-4 sm:space-y-6 pb-24"
        role={loading ? 'status' : undefined}
        aria-label={loading ? t('pages.reportTemplates.loadingOneAria') : undefined}
      >
        {/* Header */}
        <PageHeader
          backTo="/report-templates"
          title={
            loading ? (
              <Skeleton className="h-8 w-48" />
            ) : isNew ? (
              t('pages.reportTemplates.newTitle')
            ) : (
              pickLocalized({ en: formData.name, th: formData.name_th }, '', lang) || t('pages.reportTemplates.singularTitle')
            )
          }
          subtitle={
            isNew ? (
              t('pages.reportTemplates.newSubtitle')
            ) : templateRecord != null ? (
              <SourceLineage
                dialog={formData.dialog}
                sourceType={formData.source_type}
                sourceName={formData.source_name}
                builderKey={formData.builder_key}
              />
            ) : (
              t('pages.reportTemplates.editSubtitle')
            )
          }
          afterTitle={
            !isNew && templateRecord != null && (revision || docVersion != null) ? (
              <span className="inline-flex items-center gap-1.5">
                {revision && (
                  <Badge variant="outline" title={t('pages.reportTemplates.revision.badgeTitle')}>
                    {t('pages.reportTemplates.revision.badge', { revision: formatRevision(revision) })}
                  </Badge>
                )}
                {docVersion != null && <Badge variant="secondary">v{docVersion}</Badge>}
              </span>
            ) : undefined
          }
          audit={!isNew && !loading ? normalizeAudit(templateRecord) : undefined}
          // gate บน "โหลด record แล้ว" ไม่ใช่ !loading — refetch (หลังบันทึก/กู้คืนเวอร์ชัน) ตั้ง loading=true
          // ถ้าผูกกับ loading แผ่นเวอร์ชันที่เปิดอยู่จะถูก unmount กลางการกู้คืน; ปุ่มที่ห้ามกดระหว่าง refetch ใช้ disabled แทน
          actions={!isNew && templateRecord != null && (
            <>
              {/* report template ไม่สังกัด cluster — BACKSTAGE_SCOPED_RECORD ทำให้เหลือ
                  ทางเดียวคือสิทธิ์ระดับ platform ตรงกับที่ backend บังคับ */}
              <Can permission="activity_log.read" clusterId={BACKSTAGE_SCOPED_RECORD}>
                <ActivityTrailSheet
                  entityType="report_template"
                  entityId={id}
                  recordingStartedOn={AUDIT_RECORDING_STARTED_ON_PHASE_2}
                />
              </Can>
              <Can permission="report_template.read">
                {templateRecord && id ? (
                  <ReportTemplateVersionsSheet
                    templateId={id}
                    current={templateRecord as ReportTemplate}
                    docVersion={docVersion}
                    editing={editing}
                    onRestored={fetchTemplate}
                  />
                ) : null}
              </Can>
              <Can permission="report_template.read">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    // templateRecord = ค่าที่บันทึกแล้ว ไม่ใช่ formData ที่กำลังแก้ (Review Focus #5)
                    const tpl = toBackupTemplate(templateRecord as ReportTemplate & Record<string, unknown>);
                    downloadJSON(buildBackup([tpl]), backupFileName([tpl]));
                    toast.success(t('pages.reportTemplates.backup.done', { count: 1 }));
                  }}
                  disabled={!templateRecord || loading}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {t('pages.reportTemplates.backup.download')}
                </Button>
              </Can>
              {!editing && templateRecord != null && id ? (
                <Can permission="report_template.create">
                  <Button variant="outline" size="sm" onClick={() => setDuplicateOpen(true)}>
                    <Copy className="mr-2 h-4 w-4" />
                    {t('pages.reportTemplates.duplicate.action')}
                  </Button>
                </Can>
              ) : null}
              {editing ? (
              <Button variant="outline" size="sm" onClick={handleCancelEdit} disabled={loading}>
                <X className="mr-2 h-4 w-4" />
                {t('common.cancel')}
              </Button>
            ) : (
              <Can permission="report_template.update">
                <Button variant="outline" size="sm" onClick={handleEditToggle} disabled={loading}>
                  <Pencil className="mr-2 h-4 w-4" />
                  {t('common.action.edit')}
                </Button>
              </Can>
              )}
            </>
          )}
        />
        {!isNew && !loading && (
          <div className="flex flex-wrap items-center gap-2 -mt-2 sm:-mt-4">
            <Badge variant={formData.is_active ? 'success' : 'secondary'}>
              {formData.is_active ? t('common.status.active') : t('common.status.inactive')}
            </Badge>
            {!isForm && (
              <Badge variant={formData.is_standard ? 'default' : 'outline'}>
                {formData.is_standard ? t('pages.reportTemplates.standard') : t('common.option.custom')}
              </Badge>
            )}
            {isForm && formData.is_default && (
              <Badge variant="default">{t('common.label.default')}</Badge>
            )}
            {formData.report_group && (
              <Badge variant="outline">{formData.report_group}</Badge>
            )}
          </div>
        )}

        {error && (
          <div className="text-sm text-destructive-ink bg-destructive/10 p-3 rounded-md" role="alert">
            {error}
          </div>
        )}

        {/* Form */}
        <form ref={formRef} onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,380px)_1fr] gap-4 sm:gap-6">
            {/* Left column — แผงเดียวสามส่วน เลื่อนตามหน้าได้ปกติ ตัวที่ปักอยู่กับที่คือฝั่ง XML
                (เดิมปักคอลัมน์นี้ แต่สูงกว่าจอเองเลยไม่เคยปักจริง และฝั่งขวาโล่งครึ่งจอ) */}
            <div>
              {/* overflow-visible: Card ตัด dropdown ของ picker (BU / report group) ที่วางแบบ absolute */}
              <Card className="overflow-visible">
                <section className="space-y-4">
                  <CardTitle className="text-base">{t('pages.reportTemplates.templateInfo')}</CardTitle>
                  {loading ? (
                    <div className="space-y-4">
                      {[...Array(5)].map((_, i) => (
                        <Skeleton key={i} className="h-9 w-full" />
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="template_type">{t('pages.reportTemplates.templateTypeLabel')} {editing && '*'}</Label>
                        {editing ? (
                          <>
                            <select
                              id="template_type"
                              name="template_type"
                              value={formData.template_type}
                              onFocus={() => setFieldErrors((prev) => ({ ...prev, template_type: '' }))}
                              onChange={(e) => {
                                setFormData((prev) => ({
                                  ...prev,
                                  template_type: e.target.value as '' | 'form' | 'list',
                                }));
                                setFieldErrors((prev) => ({ ...prev, template_type: '' }));
                                setError('');
                              }}
                              className={`flex h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring ${
                                fieldErrors.template_type ? 'border-destructive' : 'border-input'
                              }`}
                            >
                              <option value="" disabled>{t('pages.reportTemplates.selectTypePlaceholder')}</option>
                              <option value="list">{t('pages.reportTemplates.templateTypeList')}</option>
                              <option value="form">{t('pages.reportTemplates.templateTypeForm')}</option>
                            </select>
                            {fieldErrors.template_type && (
                              <p className="text-xs text-destructive-ink">{fieldErrors.template_type}</p>
                            )}
                          </>
                        ) : (
                          <Badge variant="outline">
                            {formData.template_type
                              ? t(TEMPLATE_TYPE_OPTION_KEYS[formData.template_type])
                              : '-'}
                          </Badge>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="template_format">{t('pages.reportTemplates.templateFormatLabel')} {isNew && '*'}</Label>
                        {isNew ? (
                          <>
                            <select
                              id="template_format"
                              name="template_format"
                              value={formData.template_format}
                              onFocus={() => setFieldErrors((prev) => ({ ...prev, template_format: '' }))}
                              onChange={(e) => {
                                const next = e.target.value as '' | TemplateFormat;
                                setFormData((prev) => ({ ...prev, template_format: next }));
                                if (next !== 'carmen_report_designer' && activeTab === 'designer') setActiveTab('content');
                                setFieldErrors((prev) => ({ ...prev, template_format: '' }));
                                setError('');
                              }}
                              className={`flex h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring ${
                                fieldErrors.template_format ? 'border-destructive' : 'border-input'
                              }`}
                            >
                              <option value="" disabled>{t('pages.reportTemplates.selectFormatPlaceholder')}</option>
                              <option value="fastreport">{t(TEMPLATE_FORMAT_LABEL_KEYS.fastreport)}</option>
                              <option value="carmen_report_designer">{t(TEMPLATE_FORMAT_LABEL_KEYS.carmen_report_designer)}</option>
                            </select>
                            {fieldErrors.template_format && (
                              <p className="text-xs text-destructive-ink">{fieldErrors.template_format}</p>
                            )}
                          </>
                        ) : (
                          <>
                            <div className="text-sm font-medium">
                              {formData.template_format ? t(TEMPLATE_FORMAT_LABEL_KEYS[formData.template_format]) : '-'}
                            </div>
                            <p className="text-xs text-muted-foreground">{t('pages.reportTemplates.templateFormatLockedHint')}</p>
                          </>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="name">{t('pages.reportTemplates.nameEnLabel')} {editing && '*'}</Label>
                        {editing ? (
                          <>
                            <Input
                              type="text"
                              id="name"
                              name="name"
                              value={formData.name}
                              onChange={handleChange}
                              onBlur={handleBlur}
                              onFocus={handleFocus}
                              placeholder={t('pages.reportTemplates.namePlaceholder')}
                              className={fieldErrors.name ? 'border-destructive' : ''}
                              required
                            />
                            {fieldErrors.name && (
                              <p className="text-xs text-destructive-ink">{fieldErrors.name}</p>
                            )}
                          </>
                        ) : (
                          <ReadOnlyField value={formData.name} />
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="name_th">{t('pages.reportTemplates.nameThLabel')}</Label>
                        {editing ? (
                          <Input
                            type="text"
                            id="name_th"
                            name="name_th"
                            value={formData.name_th}
                            onChange={handleChange}
                            placeholder={t('pages.reportTemplates.nameThPlaceholder')}
                            maxLength={255}
                          />
                        ) : (
                          <ReadOnlyField value={formData.name_th} />
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="description">{t('pages.reportTemplates.descriptionEnLabel')}</Label>
                        {editing ? (
                          <textarea
                            id="description"
                            name="description"
                            value={formData.description}
                            onChange={handleChange}
                            placeholder={t('pages.reportTemplates.descriptionPlaceholder')}
                            rows={3}
                            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring resize-none"
                          />
                        ) : (
                          <ReadOnlyField
                            value={formData.description}
                            className="h-auto items-start whitespace-pre-wrap py-2"
                          />
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="description_th">{t('pages.reportTemplates.descriptionThLabel')}</Label>
                        {editing ? (
                          <textarea
                            id="description_th"
                            name="description_th"
                            value={formData.description_th}
                            onChange={handleChange}
                            placeholder={t('pages.reportTemplates.descriptionThPlaceholder')}
                            rows={3}
                            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring resize-none"
                          />
                        ) : (
                          <ReadOnlyField
                            value={formData.description_th}
                            className="h-auto items-start whitespace-pre-wrap py-2"
                          />
                        )}
                      </div>

                      {/* โหมดอ่าน: report group / kind / status อยู่บน badge ใต้หัวเรื่องแล้ว ไม่ซ้ำในแผงนี้ */}
                      {editing && (
                      <div className="space-y-2">
                        <Label htmlFor="report_group">{t('pages.reportTemplates.columnReportGroup')} *</Label>
                        {isForm ? (
                            <>
                              <select
                                id="report_group"
                                name="report_group"
                                value={formData.report_group}
                                onFocus={() => setFieldErrors((prev) => ({ ...prev, report_group: '' }))}
                                onChange={(e) => {
                                  setFormData((prev) => ({ ...prev, report_group: e.target.value }));
                                  setFieldErrors((prev) => ({ ...prev, report_group: '' }));
                                  setError('');
                                }}
                                className={`flex h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring ${
                                  fieldErrors.report_group ? 'border-destructive' : 'border-input'
                                }`}
                              >
                                <option value="" disabled>{t('pages.reportTemplates.selectGroupPlaceholder')}</option>
                                {formData.report_group &&
                                  !FORM_REPORT_GROUPS.includes(
                                    formData.report_group as typeof FORM_REPORT_GROUPS[number],
                                  ) && (
                                    <option value={formData.report_group}>{formData.report_group}</option>
                                  )}
                                {FORM_REPORT_GROUPS.map((g) => (
                                  <option key={g} value={g}>{g}</option>
                                ))}
                              </select>
                              {fieldErrors.report_group && (
                                <p className="text-xs text-destructive-ink">{fieldErrors.report_group}</p>
                              )}
                            </>
                          ) : (
                            <>
                              <ReportGroupCombobox
                                id="report_group"
                                value={formData.report_group}
                                onChange={(v) => {
                                  setFormData((prev) => ({ ...prev, report_group: v }));
                                  setFieldErrors((prev) => ({ ...prev, report_group: '' }));
                                }}
                                groups={reportGroups.groups}
                                loading={reportGroups.loading}
                                error={reportGroups.error}
                                onRetry={reportGroups.retry}
                                invalid={!!fieldErrors.report_group}
                                placeholder={t('pages.reportTemplates.reportGroupPlaceholder')}
                                onOpenChange={handlePickerOpenChange}
                              />
                              {fieldErrors.report_group && (
                                <p className="text-xs text-destructive-ink">{fieldErrors.report_group}</p>
                              )}
                            </>
                          )}
                      </div>
                      )}

                      {editing && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-3">
                            {!isForm && (
                              <label className="flex items-center gap-2 text-sm cursor-pointer">
                                <input
                                  type="checkbox"
                                  id="is_standard"
                                  name="is_standard"
                                  checked={formData.is_standard}
                                  onChange={handleChange}
                                  className="h-4 w-4 rounded border-input"
                                />
                                {t('pages.reportTemplates.standard')}
                              </label>
                            )}
                            {isForm && (
                              <label className="flex items-center gap-2 text-sm cursor-pointer">
                                <input
                                  type="checkbox"
                                  id="is_default"
                                  name="is_default"
                                  checked={formData.is_default}
                                  onChange={handleChange}
                                  className="h-4 w-4 rounded border-input"
                                />
                                {t('pages.reportTemplates.defaultForGroup')}
                              </label>
                            )}
                            <label className="flex items-center gap-2 text-sm cursor-pointer">
                              <input
                                type="checkbox"
                                id="is_active"
                                name="is_active"
                                checked={formData.is_active}
                                onChange={handleChange}
                                className="h-4 w-4 rounded border-input"
                              />
                              {t('common.status.active')}
                            </label>
                          </div>
                          {formData.template_type === 'list' && (
                            <div className="space-y-2">
                              <label className="flex items-start gap-2 text-sm cursor-pointer">
                                <input
                                  type="checkbox"
                                  id="allow_run"
                                  name="allow_run"
                                  checked={formData.allow_run}
                                  onChange={handleChange}
                                  className="mt-0.5 h-4 w-4 rounded border-input"
                                />
                                <span>
                                  {t('pages.reportTemplates.allowRun')}
                                  <span className="block text-xs text-muted-foreground">{t('pages.reportTemplates.allowRunHint')}</span>
                                </span>
                              </label>
                              <label className="flex items-start gap-2 text-sm cursor-pointer">
                                <input
                                  type="checkbox"
                                  id="allow_export"
                                  name="allow_export"
                                  checked={formData.allow_export}
                                  onChange={handleChange}
                                  className="mt-0.5 h-4 w-4 rounded border-input"
                                />
                                <span>
                                  {t('pages.reportTemplates.allowExport')}
                                  <span className="block text-xs text-muted-foreground">{t('pages.reportTemplates.allowExportHint')}</span>
                                </span>
                              </label>
                              {formData.allow_export && !formData.export_xml.trim() && (
                                <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs">
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-ink" />
                                  <span>{t('pages.reportTemplates.allowExportNoXml')}</span>
                                </p>
                              )}
                              {!formData.allow_run && !formData.allow_export && (
                                <p className="text-xs text-muted-foreground">{t('pages.reportTemplates.bothOffHidden')}</p>
                              )}
                            </div>
                          )}
                          {isForm && (
                            <p className="text-xs text-muted-foreground">
                              {t('pages.reportTemplates.defaultNote')}
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </section>

                <section className="space-y-4 border-t pt-5">
                  <CardTitle className="text-base">{t('pages.reportTemplates.buScope')}</CardTitle>
                  {loading ? (
                    <>
                      <Skeleton className="h-9 w-full" />
                      <Skeleton className="h-9 w-full" />
                    </>
                  ) : (
                    <>
                      <BuScopeField
                        value={formData.bu_scope}
                        onChange={handleBuScopeChange}
                        editing={editing}
                        isForm={isForm}
                        simplified={buScopeSimplified}
                        error={fieldErrors.bu_scope}
                        onOpenChange={handlePickerOpenChange}
                      />
                      {!isForm && (
                        <div className="space-y-2">
                          <Label>{t('pages.reportTemplates.calculationMethodLabel')}</Label>
                          {editing ? (
                            <>
                              <div className="flex flex-wrap gap-x-4 gap-y-2">
                                {CALCULATION_METHODS.map((m) => (
                                  <label key={m} className="flex items-center gap-2 text-sm cursor-pointer">
                                    <input
                                      type="checkbox"
                                      id={`calculation_method_${m}`}
                                      checked={formData.calculation_methods.includes(m)}
                                      onChange={() => toggleCalculationMethod(m)}
                                      className="h-4 w-4 rounded border-input"
                                    />
                                    {t(CALCULATION_METHOD_KEYS[m])}
                                  </label>
                                ))}
                              </div>
                              <p className="text-xs text-muted-foreground">{t('pages.reportTemplates.calculationMethodHelp')}</p>
                            </>
                          ) : (
                            // badge คืน <span> ตอนเป็น "ทุกวิธี" — inline ใน space-y-2 จึงไปติดท้าย label; ห่อ div ให้ขึ้นบรรทัดใหม่
                            <div>
                              <CalculationMethodBadges methods={formData.calculation_methods} />
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </section>

                <section className="space-y-4 border-t pt-5">
                  <CardTitle className="text-base">{t('pages.reportTemplates.dataSource')}</CardTitle>
                  <div className="space-y-2">
                    <Label htmlFor="source_type">{t('pages.reportTemplates.sourceTypeLabel')}</Label>
                    {editing ? (
                      <select
                        id="source_type"
                        name="source_type"
                        value={formData.source_type}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            source_type: e.target.value as 'view' | 'function' | 'procedure',
                          }))
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <option value="view">{t('pages.reportTemplates.sourceTypeView')}</option>
                        <option value="function">{t('pages.reportTemplates.sourceTypeFunction')}</option>
                        <option value="procedure">{t('pages.reportTemplates.sourceTypeProcedure')}</option>
                      </select>
                    ) : (
                      <Badge variant="outline">{t(SOURCE_TYPE_OPTION_KEYS[formData.source_type])}</Badge>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="source_name">
                      {t('pages.reportTemplates.sourceName')} {formData.source_type !== 'view' && editing && '*'}
                    </Label>
                    {editing ? (
                      <>
                        <Input
                          type="text"
                          id="source_name"
                          name="source_name"
                          value={formData.source_name}
                          onChange={handleChange}
                          onFocus={handleFocus}
                          placeholder={t(SOURCE_NAME_PLACEHOLDER_KEYS[formData.source_type])}
                          className={fieldErrors.source_name ? 'border-destructive' : ''}
                        />
                        {fieldErrors.source_name && (
                          <p className="text-xs text-destructive-ink">{fieldErrors.source_name}</p>
                        )}

                        {/* Probe-BU picker — browse what exists in a tenant schema */}
                        <div className="rounded-md border border-dashed border-border p-2 bg-muted/30">
                          <div className="flex items-center gap-2">
                            <Label htmlFor="probe_bu" className="text-xs whitespace-nowrap">
                              {t('pages.reportTemplates.sampleDataFromBu')}
                            </Label>
                            {/* เลือกจากรายการ BU ไม่ใช่พิมพ์เอง — code พิมพ์ผิดได้ผลเป็น "โหลดไม่ได้" โดยไม่รู้ว่าผิดที่ไหน */}
                            <BusinessUnitCodePicker
                              id="probe_bu"
                              value={probeBuCode}
                              onChange={(code) => {
                                // picker แจ้ง onChange ซ้ำด้วย code เดิมหลัง hydrate — โหลดเฉพาะตอน code เปลี่ยนจริง
                                if (code === probeBuCode) return;
                                setProbeBuCode(code);
                                // ข้อความเดิมเป็นของ BU ก่อนหน้า — เปิด designer ใหม่จะโหลดด้วย BU นี้
                                setDesignerSourcesError('');
                                if (code) localStorage.setItem('report_template_probe_bu', code);
                                else localStorage.removeItem('report_template_probe_bu');
                                loadDbObjects(code);
                              }}
                              onOpenChange={handlePickerOpenChange}
                              canSearch
                              placeholder={t('pages.reportTemplates.sampleDataBuPlaceholder')}
                              className="flex-1"
                            />
                            {loadingDbObjects && (
                              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
                            )}
                          </div>
                          {dbObjectsFailed && !loadingDbObjects && (
                            <FetchErrorState
                              message={t('pages.reportTemplates.dbObjectsFailed', { bu: probeBuCode })}
                              onRetry={() => loadDbObjects(probeBuCode)}
                              className="mt-2 justify-start"
                            />
                          )}
                          {dbObjects && (
                            <div className="mt-2 space-y-1">
                              {(() => {
                                const list =
                                  formData.source_type === 'view'
                                    ? dbObjects.views
                                    : formData.source_type === 'function'
                                      ? dbObjects.functions
                                      : dbObjects.procedures;
                                const objectsLabel = t(OBJECT_LABEL_KEYS[formData.source_type].many);
                                if (list.length === 0) {
                                  return (
                                    <p className="text-[11px] text-muted-foreground italic">
                                      {t('pages.reportTemplates.noObjectsFound', {
                                        objects: objectsLabel,
                                        bu: probeBuCode,
                                      })}
                                    </p>
                                  );
                                }
                                return (
                                  <select
                                    aria-label={t('pages.reportTemplates.pickFromAria', {
                                      objects: objectsLabel,
                                      bu: probeBuCode,
                                    })}
                                    className="flex h-7 w-full rounded-md border border-input bg-background px-2 text-xs"
                                    value={
                                      list.some((o) => o.name === formData.source_name)
                                        ? formData.source_name
                                        : ''
                                    }
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        setFormData((prev) => ({ ...prev, source_name: e.target.value }));
                                      }
                                    }}
                                  >
                                    <option value="">
                                      {t('pages.reportTemplates.pickFromOption', {
                                        count: list.length,
                                        objects:
                                          list.length === 1
                                            ? t(OBJECT_LABEL_KEYS[formData.source_type].one)
                                            : objectsLabel,
                                        bu: probeBuCode,
                                      })}
                                    </option>
                                    {list.map((o) => (
                                      <option key={o.name} value={o.name}>
                                        {o.name}
                                      </option>
                                    ))}
                                  </select>
                                );
                              })()}
                            </div>
                          )}
                        </div>

                        <p className="text-xs text-muted-foreground">
                          {t('pages.reportTemplates.identifierNote')}
                        </p>
                      </>
                    ) : (
                      <ReadOnlyField value={formData.source_name} />
                    )}
                  </div>

                  {/* view ไม่รับพารามิเตอร์ — โหมดอ่านซ่อนทั้งส่วน แทนการโชว์คำอธิบายว่าส่วนนี้ไม่ใช้ */}
                  {(editing || formData.source_type !== 'view') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>
                        {t('pages.reportTemplates.sourceParams')}{' '}
                        {formData.source_type === 'view' && (
                          <span className="text-xs text-muted-foreground">
                            {t('pages.reportTemplates.notUsedForViews')}
                          </span>
                        )}
                      </Label>
                      {editing && formData.source_type !== 'view' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setFormData((prev) => ({
                              ...prev,
                              source_params: [...prev.source_params, { filter: '', type: '', nullable: false }],
                            }))
                          }
                        >
                          {t('pages.reportTemplates.addParam')}
                        </Button>
                      )}
                    </div>

                    {formData.source_params.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {formData.source_type === 'view'
                          ? t('pages.reportTemplates.viewsNoParams')
                          : t('pages.reportTemplates.noParamsYet')}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-[2fr_1fr_auto_auto] gap-2 text-xs font-medium text-muted-foreground">
                          <div>{t('pages.reportTemplates.paramFilterField')}</div>
                          <div>{t('pages.reportTemplates.paramPgType')}</div>
                          <div>{t('pages.reportTemplates.paramNullable')}</div>
                          <div></div>
                        </div>
                        {formData.source_params.map((p, i) => (
                          <div key={i} className="grid grid-cols-[2fr_1fr_auto_auto] gap-2 items-center">
                            {editing ? (
                              <>
                                <Input
                                  type="text"
                                  aria-label={t('pages.reportTemplates.paramFilterAria', { n: i + 1 })}
                                  value={p.filter}
                                  onChange={(e) =>
                                    setFormData((prev) => {
                                      const next = [...prev.source_params];
                                      next[i] = { ...next[i], filter: e.target.value };
                                      return { ...prev, source_params: next };
                                    })
                                  }
                                  placeholder={t('pages.reportTemplates.paramFilterPlaceholder')}
                                />
                                <Input
                                  type="text"
                                  aria-label={t('pages.reportTemplates.paramTypeAria', { n: i + 1 })}
                                  value={p.type}
                                  onChange={(e) =>
                                    setFormData((prev) => {
                                      const next = [...prev.source_params];
                                      next[i] = { ...next[i], type: e.target.value };
                                      return { ...prev, source_params: next };
                                    })
                                  }
                                  placeholder={t('pages.reportTemplates.paramTypePlaceholder')}
                                />
                                <input
                                  type="checkbox"
                                  aria-label={t('pages.reportTemplates.paramNullableAria', { n: i + 1 })}
                                  checked={p.nullable}
                                  onChange={(e) =>
                                    setFormData((prev) => {
                                      const next = [...prev.source_params];
                                      next[i] = { ...next[i], nullable: e.target.checked };
                                      return { ...prev, source_params: next };
                                    })
                                  }
                                  className="h-4 w-4 mx-2"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  aria-label={
                                    p.filter
                                      ? t('pages.reportTemplates.removeParamNamedAria', { name: p.filter })
                                      : t('pages.reportTemplates.removeParamAria', { n: i + 1 })
                                  }
                                  className={HIT_SLOP_44}
                                  onClick={() =>
                                    setFormData((prev) => ({
                                      ...prev,
                                      source_params: prev.source_params.filter((_, idx) => idx !== i),
                                    }))
                                  }
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </>
                            ) : (
                              <>
                                <div className="text-sm font-mono">{p.filter}</div>
                                <div className="text-sm font-mono text-muted-foreground">{p.type || '-'}</div>
                                <div className="text-xs">{p.nullable ? t('pages.reportTemplates.yes') : t('pages.reportTemplates.no')}</div>
                                <div></div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {formData.source_type === 'procedure' && editing && (
                      <p className="text-xs text-muted-foreground italic">
                        {t('pages.reportTemplates.procedureNote')}
                      </p>
                    )}
                  </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="builder_key">{t('pages.reportTemplates.builderKey')}</Label>
                    {editing ? (
                      <Input
                        type="text"
                        id="builder_key"
                        name="builder_key"
                        value={formData.builder_key}
                        onChange={handleChange}
                        placeholder={t('pages.reportTemplates.builderKeyPlaceholder')}
                      />
                    ) : (
                      <ReadOnlyField value={formData.builder_key} />
                    )}
                  </div>
                </section>
              </Card>
            </div>

            {/* Right column — ปักไว้ใต้แถบบน (h-16) ให้โค้ดอยู่ในสายตาตลอดที่เลื่อนฟอร์มซ้าย */}
            <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
              <Card>
                <CardHeader>
                  {/* แถบนี้เคยเขียน count badge กับจุดแดง error ขึ้นมาเอง ซึ่งเป็น markup
                      ชุดเดียวกับที่ `TabStrip` วาดจาก prop `count` และ `hasError` เป๊ะ ๆ
                      panel ยังเป็น <div hidden> เหมือนเดิม — `TabStrip` วาดแค่แถบ ไม่ถือ
                      เนื้อหา ตัว CodeMirror จึงยัง mount ค้างไว้ตามที่ pages/CLAUDE.md สั่ง
                      ตัวอย่าง Dialog ไม่มีแท็บของตัวเองแล้ว อยู่ใน panel `dialog` คู่กับ editor */}
                  <TabStrip tabs={XML_TABS} value={activeTab} onChange={setActiveTab} />
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <Skeleton className="h-80 w-full" />
                  ) : (
                    <>
                      {/* `label` ของ XmlEditor ไม่ถูก render ที่ไหนเลย — ใช้ตั้งชื่อไฟล์ดาวน์โหลด
                          เมื่อไม่ได้ส่ง `filename` มา (XmlEditor.tsx:192) ที่นี่ส่ง filename มาแล้ว
                          จึงไม่แปล: แปลไปผู้ใช้ไม่เห็นอะไรต่างเลย แต่ถ้าวันหลังมีใครถอด filename ออก
                          ชื่อไฟล์จะกลายเป็นภาษาไทย */}
                      {/* Dialog XML กับตัวอย่างอยู่แท็บเดียว — พิมพ์แล้วเห็นผลทันที · คู่กันที่ 2xl (1536px)
                          ซ้อนบน-ล่างต่ำกว่านั้น · grid อยู่ div ใน เพื่อไม่ให้ display ไปชนกับ [hidden] */}
                      <div hidden={activeTab !== 'dialog'}>
                        <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
                          <XmlEditor
                            value={formData.dialog}
                            onChange={handleXmlChange('dialog')}
                            onParseChange={setDialogValidation}
                            label="Dialog"
                            filename="dialog.xml"
                            uploadAccept=".xml,.txt"
                            readOnly={!editing}
                            minHeight={splitView ? 360 : 240}
                            maxHeight={splitView ? EDITOR_MAX_HEIGHT : 240}
                          />
                          {/* ซ้อนบน-ล่าง: การ์ดปักที่ top-20 · วัดที่ 1366×768 แล้ว 33rem = top-20 + ส่วนที่เหลือของการ์ด (~427px: แท็บ, toolbar, editor 240px, padding)
                              ให้ท้ายตัวอย่างอยู่ในจอขณะการ์ดปัก */}
                          <div className="min-w-0 lg:max-h-[calc(100vh-33rem)] lg:overflow-y-auto 2xl:max-h-[calc(100vh-21rem)]">
                            <DialogPreview
                              xml={formData.dialog}
                              onChange={editing ? handleXmlChange('dialog') : undefined}
                              onDragActiveChange={handleDialogDragActive}
                            />
                          </div>
                        </div>
                      </div>
                      <div hidden={activeTab !== 'content'}>
                        <XmlEditor
                          value={formData.content}
                          onChange={handleXmlChange('content')}
                          onParseChange={setContentValidation}
                          label="Content"
                          filename="content.xml"
                          uploadAccept=".frx,.xml,.txt"
                          readOnly={!editing}
                          minHeight={360}
                          maxHeight={EDITOR_MAX_HEIGHT}
                        />
                        {contentError && (
                          <p role="alert" className="mt-2 text-xs text-destructive-ink">
                            {contentError}
                          </p>
                        )}
                      </div>
                      <div hidden={activeTab !== 'export'}>
                        <XmlEditor
                          value={formData.export_xml}
                          onChange={handleXmlChange('export_xml')}
                          onParseChange={setExportValidation}
                          label="Export"
                          filename="export.xml"
                          uploadAccept=".xml,.txt"
                          readOnly={!editing}
                          minHeight={360}
                          maxHeight={EDITOR_MAX_HEIGHT}
                        />
                        {exportWarnings.length > 0 && (
                          <ul className="mt-3 space-y-1 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                            {exportWarnings.map((text, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-ink" />
                                <span>{text}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div hidden={activeTab !== 'designer' || !isDesignerFormat}>
                        <div className="flex flex-col items-start gap-3 rounded-md border p-4">
                          <LayoutTemplate className="h-5 w-5 text-muted-foreground" aria-hidden />
                          <p className="text-sm">
                            {formData.content.trim()
                              ? t('pages.reportTemplates.designer.statusDesigner')
                              : t('pages.reportTemplates.designer.statusEmpty')}
                          </p>
                          {editing ? (
                            <Button type="button" onClick={openDesigner} disabled={loadingDesignerSources}>
                              {loadingDesignerSources && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                              {formData.content.trim()
                                ? t('pages.reportTemplates.designer.open')
                                : t('pages.reportTemplates.designer.create')}
                            </Button>
                          ) : (
                            <p className="text-xs text-muted-foreground">{t('pages.reportTemplates.designer.editFirst')}</p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {probeBuCode
                              ? t('pages.reportTemplates.designer.sourcesFromBu', { bu: probeBuCode })
                              : t('pages.reportTemplates.designer.sourcesNoBu')}
                          </p>
                          {designerSources && designerSources.sources.length > 0 && (
                            <p className="text-xs text-muted-foreground">
                              {t('pages.reportTemplates.designer.sourcesLoaded', {
                                names: designerSources.sources.map((s) => s.name).join(', '),
                                origin: designerSources.origin,
                              })}
                            </p>
                          )}
                          {designerSources && designerSources.sources.length === 0 && (
                            <p className="text-xs text-warning-ink">
                              {t('pages.reportTemplates.designer.sourcesNone', { note: designerSources.note ?? '' })}
                            </p>
                          )}
                          {designerSourcesError && (
                            <p className="text-xs text-destructive">
                              {designerSourcesError}
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </form>
      </div>

      {designerOpen && editing && (
        <Suspense fallback={null}>
          <CarmenReportDesignerOverlay
            initialContent={formData.content}
            lang={lang}
            title={
              pickLocalized({ en: formData.name, th: formData.name_th }, '', lang) ||
              t('pages.reportTemplates.designer.tab')
            }
            onChange={handleXmlChange('content')}
            dataSources={designerPreviewSources}
            mainSourceName={formData.template_type === 'list' ? formData.source_name.trim() : undefined}
            datasetOptions={formData.template_type === 'list' ? datasetOptions : undefined}
            loadSubreportOptions={loadSubreportOptions}
            loadSubreport={loadSubreport}
            loadFrxSourceOptions={loadFrxSourceOptions}
            loadFrxSource={loadFrxSource}
            parameterNames={parameterNames}
            previewParameters={previewParameters}
            onClose={() => setDesignerOpen(false)}
            onCancel={() => {
              handleXmlChange('content')(designerSnapshotRef.current);
              setDesignerOpen(false);
            }}
          />
        </Suspense>
      )}

      {/* Sticky action bar */}
      {editing && (
        <div className="unsaved-bar fixed bottom-0 left-0 right-0 md:left-16 lg:left-60 z-40">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 sm:px-6 py-3">
            {/* ตัวเลือก revision อยู่ฝั่งสถานะ — จอแคบได้ 2 แถว (สถานะ+ตัวเลือก / ยกเลิก+บันทึก) ไม่ใช่ 3 */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm">
                {hasChanges ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-warning animate-pulse" />
                    <span>{t('common.state.unsavedChanges')}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">{t('common.state.noChanges')}</span>
                )}
              </div>
              {revision && (
                <RevisionBumpToggle
                  current={revision}
                  value={revisionBump}
                  onChange={setRevisionBump}
                  disabled={saving}
                />
              )}
            </div>
            <div className="ml-auto flex items-center gap-2">
              {!isNew && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  <X className="mr-2 h-4 w-4" />
                  {t('common.cancel')}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                disabled={saving || (!isNew && !hasChanges)}
                onClick={() => formRef.current?.requestSubmit()}
              >
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                {saving
                  ? t('common.busy.saving')
                  : isNew
                    ? t('pages.reportTemplates.createTemplate')
                    : t('common.action.saveChanges')}
              </Button>
            </div>
          </div>
        </div>
      )}

      <DevDebugSheet
        title="Report Template Debug"
        tabs={[
          { key: 'template', label: 'Template', data: rawResponse, endpoint: `GET /api-system/report-templates/${id}` },
          {
            key: 'db-objects',
            label: 'DB Objects',
            data: dbObjects,
            endpoint: `GET /api-system/report-templates/db-objects?bu_code=${probeBuCode || '<bu_code>'}`,
          },
        ]}
        fabClassName="bottom-20"
      />
      {id ? (
        <DuplicateTemplateDialog
          templateId={duplicateOpen ? id : null}
          sourceName={String((templateRecord as { name?: string } | null)?.name ?? '')}
          onOpenChange={setDuplicateOpen}
        />
      ) : null}
    </Layout>
  );
};

export default ReportTemplateEdit;
