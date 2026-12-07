import { describe, expect, it } from 'vitest';
import { mergeByGroup, type Anchor } from './mergeByGroup';

type Row = { id: string; groupKey?: string };
const row = (id: string, groupKey?: string, anchor: Anchor = {}): Row & Anchor => ({ id, groupKey, ...anchor });
const ids = (rows: Row[]) => rows.map((r) => r.id);
const ORDER = ['a', 'b', 'c'];
const merge = (core: Row[], extra: (Row & Anchor)[]) => mergeByGroup(core, extra, ORDER, (r) => r.id);

describe('mergeByGroup', () => {
  it('appends to the end of a group that already exists', () => {
    const core = [row('a1', 'a'), row('b1', 'b'), row('c1', 'c')];
    expect(ids(merge(core, [row('b2', 'b')]))).toEqual(['a1', 'b1', 'b2', 'c1']);
  });

  it('places a new group before the first later group in the order', () => {
    const core = [row('x'), row('a1', 'a'), row('c1', 'c')];
    expect(ids(merge(core, [row('b1', 'b'), row('b2', 'b')]))).toEqual(['x', 'a1', 'b1', 'b2', 'c1']);
  });

  it('appends a group missing from the order at the end', () => {
    const core = [row('a1', 'a'), row('c1', 'c')];
    expect(ids(merge(core, [row('z1', 'z')]))).toEqual(['a1', 'c1', 'z1']);
  });

  it('appends a known group that sorts last when no later group exists', () => {
    expect(ids(merge([row('a1', 'a')], [row('c1', 'c')]))).toEqual(['a1', 'c1']);
  });

  it('honours after and before anchors', () => {
    const core = [row('b1', 'b'), row('b2', 'b'), row('b3', 'b')];
    expect(ids(merge(core, [row('x', 'b', { after: 'b1' }), row('y', 'b', { before: 'b1' })]))).toEqual(['y', 'b1', 'x', 'b2', 'b3']);
  });

  it('falls back to group placement when the anchor is missing', () => {
    const core = [row('b1', 'b'), row('c1', 'c')];
    expect(ids(merge(core, [row('x', 'b', { after: 'gone' })]))).toEqual(['b1', 'x', 'c1']);
  });

  it('strips anchor fields from the output', () => {
    const [out] = merge([], [row('x', 'a', { after: 'gone' })]);
    expect(out).toEqual({ id: 'x', groupKey: 'a' });
  });

  it('does not mutate the core array', () => {
    const core = [row('a1', 'a')];
    merge(core, [row('a2', 'a')]);
    expect(ids(core)).toEqual(['a1']);
  });
});
