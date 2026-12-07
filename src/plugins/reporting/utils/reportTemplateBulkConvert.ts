import reportTemplateService, { type ReportTemplate } from '../../../services/reportTemplateService';
import { convertFrxToXml, FrxConvertError, type ConversionIssue } from '../carmenReportDesigner/convert/frx';
import { convertedDuplicatePayload } from './reportTemplatePayload';
import { mapWithConcurrency } from '../../../utils/concurrent';
import { getErrorCode } from '../../../utils/errorParser';

/**
 * แปลงเทมเพลต FastReport ทุกตัวเป็นสำเนา Carmen Report Designer ชื่อ "<name> v2" (Inactive)
 * ต้นฉบับไม่ถูกแตะ — การสลับใช้งานทำมือทีละตัวทีหลัง
 * spec: docs/superpowers/specs/2026-11-30-fastreport-bulk-convert-v2-design.md
 */

/** conflict = ชื่อ "<name> v2" ถูกเทมเพลตอื่นที่ไม่ใช่สำเนา designer ใช้อยู่ (หรือชนกันเองในรอบเดียวกัน) — ยังไม่ได้แปลง */
export type BulkConvertOutcome = 'created' | 'skipped' | 'conflict' | 'failed' | 'error';

export interface BulkConvertResult {
  sourceId: string;
  sourceName: string;
  v2Name: string;
  outcome: BulkConvertOutcome;
  /** created เท่านั้น */
  newId?: string;
  /** created เท่านั้น; ที่เหลือเป็น [] */
  issues: ConversionIssue[];
  /** ข้อความของ failed / error */
  detail?: string;
}

export interface BulkConvertSource {
  id: string;
  name: string;
}

const CONCURRENCY = 4;
const PAGE_SIZE = 100;

export function v2NameOf(name: string): string {
  return `${name.trim()} v2`;
}

/** รวบ id+name ของ FastReport ทุกตัวจาก server — ไม่ใช้ฟิลเตอร์/หน้าที่ผู้ใช้เปิดอยู่ */
export async function listFastReportTemplates(): Promise<BulkConvertSource[]> {
  const advance = JSON.stringify({ where: { template_format: 'fastreport', deleted_at: null } });
  const out: BulkConvertSource[] = [];
  for (let page = 1; ; page += 1) {
    const res: any = await reportTemplateService.getAll({ page, perpage: PAGE_SIZE, advance });
    const inner = res?.data?.data ?? res?.data ?? res;
    const items: ReportTemplate[] = Array.isArray(inner) ? inner : (inner?.data ?? []);
    for (const r of items) out.push({ id: r.id, name: r.name });
    const total: number | undefined = (inner?.paginate ?? res?.data?.paginate ?? res?.paginate)?.total;
    // ไม่มี paginate → ไม่รู้ total ให้ดูว่าหน้านี้เต็มไหมแทน ไม่งั้นจะหยุดที่หน้าแรกเงียบ ๆ
    if (items.length === 0 || (total !== undefined ? out.length >= total : items.length < PAGE_SIZE)) break;
  }
  return out;
}

/** เทมเพลตที่ใช้ชื่อนี้อยู่เป็น Carmen Report Designer หรือไม่ */
async function isDesignerCopy(name: string): Promise<boolean> {
  const advance = JSON.stringify({ where: { name, deleted_at: null } });
  const res: any = await reportTemplateService.getAll({ page: 1, perpage: 1, advance });
  const inner = res?.data?.data ?? res?.data ?? res;
  const items: ReportTemplate[] = Array.isArray(inner) ? inner : (inner?.data ?? []);
  return items.length > 0 && items[0].template_format === 'carmen_report_designer';
}

