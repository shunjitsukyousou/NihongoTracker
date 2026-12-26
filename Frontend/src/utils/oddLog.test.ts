import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { useConfirmStore } from './confirmDialog';
import { askAboutOddLog, oddReasons, oddText, type OddReason } from './oddLog';

const cases: { name: string; log: Parameters<typeof oddReasons>[0]; odd: OddReason[] }[] = JSON.parse(readFileSync(new URL('../../../Server/tests/fixtures/log-check.json', import.meta.url), 'utf8'));

describe('oddReasons', () => {
  it.each(cases)('gives the same reasons as the server for $name', ({ log, odd }) => {
    expect(oddReasons(log)).toEqual(odd);
  });

  it('gives no reason for an empty form', () => {
    expect(oddReasons({ type: null, time: 0, chars: 0, episodes: 0 })).toEqual([]);
    expect(oddReasons({ type: 'vn', time: undefined, chars: 90_000 })).toEqual([]);
  });

  it('writes the reason as a number', () => {
    expect(oddText({ rule: 'fast', value: 90_000 })).toBe('90,000 characters per hour');
    expect(oddText({ rule: 'slow', value: 90 })).toBe('90 characters per hour');
    expect(oddText({ rule: 'long', value: 1501 })).toBe('25 h 1 min in one log');
  });
});

describe('askAboutOddLog', () => {
  const question = () => useConfirmStore.getState().request;
  const answer = (isRight: boolean) => question()!.resolve(isRight);
  const odd = { type: 'vn', time: 60, chars: 90_000 } as const;
  afterEach(() => useConfirmStore.setState({ request: null }));

  it('asks nothing about normal amounts', async () => {
    expect(await askAboutOddLog({ ...odd, chars: 9_000 })).toEqual({});
    expect(question()).toBeNull();
  });

  it('gives the mark after a yes, and nothing after a no', async () => {
    const yes = askAboutOddLog(odd);
    expect(question()).toMatchObject({ message: '90,000 characters per hour', confirmLabel: 'Save', cancelLabel: 'Go back' });
    answer(true);
    expect(await yes).toEqual({ checked: ['odd'] });
    const no = askAboutOddLog(odd);
    answer(false);
    expect(await no).toBeNull();
  });

  it('asks again only when a confirmed log changes', async () => {
    const saved = { ...odd, pages: undefined, checked: ['odd', 'gaps'] as ('odd' | 'gaps')[] };
    expect(await askAboutOddLog({ ...odd, pages: 0 }, saved)).toEqual({});
    const changed = askAboutOddLog({ ...odd, chars: 95_000 }, saved);
    answer(true);
    expect(await changed).toEqual({ checked: ['odd', 'gaps'] });
    const otherType = askAboutOddLog({ ...odd, type: 'game' }, saved);
    answer(true);
    expect(await otherType).toEqual({ checked: ['odd'] });
  });

  it('does not ask again about a long time that the user kept', async () => {
    const long = { type: 'vn', time: 1500 } as const;
    expect(await askAboutOddLog(long, undefined, 1500)).toEqual({ checked: ['odd'] });
    expect(question()).toBeNull();
    const changed = askAboutOddLog({ ...long, time: 1600 }, undefined, 1500);
    expect(question()).not.toBeNull();
    answer(false);
    expect(await changed).toBeNull();
  });

  it('asks about an old odd log that has no mark', async () => {
    const edited = askAboutOddLog(odd, odd);
    answer(true);
    expect(await edited).toEqual({ checked: ['odd'] });
  });
});
