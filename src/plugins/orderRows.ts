/**
 * เรียงแถวของ core และ plugin รวมกัน: ตามลำดับกลุ่มใน `groupOrder` ก่อน แล้วตาม `order` ภายในกลุ่ม
 * แถวไม่มีกลุ่ม (เช่น Dashboard) อยู่บนสุด · กลุ่มที่ไม่อยู่ใน `groupOrder` ต่อท้ายสุดตามลำดับที่พบ
 * แถวที่ `order` เท่ากันคงลำดับเดิม (stable sort) — ผลจึงไม่ขึ้นกับว่า plugin ไหนลงทะเบียนก่อน
 *
 * Sort core and plugin rows together: by group (per `groupOrder`), then by `order` inside the group.
 * Rows sharing a `groupKey` therefore always come out contiguous, which the Sidebar and the
 * Feature Flags page rely on, and the result does not depend on plugin registration order.
 */
export function orderRows<T extends { groupKey?: string; order?: number }>(
  rows: readonly T[],
  groupOrder: readonly string[],
): T[] {
  const unknown: string[] = [];
  const rank = (g: string | undefined): number => {
    if (g === undefined) return -1;
    const i = groupOrder.indexOf(g);
    if (i !== -1) return i;
    if (!unknown.includes(g)) unknown.push(g);
    return groupOrder.length + unknown.indexOf(g);
  };
  rows.forEach((r) => rank(r.groupKey));
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) =>
      rank(a.row.groupKey) - rank(b.row.groupKey) ||
      (a.row.order ?? 0) - (b.row.order ?? 0) ||
      a.index - b.index,
    )
    .map(({ row }) => row);
}
