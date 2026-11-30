// ขอบเขต BU ของ report template — แปลงระหว่างคู่ allow/deny ที่เก็บใน DB กับโหมดเดียว + รายการ BU
// backend (micro-report TemplateAvailability, gateway visible-to-bu): deny ชนะเสมอ, allow ว่าง = ทุก BU
// → allow+deny พร้อมกันไม่ได้แสดงอะไรเกินสามโหมดนี้

export type BuScopeMode = 'all' | 'only' | 'except';

export interface BuScope {
  mode: BuScopeMode;
  /** trim + ไม่ซ้ำ + เรียงแล้วเสมอ */
  codes: string[];
}

/** เหมือน ParseBuList ของ micro-report: CSV string, string[], หรือว่าง */
export function parseBuList(v: unknown): string[] {
  const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  if (typeof v === 'string') return split(v);
  if (Array.isArray(v)) return v.flatMap((x) => (typeof x === 'string' ? split(x) : []));
  return [];
}

export function normalizeCodes(codes: string[]): string[] {
  return Array.from(new Set(codes.map((c) => c.trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b),
  );
}

/**
 * allow ไม่ว่าง → only (allow − deny ซึ่งให้ผลเท่าเดิม) · deny ไม่ว่าง → except · นอกนั้น all
 * `simplified` = เดิมมีทั้งสองรายการ. allow − deny ว่างได้ (เดิมไม่มี BU ไหนเห็น) —
 * หน้าจะไม่ยอมบันทึก only ที่ว่าง จึงไม่มีทางกลายเป็น "ทุก BU" เงียบ ๆ
 */
export function deriveBuScope(allow: unknown, deny: unknown): BuScope & { simplified: boolean } {
  const a = parseBuList(allow);
  const d = parseBuList(deny);
  if (a.length > 0) {
    const denied = new Set(d);
    return { mode: 'only', codes: normalizeCodes(a.filter((c) => !denied.has(c))), simplified: d.length > 0 };
  }
  if (d.length > 0) return { mode: 'except', codes: normalizeCodes(d), simplified: false };
  return { mode: 'all', codes: [], simplified: false };
}

export function buScopePayload(scope: BuScope): {
  allow_business_unit: string;
  deny_business_unit: string;
} {
  const csv = scope.codes.join(',');
  if (scope.mode === 'only') return { allow_business_unit: csv, deny_business_unit: '' };
  if (scope.mode === 'except') return { allow_business_unit: '', deny_business_unit: csv };
  return { allow_business_unit: '', deny_business_unit: '' };
}
