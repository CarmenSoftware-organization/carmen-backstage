/**
 * @file propGridFilter.ts
 * @description DOM pass that applies the search box and the A-Z ordering to
 * the rendered property grid. Rows are hand-written JSX spread over many
 * components, so rather than passing metadata through each one the labels are
 * read back from the DOM (`.prop-row` / `.prop-field`).
 *
 * Idempotent: each call first undoes whatever the previous call did.
 */

const MARK = 'data-pf';

/** A labeled row plus the label-less blocks (buttons, lists...) that follow it. */
interface RowGroup {
  row: HTMLElement | null;
  label: string;
  blocks: HTMLElement[];
}

const isLabeledRow = (el: Element) =>
  el.classList.contains('prop-row') || el.classList.contains('prop-field');

const labelOf = (row: Element): string =>
  (row.querySelector(':scope > .prop-label, :scope > label')?.textContent ?? '').trim();

const bandNameOf = (item: Element): string =>
  (item.querySelector('.band-item-type')?.textContent ?? '').trim();

/** Every searchable name found inside a free-form block. */
function namesInside(block: Element): string[] {
  const rows = Array.from(block.querySelectorAll('.prop-row, .prop-field')).map(labelOf);
  const bands = Array.from(block.querySelectorAll('.band-item')).map(bandNameOf);
  return rows.concat(bands);
}

/** Split a section body into row groups (the 4-up grids are flattened first). */
function buildGroups(body: Element): RowGroup[] {
  const flat: HTMLElement[] = [];
  for (const child of Array.from(body.children) as HTMLElement[]) {
    if (child.classList.contains('prop-grid-4')) flat.push(...(Array.from(child.children) as HTMLElement[]));
    else flat.push(child);
  }
  const groups: RowGroup[] = [];
  let current: RowGroup = { row: null, label: '', blocks: [] };
  const flush = () => { if (current.row || current.blocks.length) groups.push(current); };
  for (const el of flat) {
    if (isLabeledRow(el)) {
      flush();
      current = { row: el, label: labelOf(el), blocks: [] };
    } else {
      current.blocks.push(el);
    }
  }
  flush();
  return groups;
}

function hideEl(el: HTMLElement) {
  el.hidden = true;
  el.setAttribute(MARK, '');
}

export function applyPropGridFilter(
  root: HTMLElement,
  query: string,
  alpha: boolean,
  locale: string,
): void {
  // Undo the previous pass.
  root.querySelectorAll<HTMLElement>(`[${MARK}]`).forEach(el => {
    el.hidden = false;
    el.style.order = '';
    el.removeAttribute(MARK);
  });
  root.removeAttribute('data-nomatch');

  const needle = query.trim().toLocaleLowerCase();
  if (!needle && !alpha) return;

  const contains = (text: string) => text.toLocaleLowerCase().includes(needle);
  const blockMatches = (b: HTMLElement) => namesInside(b).some(contains);

  const kept: RowGroup[] = [];
  let anySectionShown = false;

  root.querySelectorAll<HTMLElement>('.prop-section').forEach(section => {
    const body = section.querySelector<HTMLElement>(':scope > .prop-section-body');
    if (!body) return;
    let shown = false;
    for (const g of buildGroups(body)) {
      if (needle) {
        const rowHit = g.row !== null && contains(g.label);
        if (!rowHit && !g.blocks.some(blockMatches)) {
          if (g.row) hideEl(g.row);
          g.blocks.forEach(hideEl);
          continue;
        }
        // A row hit keeps its trailing blocks; a block-only hit keeps only that block.
        if (!rowHit) {
          if (g.row) hideEl(g.row);
          g.blocks.filter(b => !blockMatches(b)).forEach(hideEl);
        }
        shown = true;
      }
      kept.push(g);
    }
    if (needle) {
      if (shown) anySectionShown = true;
      else hideEl(section);
    }
  });

  if (needle && !anySectionShown) root.setAttribute('data-nomatch', '');

  // Band lists have one entry per band instead of labeled rows (flex column, so `order` works).
  root.querySelectorAll<HTMLElement>('.band-list').forEach(list => {
    const entries = Array.from(list.querySelectorAll<HTMLElement>(':scope > .band-item'));
    if (needle) entries.filter(it => !contains(bandNameOf(it))).forEach(hideEl);
    if (alpha) {
      [...entries]
        .sort((a, b) => bandNameOf(a).localeCompare(bandNameOf(b), locale))
        .forEach((it, i) => {
          it.style.order = String(i);
          if (!it.hasAttribute(MARK)) it.setAttribute(MARK, '');
        });
    }
  });

  if (alpha) {
    const live = kept.filter(g => !(g.row?.hasAttribute(MARK) && g.blocks.every(b => b.hasAttribute(MARK))));
    // Groups without a label (e.g. an "Add condition" button) sink to the end.
    live.sort((a, b) => {
      if (a.row === null || b.row === null) return Number(a.row === null) - Number(b.row === null);
      return a.label.localeCompare(b.label, locale);
    });
    live.forEach((g, i) => {
      const base = i * 1000;
      if (g.row) {
        g.row.style.order = String(base);
        g.row.setAttribute(MARK, g.row.getAttribute(MARK) ?? '');
      }
      g.blocks.forEach((b, k) => {
        b.style.order = String(base + k + 1);
        if (!b.hasAttribute(MARK)) b.setAttribute(MARK, '');
      });
    });
  }
}
