import { describe, expect, it } from 'vitest';
import { mergeCatalogs } from './mergeCatalogs';

describe('mergeCatalogs', () => {
  it('merges shared branches from several catalogs', () => {
    const merged = mergeCatalogs<Record<string, unknown>>({ pages: { a: { title: 'A' } } }, { pages: { b: { title: 'B' } } }, { cronjob: { x: 'X' } });
    expect(merged).toEqual({ pages: { a: { title: 'A' } , b: { title: 'B' } }, cronjob: { x: 'X' } });
  });

  it('throws when two catalogs define the same leaf', () => {
    expect(() => mergeCatalogs({ pages: { a: { title: 'A' } } }, { pages: { a: { title: 'again' } } })).toThrow('pages.a.title');
  });

  it('does not mutate its inputs', () => {
    const core = { pages: { a: { title: 'A' } } };
    mergeCatalogs(core, { pages: { b: { title: 'B' } } });
    expect(core).toEqual({ pages: { a: { title: 'A' } } });
  });
});
