import { describe, expect, it } from 'vitest';
import type { IHeardCharacter, ICharacterVoice } from '../types';
import { heardTitles, shownRoles } from './voices';

const role = (characterId: string, titles: [string, number][]) =>
  ({ characterId, titles: titles.map(([mediaId, spoiler]) => ({ type: mediaId[0] === 'v' ? 'vn' : 'anime', mediaId, spoiler })) }) as IHeardCharacter;
const voice: ICharacterVoice = {
  id: 's1',
  name: 'Voice',
  original: '声',
  others: [role('c1', [['v1', 0], ['v2', 2]]), role('c2', [['v3', 1]]), role('ac3', [['v1', 0], ['1', 0]])],
};

describe('shownRoles', () => {
  it('hides the titles and the characters that are spoilers', () => {
    expect(shownRoles(voice, false).map(({ characterId, titles }) => [characterId, titles.length])).toEqual([['c1', 1], ['ac3', 2]]);
    expect(shownRoles(voice, true)).toHaveLength(3);
  });
});

describe('heardTitles', () => {
  it('counts each title once', () => {
    expect(heardTitles([voice], false)).toBe(2);
    expect(heardTitles([voice, voice], true)).toBe(4);
    expect(heardTitles(undefined, false)).toBe(0);
  });
});
