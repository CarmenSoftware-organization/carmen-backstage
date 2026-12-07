/**
 * ตรวจช่วงเวอร์ชันแบบย่อ — รองรับเฉพาะ comparator คั่นด้วยช่องว่าง (`>=1.2.0 <2.0.0`, `=1.4.1`, `*`)
 * A tiny semver range check: space-separated comparators (AND), `*` or empty for any.
 * No `^`, `~`, `||` or pre-release ordering — `plugin:pack` writes ranges in this form only.
 */

function parse(version: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function compare(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/**
 * @returns true เมื่อ `version` อยู่ในช่วง `range`; false เมื่อเวอร์ชันหรือช่วงอ่านไม่ออก
 */
export function satisfies(version: string, range: string): boolean {
  const v = parse(version);
  if (!v) return false;
  const parts = range.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0 || (parts.length === 1 && parts[0] === '*')) return true;
  return parts.every((part) => {
    const m = /^(>=|<=|>|<|=)?(.+)$/.exec(part);
    const target = m && parse(m[2]);
    if (!m || !target) return false;
    const c = compare(v, target);
    switch (m[1] ?? '=') {
      case '>=': return c >= 0;
      case '<=': return c <= 0;
      case '>': return c > 0;
      case '<': return c < 0;
      default: return c === 0;
    }
  });
}
