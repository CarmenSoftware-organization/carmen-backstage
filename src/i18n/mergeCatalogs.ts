type Catalog = { [key: string]: string | Catalog };

const isCatalog = (v: unknown): v is Catalog => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Deep-merges translation catalogs (core + every plugin) into one tree.
 *
 * Two catalogs may share a branch (`pages`, `components`) but never a leaf: a key defined twice
 * would make the winner depend on load order, so it throws instead — at import time, in every
 * test run, before anything renders.
 */
export function mergeCatalogs<T>(...catalogs: any[]): T {
  const out: Catalog = {};
  const merge = (target: Catalog, source: Catalog, path: string) => {
    for (const [key, value] of Object.entries(source)) {
      const here = path ? `${path}.${key}` : key;
      const existing = target[key];
      if (existing === undefined) {
        target[key] = isCatalog(value) ? merge({}, value, here) : value;
      } else if (isCatalog(existing) && isCatalog(value)) {
        merge(existing, value, here);
      } else {
        throw new Error(`[i18n] key defined twice: ${here}`);
      }
    }
    return target;
  };
  for (const c of catalogs) merge(out, c as Catalog, '');
  return out as T;
}
