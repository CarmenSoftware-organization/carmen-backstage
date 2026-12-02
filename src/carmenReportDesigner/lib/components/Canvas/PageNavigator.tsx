/**
 * Page navigator for preview / viewer: first / prev / next / last plus a page-number box.
 *
 * Current page = the page whose top is nearest the scroll container's top (rAF-throttled scroll
 * listener), or the last page when scrolled to the bottom. Jumps measure the DOM
 * (`[data-page-index]`), so they are right at any zoom. A jump the container cannot fully honour
 * (a short last page cannot reach the top) is "locked" until the user scrolls or zooms.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useDesignerStore } from "../../store";
import { useT } from "../../i18n";
import { useRootQuery } from "../../root";

export function PageNavigator() {
  const t = useT();
  const count = useDesignerStore((s) => s.previewPageCount);
  const zoom = useDesignerStore((s) => s.zoom);
  const query = useRootQuery();
  const [current, setCurrent] = useState(1);
  const [draft, setDraft] = useState<string | null>(null);
  const lock = useRef<{ page: number; top: number } | null>(null);

  const pageEls = useCallback(
    () => Array.from(query<HTMLElement>(".canvas-container")?.querySelectorAll<HTMLElement>("[data-page-index]") ?? []),
    [query],
  );

  const measure = useCallback(() => {
    const box = query<HTMLElement>(".canvas-container");
    if (!box) return;
    const lk = lock.current;
    if (lk) {
      if (Math.abs(box.scrollTop - lk.top) < 2) return setCurrent(lk.page);
      lock.current = null;
    }
    const els = pageEls();
    if (els.length === 0) return;
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2 && box.scrollTop > 0) return setCurrent(els.length);
    const top = box.getBoundingClientRect().top;
    let best = 0;
    let bestD = Infinity;
    els.forEach((el, i) => {
      const d = Math.abs(el.getBoundingClientRect().top - top);
      if (d < bestD) { bestD = d; best = i; }
    });
    setCurrent(best + 1);
  }, [query, pageEls]);

  useEffect(() => {
    const box = query<HTMLElement>(".canvas-container");
    if (!box || count < 2) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; measure(); });
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    // Zoom or a new run changes the layout: forget any jump lock and re-read.
    lock.current = null;
    const first = requestAnimationFrame(measure);
    return () => {
      box.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(first);
    };
  }, [query, measure, count, zoom]);

  const goTo = useCallback(
    (n: number) => {
      const box = query<HTMLElement>(".canvas-container");
      const el = pageEls()[n - 1];
      if (!box || !el || n < 1 || n > count) return;
      box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top;
      lock.current = { page: n, top: box.scrollTop }; // read back: the browser clamps to the scroll range
      setCurrent(n);
    },
    [query, pageEls, count],
  );

  if (count < 2) return null;
  const page = Math.min(current, count);
  const nav = t.canvas.pageNav;

  const commit = () => {
    const raw = draft;
    setDraft(null);
    if (raw === null || !/^\d+$/.test(raw.trim())) return;
    const n = Number(raw.trim());
    if (n >= 1 && n <= count && n !== page) goTo(n);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === "Enter") commit();
    else if (e.key === "Escape") setDraft(null);
  };

  return (
    <div className="page-navigator" role="group" aria-label={nav.go}>
      <button type="button" title={nav.first} aria-label={nav.first} disabled={page <= 1} onClick={() => goTo(1)}>
        «
      </button>
      <button type="button" title={nav.prev} aria-label={nav.prev} disabled={page <= 1} onClick={() => goTo(page - 1)}>
        ‹
      </button>
      <input
        className="page-navigator-input tabular"
        type="text"
        inputMode="numeric"
        aria-label={nav.go}
        value={draft ?? String(page)}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={commit}
        onKeyDown={onKey}
      />
      <span className="page-navigator-total tabular">{nav.of(count)}</span>
      <button type="button" title={nav.next} aria-label={nav.next} disabled={page >= count} onClick={() => goTo(page + 1)}>
        ›
      </button>
      <button type="button" title={nav.last} aria-label={nav.last} disabled={page >= count} onClick={() => goTo(count)}>
        »
      </button>
    </div>
  );
}
