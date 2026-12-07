import type { ReportTemplate } from '../../../services/reportTemplateService';
import { BACKUP_FIELDS, toBackupTemplate, type BackupTemplate } from './reportTemplateBackup';
import { templateFormat } from './designerReport';

/**
 * แปลงแถวในไฟล์ backup เป็น payload ของ create/update
 * - หยิบเฉพาะ BACKUP_FIELDS (ไม่มี id/version) และตัด view_name (DTO ไม่รับ — gateway strip ทิ้งอยู่แล้ว แต่ไม่ส่งเลยดีกว่า)
 * - name_i18n null = ไม่มี → ไม่ส่ง; ถ้ามีให้ en = name เสมอ (backend ปฏิเสธ th ที่ไม่มี en; parseBackup normalize name แล้ว)
 * - description เดี่ยวคือค่าจริงของ EN: ประกอบ description_i18n จาก description + th ของไฟล์
 *   เพื่อไม่ให้ description_i18n: null ไปล้าง description ที่มีค่าอยู่
 * - source_params / signature_config ที่ seeder ของ micro-report เก็บเป็น {} → เติม params/blocks เป็น []
 */
export function templatePayload(tpl: BackupTemplate, mode: 'create' | 'update'): Partial<ReportTemplate> {
  // ไฟล์มาจากภายนอก — หยิบเฉพาะฟิลด์ที่ backup รู้จัก ห้าม spread ทั้งก้อน (กัน mass assignment
  // เช่น doc_version/deleted_at/created_by_id ที่แอบใส่มาในไฟล์)
  const picked: Record<string, unknown> = {};
  for (const key of BACKUP_FIELDS) if (key in tpl) picked[key] = (tpl as Record<string, unknown>)[key];
  const {
    view_name: _viewName,
    name_i18n, description_i18n, source_params, signature_config, ...rest
  } = picked as BackupTemplate;
  const out: Partial<ReportTemplate> = { ...rest };
  // create: ไฟล์เก่าไม่มี template_format → backend ใช้ fastreport แล้วปฏิเสธเนื้อหา designer จึงส่งค่าที่เดาจากเนื้อหา
  // update: ห้ามส่งเด็ดขาด (backend ตอบ 400 FORMAT_LOCKED ถ้าต่างจากที่เก็บ)
  if (mode === 'create') {
    out.template_format = templateFormat({ template_format: rest.template_format, content: rest.content ?? '' });
  } else {
    delete out.template_format;
  }

  if (name_i18n) out.name_i18n = { ...name_i18n, en: rest.name };

  const description = rest.description as string | null | undefined;
  if (description !== undefined) {
    const { en: _staleEn, ...others } = description_i18n ?? {};
    const merged = { ...others, ...(description?.trim() ? { en: description } : {}) };
    out.description_i18n = Object.keys(merged).length ? merged : null;
  } else if (description_i18n !== undefined) {
    out.description_i18n = description_i18n;
  }

  out.source_params = Array.isArray(source_params?.params) ? source_params : { ...source_params, params: [] };
  out.signature_config = Array.isArray(signature_config?.blocks)
    ? signature_config
    : { ...signature_config, blocks: [] };
  return out;
}


/**
 * payload สำหรับ "Duplicate" — สร้างสำเนาของ template ต้นฉบับด้วยชื่อใหม่
 * ไม่ active, ไม่ default (กันชน partial index ของ is_default), is_standard: form = true (ReportTemplateEdit บังคับ form เป็น standard), list = false (สำเนาคือของที่ผู้ใช้ทำเอง = Custom) และไม่ส่ง change_type
 */
export function duplicatePayload(source: ReportTemplate, name: string): Partial<ReportTemplate> {
  const trimmed = name.trim();
  const out = templatePayload(toBackupTemplate(source as Partial<ReportTemplate> & Record<string, unknown>), 'create');
  out.name = trimmed;
  if (source.name_i18n) out.name_i18n = { ...source.name_i18n, en: trimmed };
  else delete out.name_i18n;
  out.is_active = false;
  out.is_default = false;
  out.is_standard = source.template_type === 'form';
  delete out.change_type;
  return out;
}

/** สำเนาที่แปลง FastReport → Carmen Report Designer แล้ว: เนื้อหาเป็น XML ของ designer และ format ตามนั้น */
export function convertedDuplicatePayload(source: ReportTemplate, name: string, xml: string): Partial<ReportTemplate> {
  return { ...duplicatePayload(source, name), content: xml, template_format: 'carmen_report_designer' };
}
