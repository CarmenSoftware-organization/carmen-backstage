/**
 * Image bytes for the PDF writer, under the same budget the Rust CLI enforced.
 *
 * Fetches run up to IMAGE_FETCH_CONCURRENCY ahead, but each result is consumed strictly in list
 * order and accepted or skipped against the total budget at once, so the outcome is the same as
 * a sequential loop. The fetcher is platform-specific (browser fetch, or the server's policy-
 * checked fetch in report-render); it returns null for anything it will not or cannot load.
 */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_TOTAL_IMAGE_BYTES = 64 * 1024 * 1024;
const IMAGE_FETCH_CONCURRENCY = 6;

export type ImageFetcher = (src: string, maxBytes: number) => Promise<Uint8Array | null>;

export async function fetchImagesWithinBudget(sources: string[], fetcher: ImageFetcher): Promise<Map<string, Uint8Array>> {
  const images = new Map<string, Uint8Array>();
  const unique = sources.filter((s, i) => sources.indexOf(s) === i);
  const pending = new Map<number, Promise<Uint8Array | null>>();
  const start = (i: number) => {
    if (i < unique.length) pending.set(i, fetcher(unique[i], MAX_IMAGE_BYTES).catch(() => null));
  };
  for (let i = 0; i < IMAGE_FETCH_CONCURRENCY; i++) start(i);
  let total = 0;
  for (let i = 0; i < unique.length; i++) {
    const bytes = await pending.get(i)!;
    pending.delete(i);
    start(i + IMAGE_FETCH_CONCURRENCY);
    if (!bytes || bytes.length > MAX_IMAGE_BYTES || total + bytes.length > MAX_TOTAL_IMAGE_BYTES) continue;
    total += bytes.length;
    images.set(unique[i], bytes);
  }
  return images;
}
