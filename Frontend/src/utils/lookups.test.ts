import { describe, expect, it } from 'vitest';
import { lookupRates } from './lookups';

const log = (day: number, chars: number, lookups?: number) => ({ date: `2026-03-0${day}T10:00:00.000Z`, chars, lookups });

describe('lookupRates', () => {
  it('shows nothing without a count or with too little text', () => {
    expect(lookupRates([])).toBeNull();
    expect(lookupRates([log(1, 50_000)])).toBeNull();
    expect(lookupRates([log(1, 900, 9)])).toBeNull();
  });

  it('counts only the characters of logs with a count', () => {
    expect(lookupRates([log(1, 50_000), log(2, 2000, 30)])).toEqual({ rate: 15, halves: null });
    expect(lookupRates([log(1, 2000, 0)])?.rate).toBe(0);
  });

  it('compares the first half of the text with the second', () => {
    const logs = [log(3, 10_000, 50), log(1, 5000, 100), log(2, 5000, 80)];
    expect(lookupRates(logs)?.halves).toEqual({ first: 18, second: 5 });
    expect(lookupRates([log(1, 20_000, 100), log(2, 1000, 10)])?.halves).toBeNull();
  });
});
