// ช่อง `template_format` บอกว่า `content` เป็นอะไร: fastreport = FastReport XML (.frx),
// carmen_report_designer = CarmenReport XML ของ Carmen Report Designer · backend รุ่นเก่ายังไม่ส่งช่องนี้
// จึงเดาจากเนื้อหา: JSON ของ designer แบบเดิม (`bands` เป็น array) หรือ <CarmenReport> = designer
// `template_format` says what `content` holds; until the backend returns it, sniff the content.
import { isCarmenReportXml } from '../carmenReportDesigner/engine/xml';

export type TemplateFormat = 'fastreport' | 'carmen_report_designer';

function isLegacyDesignerJson(text: string): boolean {
  if (!text.startsWith('{')) return false;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === 'object' && Array.isArray((parsed as { bands?: unknown }).bands);
  } catch {
    return false;
  }
}

export function templateFormat(t: { template_format?: string; content: string }): TemplateFormat {
  if (t.template_format === 'fastreport' || t.template_format === 'carmen_report_designer') return t.template_format;
  const text = (t.content ?? '').trim();
  return isLegacyDesignerJson(text) || isCarmenReportXml(text) ? 'carmen_report_designer' : 'fastreport';
}
