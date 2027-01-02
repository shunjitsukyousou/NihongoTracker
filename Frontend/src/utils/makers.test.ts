import { describe, expect, it } from 'vitest';
import type { IWork } from '../types';
import { authorId, isStudio, joinWorks, makerPath, makerRoles, makerSource, workNote } from './makers';

describe('makerSource', () => {
  it('reads the source from the ID', () => {
    expect(makerSource('ast5')).toEqual({ label: 'Studio', link: { name: 'AniList', url: 'https://anilist.co/studio/5' } });
    expect(makerSource('as9').link?.url).toBe('https://anilist.co/staff/9');
    expect(makerSource('s2')).toEqual({ label: 'Person', link: { name: 'VNDB', url: 'https://vndb.org/s2' } });
    expect(makerSource('p24').label).toBe('Developer');
    expect(makerSource(authorId('夏目漱石'))).toEqual({ label: 'Author' });
  });

  it('keeps the signs of a name in the address', () => {
    expect(makerPath(authorId('A/B?'))).toBe('/makers/author%3AA%2FB%3F');
  });
});

it('joins the roles of a title', () => {
  const work = (contentId: string, ...roles: string[]) => ({ type: 'anime', contentId, roles }) as unknown as IWork;
  const joined = joinWorks([work('1', 'Director'), work('2', 'Script'), work('1', 'Storyboard', 'Director')]);
  expect(joined.map(({ contentId, roles }) => [contentId, roles])).toEqual([
    ['1', ['Director', 'Storyboard']],
    ['2', ['Script']],
  ]);
});

it('tells the studios from the people', () => {
  expect(['p24', 'ast5', 's2', 'as9', authorId('p1')].map(isStudio)).toEqual([true, true, false, false, false]);
});

it('names what a maker does', () => {
  expect(makerRoles({ makerId: 's2', roles: ['Writer', 'Music'] })).toBe('Writer, Music');
  expect(makerRoles({ makerId: 's2', roles: [] })).toBe('Person');
  const work = (roles: string[], characters?: string[]) => workNote({ roles, characters } as IWork);
  expect(work(['Director', 'Voice actor'], ['猫', '犬'])).toBe('Director, Voice of 猫, 犬');
  expect(work(['Voice actor'], [])).toBe('Voice actor');
});