async function convertOne(item: BulkConvertSource, describeError: (err: unknown) => string): Promise<BulkConvertResult> {
  const v2Name = v2NameOf(item.name);
  const base = { sourceId: item.id, sourceName: item.name, v2Name, issues: [] as ConversionIssue[] };
  try {
    const res = await reportTemplateService.getById(item.id);
    const source = (res?.data ?? res) as ReportTemplate;
    const converted = convertFrxToXml(source.content ?? '', { name: v2Name, dialogXml: source.dialog });
    const created = await reportTemplateService.create(convertedDuplicatePayload(source, v2Name, converted.xml));
    const newId = (created?.data ?? created)?.id as string | undefined;
    return { ...base, outcome: 'created', newId, issues: converted.issues };
  } catch (err: unknown) {
    if (err instanceof FrxConvertError) return { ...base, outcome: 'failed', detail: err.message };
    if (getErrorCode(err) === 'REPORT_TEMPLATE_NAME_ALREADY_EXISTS') {
      // ชื่อห้ามซ้ำทั้งระบบ — ข้ามได้ก็ต่อเมื่อเจ้าของชื่อคือสำเนา designer (v2 จากรอบก่อน) ไม่งั้นต้นฉบับยังไม่ถูกแปลง
      try {
        return { ...base, outcome: (await isDesignerCopy(v2Name)) ? 'skipped' : 'conflict' };
      } catch (lookupErr: unknown) {
        return { ...base, outcome: 'error', detail: describeError(lookupErr) };
      }
    }
    return { ...base, outcome: 'error', detail: describeError(err) };
  }
}

/** แปลงทีละตัว (พร้อมกัน 4) — ตัวที่พังไม่หยุดทั้งรอบ; ผลเรียงตามลำดับ input */
export async function bulkConvertToV2(
  items: BulkConvertSource[],
  onProgress: (done: number, total: number) => void,
  describeError: (err: unknown) => string,
): Promise<BulkConvertResult[]> {
  const results: BulkConvertResult[] = new Array(items.length);
  let done = 0;
  // ต้นฉบับสองตัวที่ได้ชื่อ v2 เดียวกัน (เช่น "A" กับ "A ") — ตัวแรกได้ไป ตัวหลังเป็น conflict แทนที่จะแข่งกันแบบสุ่ม
  const seen: Record<string, true> = Object.create(null);
  const dup = items.map((it) => {
    const key = v2NameOf(it.name).toLowerCase();
    if (seen[key]) return true;
    seen[key] = true;
    return false;
  });
  await mapWithConcurrency(
    items,
    CONCURRENCY,
    (item, i) =>
      dup[i]
        ? Promise.resolve<BulkConvertResult>({ sourceId: item.id, sourceName: item.name, v2Name: v2NameOf(item.name), outcome: 'conflict', issues: [] })
        : convertOne(item, describeError),
    (item, i, result, err) => {
      done += 1;
      results[i] = result ?? {
        sourceId: item.id,
        sourceName: item.name,
        v2Name: v2NameOf(item.name),
        outcome: 'error',
        issues: [],
        detail: describeError(err),
      };
      onProgress(done, items.length);
    },
  );
  return results;
}

export interface BulkConvertCsvRow {
  template: string;
  outcome: BulkConvertOutcome;
  band: string;
  element: string;
  level: string;
  message: string;
  original: string;
}

/**
 * หนึ่งแถวต่อ issue; ตัวที่ไม่มี issue ก็ได้หนึ่งแถว เพื่อให้ skipped/conflict/failed โผล่ใน CSV
 * detailOf ให้ข้อความของแถวที่ไม่มี issue (ข้อความเดียวกับตารางสรุป แปลภาษาแล้ว)
 */
export function issueCsvRows(results: BulkConvertResult[], detailOf: (r: BulkConvertResult) => string): BulkConvertCsvRow[] {
  const rows: BulkConvertCsvRow[] = [];
  for (const r of results) {
    if (r.issues.length === 0) {
      rows.push({ template: r.v2Name, outcome: r.outcome, band: '', element: '', level: '', message: detailOf(r), original: '' });
      continue;
    }
    for (const i of r.issues) {
      rows.push({
        template: r.v2Name,
        outcome: r.outcome,
        band: i.band ?? '',
        element: i.element ?? '',
        level: i.level,
        message: i.message,
        original: i.original ?? '',
      });
    }
  }
  return rows;
}
