import { describe, expect, it } from 'vitest';
import { parseTarget, reachedAmount, readAmount, targetAfterReset, targetFor, targetText, type SessionTarget } from './sessionTarget';

const target = (change: Partial<SessionTarget> = {}): SessionTarget => ({ kind: 'minutes', amount: 45, session: null, ...change });

describe('targetFor', () => {
  const game = { session: 'play:1', amounts: { minutes: 3, chars: 100 } };

  it('gives a waiting target to the next session that counts its kind', () => {
    expect(targetFor(target(), game)).toEqual(target());
    expect(targetFor(target({ kind: 'exercises' }), game)).toBeNull();
  });

  it('keeps a target with its own session', () => {
    expect(targetFor(target({ session: 'play:1' }), game)).not.toBeNull();
    expect(targetFor(target({ session: 'play:2' }), game)).toBeNull();
    expect(targetFor(target({ session: 'play:1' }), { session: null, amounts: { minutes: 0 } })).toBeNull();
  });

  it('gives the target of a reset session to the new one only', () => {
    const waiting = parseTarget(JSON.stringify(targetAfterReset(target({ session: 'play:1' }), 'play:1')));
    // A window can show the old session for a moment longer.
    expect(targetFor(waiting, game)).toBeNull();
    expect(targetFor(waiting, { ...game, session: null })).not.toBeNull();
    expect(targetFor(waiting, { ...game, session: 'play:2' })).not.toBeNull();
    const other = target({ session: 'timer:5' });
    expect(targetAfterReset(other, 'play:1')).toEqual(other);
    expect(targetAfterReset(null, 'play:1')).toBeNull();
  });
});

describe('parseTarget', () => {
  it('reads only a target with a valid amount', () => {
    expect(parseTarget(JSON.stringify(target({ session: 'timer:5' })))).toEqual(target({ session: 'timer:5' }));
    expect(parseTarget('{"kind":"pages","amount":3}')).toBeNull();
    expect(parseTarget('{"kind":"minutes","amount":0}')).toBeNull();
    expect(parseTarget('broken')).toBeNull();
    expect(parseTarget(null)).toBeNull();
  });
});

it('shows whole amounts', () => {
  const source = { session: 'a', amounts: { minutes: 12.9 } };
  expect(targetText(target(), reachedAmount(target(), source))).toBe('12 of 45 min');
  expect(targetText(target({ kind: 'exercises', amount: 1 }), 0)).toBe('0 of 1 exercise');
});

it('reads typed amounts', () => {
  expect(readAmount('minutes', ' 45 ')).toBe(45);
  expect(readAmount('minutes', '0')).toBeNull();
  expect(readAmount('minutes', '2000')).toBeNull();
  expect(readAmount('chars', '5000')).toBe(5000);
  expect(readAmount('chars', '4.5')).toBeNull();
});
