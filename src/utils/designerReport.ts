// ช่อง `template_format` บอกว่า `content` เป็นอะไร: fastreport = FastReport XML (.frx),
// carmen_report_designer = CarmenReport XML ของ Carmen Report Designer · backend รุ่นเก่ายังไม่ส่งช่องนี้
// จึงเดาจากเนื้อหา: JSON ของ designer แบบเดิม (`bands` เป็น array) หรือ <CarmenReport> = designer
// `template_format` says what `content` holds; until the backend returns it, sniff the content.
import { isCarmenReportXml, parseReportContent } from '../carmenReportDesigner/engine/xml';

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

/**
 * Bind BU sample sources to the template's own sources for the designer Preview, by micro-report's
 * `designerListData` rule: name, then id (case-insensitive), else — list templates only — the first
 * source. Sets `previewFor` to the matched source id; rows are never written into the template.
 * ผูกแหล่งตัวอย่างจาก BU เข้ากับแหล่งของเทมเพลตเพื่อ preview เท่านั้น (กฎเดียวกับ micro-report)
 */
export function bindPreviewSources<T extends { key: string; name: string }>(
  content: string,
  sources: T[],
  templateType: string,
): (T & { previewFor?: string })[] {
  if (!content.trim()) return sources;
  let ids: { id: string; name: string }[];
  try {
    ids = parseReportContent(content).dataSources.map((d) => ({ id: d.id, name: d.name }));
  } catch {
    return sources;
  }
  const claimed = new Set<string>();
  const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return sources.map((s) => {
    const free = ids.filter((d) => !claimed.has(d.id));
    const hit =
      free.find((d) => eq(d.name, s.key)) ??
      free.find((d) => eq(d.id, s.key)) ??
      (templateType === 'list' && claimed.size === 0 ? free[0] : undefined);
    if (!hit) return s;
    claimed.add(hit.id);
    return { ...s, previewFor: hit.id };
  });
}
