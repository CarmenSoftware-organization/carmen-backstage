// ช่อง `content` ของ report template เก็บได้สองแบบ: FastReport XML (.frx) แบบเดิม
// หรือ report JSON ของ Report Designer (src/reportDesigner) ยังไม่มีช่องบอก format ฝั่ง backend
// จึงแยกจากเนื้อหาเอง: ว่าง = ยังไม่มี template, ขึ้นต้นด้วย `{` และ parse ได้ object ที่มี
// `bands` เป็น array = JSON ของ designer, นอกนั้นถือเป็น XML
// The `content` column holds either FastReport XML or a designer report JSON; with no format
// column in the backend yet, tell them apart by content.

export type ContentKind = 'empty' | 'designer' | 'xml';

export function contentKind(content: string): ContentKind {
  const text = content.trim();
  if (!text) return 'empty';
  if (!text.startsWith('{')) return 'xml';
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === 'object' && Array.isArray((parsed as { bands?: unknown }).bands)
      ? 'designer'
      : 'xml';
  } catch {
    return 'xml';
  }
}
