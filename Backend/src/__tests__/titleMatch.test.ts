import { describe, expect, it } from 'vitest';
import { scoreTitles, withinEdits } from '../services/search/titleMatch.js';

describe('title match', () => {
  it('finds Japanese titles by part of the title', () => {
    const titles = ['進撃の巨人', 'Shingeki no Kyojin', 'Attack on Titan'];
    for (const query of ['進撃', '巨人', '撃の巨', '進撃の巨人']) {
      expect(scoreTitles(query, titles)).toBeGreaterThan(0);
    }
    expect(scoreTitles('鬼滅', titles)).toBe(0);
  });

  it('ignores the kana form, width, case, and accents', () => {
    expect(scoreTitles('すぱいだー', ['スパイダー'])).toBe(1);
    expect(scoreTitles('ｃｌａｎｎａｄ', ['CLANNAD'])).toBe(1);
    expect(scoreTitles('pokemon', ['Pokémon'])).toBe(1);
  });

  it('accepts typos in Latin words but not in Japanese words', () => {
    expect(scoreTitles('shingeki no kyojn', ['Shingeki no Kyojin'])).toBeGreaterThan(0);
    expect(scoreTitles('atack on titan', ['Attack on Titan'])).toBeGreaterThan(0);
    expect(scoreTitles('clannda', ['CLANNAD'])).toBeGreaterThan(0);
    expect(scoreTitles('進撃の小人', ['進撃の巨人'])).toBe(0);
    expect(scoreTitles('air', ['Fire'])).toBe(0);
  });

  it('ranks equal titles first, then the start of a title, then other parts', () => {
    const scores = [
      scoreTitles('fate', ['Fate']),
      scoreTitles('fate', ['Fate/stay night']),
      scoreTitles('fate', ['Crossing Fate']),
      scoreTitles('fate', ['Unfated']),
      scoreTitles('fate', ['Fats']),
    ];
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(scores).size).toBe(scores.length);
  });

  it('returns no match for an empty query', () => {
    expect(scoreTitles('  !! ', ['Fate'])).toBe(0);
  });

  it('counts edits', () => {
    expect(withinEdits('kitten', 'sitting', 3)).toBe(true);
    expect(withinEdits('kitten', 'sitting', 2)).toBe(false);
  });
});
