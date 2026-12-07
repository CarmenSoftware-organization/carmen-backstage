import { describe, expect, it } from 'vitest';
import { satisfies } from './semver';

describe('satisfies', () => {
  it('checks every comparator in the range', () => {
    expect(satisfies('1.2.0', '>=1.2.0 <2.0.0')).toBe(true);
    expect(satisfies('1.9.12', '>=1.2.0 <2.0.0')).toBe(true);
    expect(satisfies('1.1.9', '>=1.2.0 <2.0.0')).toBe(false);
    expect(satisfies('2.0.0', '>=1.2.0 <2.0.0')).toBe(false);
  });

  it('accepts * and an empty range, and an exact version', () => {
    expect(satisfies('3.0.0', '*')).toBe(true);
    expect(satisfies('3.0.0', '')).toBe(true);
    expect(satisfies('1.4.1', '=1.4.1')).toBe(true);
    expect(satisfies('1.4.1', '1.4.2')).toBe(false);
  });

  it('fails closed on input it cannot read', () => {
    expect(satisfies('banana', '>=1.0.0')).toBe(false);
    expect(satisfies('1.0.0', '^1.0.0')).toBe(false);
  });
});
