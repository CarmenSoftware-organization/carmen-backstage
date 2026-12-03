// ช่อง `template_format` บอกว่า `content` เป็นอะไร: fastreport = FastReport XML (.frx),
// carmen_report_designer = CarmenReport XML ของ Carmen Report Designer · backend รุ่นเก่ายังไม่ส่งช่องนี้
// จึงเดาจากเนื้อหา: JSON ของ designer แบบเดิม (`bands` เป็น array) หรือ <CarmenReport> = designer
// `template_format` says what `content` holds; until the backend returns it, sniff the content.
import { isCarmenReportXml, parseReportContent } from '../carmenReportDesigner/engine/xml';
import { BU_PARAM_KEYS, PARAM_PREFIX, REPORT_QR_LINK, REPORT_REVISION, type ReportParams } from '../carmenReportDesigner/engine/params';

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
 * `designerListData` rule: the `role="main"` source takes the sample keyed `mainKey` (the template's `source_name`); else name, then id (case-insensitive), else — list templates only — the first
 * source. Sets `previewFor` to the matched source id; rows are never written into the template.
 * ผูกแหล่งตัวอย่างจาก BU เข้ากับแหล่งของเทมเพลตเพื่อ preview เท่านั้น (กฎเดียวกับ micro-report)
 */
export function bindPreviewSources<T extends { key: string; name: string }>(
  content: string,
  sources: T[],
  templateType: string,
  mainKey?: string,
): (T & { previewFor?: string })[] {
  if (!content.trim()) return sources;
  let ids: { id: string; name: string; main: boolean; dataset: boolean }[];
  try {
    ids = parseReportContent(content).dataSources.map((d) => ({ id: d.id, name: d.name, main: d.role === 'main', dataset: d.type === 'dataset' }));
  } catch {
    return sources;
  }
  const claimed = new Set<string>();
  const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return sources.map((s) => {
    const free = ids.filter((d) => !claimed.has(d.id));
    // A dataset source only ever takes the host sample keyed by its own id, never the main/list rows.
    const freeNonDataset = free.filter((d) => !d.dataset);
    // The BU sample named `source_name` feeds the role="main" source first (when the caller says which).
    const hit =
      (mainKey !== undefined && eq(s.key, mainKey) ? freeNonDataset.find((d) => d.main) : undefined) ??
      freeNonDataset.find((d) => eq(d.name, s.key)) ??
      free.find((d) => eq(d.id, s.key)) ??
      (templateType === 'list' && claimed.size === 0 ? freeNonDataset[0] : undefined);
    if (!hit) return s;
    claimed.add(hit.id);
    return { ...s, previewFor: hit.id };
  });
}

/**
 * Names of the Dialog controls (`Date`, `Lookup` and `TextBox` Name attributes, also inside `Group`)
 * in document order, de-duplicated. Malformed or empty XML gives [].
 * Keep the control set in sync with `parseDialogDefs` in micro-report service/template_filter_inject.go.
 * ชื่อ control ใน Dialog XML ที่ผู้ใช้กรอก (Date/Lookup/TextBox) ไว้ให้ designer แสดงเป็น Param.<ชื่อ>
 */
export function dialogParamNames(dialogXml: string): string[] {
  if (!dialogXml.trim()) return [];
  const doc = new DOMParser().parseFromString(dialogXml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const el of Array.from(doc.getElementsByTagName('*'))) {
    if (el.localName !== 'Date' && el.localName !== 'Lookup' && el.localName !== 'TextBox') continue;
    const name = el.getAttribute('Name')?.trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

/**
 * Sample values for the designer Preview: the BU's `BU.*` values plus one `Param.<name>` per Dialog
 * control — `today` for date-like names (ending in Date, DateFrom, DateTo), else a `‹name›` marker.
 */
export function previewParams(
  names: string[],
  bu: Record<string, string> | undefined,
  today: string,
): ReportParams {
  // Without a probe BU every BU.* value is empty (never the literal `[BU.X]`).
  const out: Record<string, string> = Object.fromEntries(BU_PARAM_KEYS.map((k) => [k, '']));
  Object.assign(out, bu ?? {});
  // Preview-only samples so the QR and the revision stamp show; real prints get the real values.
  out[REPORT_QR_LINK] = 'https://example.com/qr/sample';
  out[REPORT_REVISION] = `Rev. 1.0 (${today})`;
  for (const name of names) {
    out[PARAM_PREFIX + name] = /(Date|DateFrom|DateTo)$/.test(name) ? today : `\u2039${name}\u203a`;
  }
  return out;
}
