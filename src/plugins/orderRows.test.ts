import { describe, expect, it } from 'vitest';
import { orderRows } from './orderRows';

type Row = { id: string; groupKey?: string; order?: number };
const ids = (rows: Row[]) => rows.map((r) => r.id);
const ORDER = ['a', 'b', 'c'];

describe('orderRows', () => {
  it('puts ungrouped rows first, then groups in the given order', () => {
    const rows: Row[] = [{ id: 'c1', groupKey: 'c' }, { id: 'a1', groupKey: 'a' }, { id: 'top' }, { id: 'b1', groupKey: 'b' }];
    expect(ids(orderRows(rows, ORDER))).toEqual(['top', 'a1', 'b1', 'c1']);
  });

  it('sorts by order inside a group, whoever registered first', () => {
    const rows: Row[] = [{ id: 'b30', groupKey: 'b', order: 30 }, { id: 'b10', groupKey: 'b', order: 10 }, { id: 'b20', groupKey: 'b', order: 20 }];
    expect(ids(orderRows(rows, ORDER))).toEqual(['b10', 'b20', 'b30']);
  });

  it('keeps input order for equal order values', () => {
    const rows: Row[] = [{ id: 'x', groupKey: 'a', order: 10 }, { id: 'y', groupKey: 'a', order: 10 }];
    expect(ids(orderRows(rows, ORDER))).toEqual(['x', 'y']);
  });

  it('appends unknown groups after known ones, keeping each contiguous', () => {
    const rows: Row[] = [{ id: 'z1', groupKey: 'z', order: 1 }, { id: 'a1', groupKey: 'a' }, { id: 'y1', groupKey: 'y' }, { id: 'z2', groupKey: 'z', order: 2 }];
    expect(ids(orderRows(rows, ORDER))).toEqual(['a1', 'z1', 'z2', 'y1']);
  });

  it('does not mutate the input', () => {
    const rows: Row[] = [{ id: 'b', groupKey: 'b' }, { id: 'a', groupKey: 'a' }];
    orderRows(rows, ORDER);
    expect(ids(rows)).toEqual(['b', 'a']);
  });
});
