/**
 * ตำแหน่งที่ plugin ขอวางแถวของตัวเอง — อ้างอิงแถวของ core ด้วยคีย์ (path ของเมนู หรือ key ของฟีเจอร์)
 * Where a plugin row asks to sit, relative to another row's key. Anchors should name core rows:
 * a plugin may be uninstalled, and a missing anchor falls back to group placement.
 */
export interface Anchor {
  after?: string;
  before?: string;
}

/**
 * แทรกรายการของ plugin เข้าไปในรายการของ core โดยรักษากฎ "กลุ่มเดียวกันต้องอยู่ติดกัน"
 * (Sidebar และหน้าสวิตช์ฟีเจอร์จัดกลุ่มจากแถวที่ groupKey ซ้ำกันติด ๆ)
 *
 * ลำดับการตัดสิน:
 * 1. มี `after` / `before` และหาแถวนั้นเจอ → วางถัดจาก / ก่อนแถวนั้น
 * 2. กลุ่มมีอยู่แล้ว → ต่อท้ายแถวสุดท้ายของกลุ่มนั้น
 * 3. กลุ่มยังไม่มี → วางก่อนแถวแรกของกลุ่มที่อยู่หลังกว่าใน `groupOrder`
 * 4. กลุ่มไม่อยู่ใน `groupOrder` → ต่อท้ายสุด
 *
 * The anchor fields are stripped from the output, so callers get plain rows back.
 */
export function mergeByGroup<T extends { groupKey?: string }>(
  core: readonly T[],
  extra: readonly (T & Anchor)[],
  groupOrder: readonly string[],
  keyOf: (row: T) => string,
): T[] {
  const out = [...core];
  const rank = (g: string | undefined) => {
    const i = g === undefined ? -1 : groupOrder.indexOf(g);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  for (const { after, before, ...rest } of extra) {
    const item = rest as unknown as T;
    if (after !== undefined) {
      const i = out.findIndex((o) => keyOf(o) === after);
      if (i !== -1) {
        out.splice(i + 1, 0, item);
        continue;
      }
    }
    if (before !== undefined) {
      const i = out.findIndex((o) => keyOf(o) === before);
      if (i !== -1) {
        out.splice(i, 0, item);
        continue;
      }
    }
    let lastSame = -1;
    for (let i = 0; i < out.length; i++) if (out[i].groupKey === item.groupKey) lastSame = i;
    if (lastSame !== -1) {
      out.splice(lastSame + 1, 0, item);
      continue;
    }
    const r = rank(item.groupKey);
    const at = r === Number.POSITIVE_INFINITY ? -1 : out.findIndex((o) => o.groupKey !== undefined && rank(o.groupKey) > r);
    if (at === -1) out.push(item);
    else out.splice(at, 0, item);
  }
  return out;
}
