import { describe, expect, it } from 'vitest';
import { igdbLink } from './igdbLink';

describe('igdbLink', () => {
  const game = {
    contentId: 'igdb-9',
    title: { contentTitleNative: 'ペルソナ4', contentTitleEnglish: 'Persona 4' },
  };

  it('uses the address from IGDB', () => {
    const igdbUrl = 'https://www.igdb.com/games/shin-megami-tensei-persona-4';
    expect(igdbLink({ ...game, igdbUrl })).toBe(igdbUrl);
  });

  it('searches for the title without an address', () => {
    expect(igdbLink(game)).toBe('https://www.igdb.com/search?q=Persona%204');
  });

  it('has no link for a game of Jiten', () => {
    expect(igdbLink({ ...game, contentId: 'jiten-9' })).toBeNull();
  });
});
