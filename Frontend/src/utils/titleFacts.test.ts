import { describe, expect, it } from 'vitest';
import type { IMediaPage, IRelatedTitlesResponse, ITitleFacts } from '../types';
import { shortFact, sourceScore, titleFacts } from './titleFacts';

const NONE: ITitleFacts = {
  score: null, votes: null, format: null, status: null, season: null, year: null, source: null, minutes: null,
  genres: [], tags: [], makers: [], writers: [], directors: [],
};
const title = (more: Partial<IMediaPage>) =>
  ({ contentId: '1', title: { contentTitleNative: '猫' }, isAdult: false, ...more }) as IMediaPage;
const shown = (media: IMediaPage, facts?: ITitleFacts | null) =>
  Object.fromEntries(titleFacts(media, facts).map(({ label, parts }) => [label, parts.map(({ text }) => text).join('')]));
const maker = (name: string, id = 'as1') => ({ id, name });

describe('titleFacts', () => {
  it('joins the saved details of an anime with the ones of its source', () => {
    const facts = { ...NONE, format: 'tv', status: 'finished', season: 'summer', year: 2015, source: 'light_novel', makers: [maker('Doga Kobo')] };
    expect(shown(title({ type: 'anime', episodes: 12, episodeDuration: 24, originalLanguage: 'ja' }), facts)).toEqual({
      Format: 'TV', Released: 'Summer 2015', Status: 'Finished', Episodes: '12', 'Episode length': '24 min',
      Studio: 'Doga Kobo', 'Based on': 'Light novel', Language: 'Japanese',
    });
  });

  it('shows the saved details without a source, and leaves out the unknown ones', () => {
    const media = title({ type: 'anime', episodes: 12, airingStartDate: '2015-07-09T00:00:00.000Z' });
    expect(shown(media, null)).toEqual({ Released: '2015', Episodes: '12' });
    expect(titleFacts(title({ type: 'book' }), undefined)).toEqual([]);
  });

  it('names the makers by the type of the title', () => {
    expect(shown(title({ type: 'vn' }), { ...NONE, makers: [maker('Key')], writers: [maker('Maeda Jun')], minutes: 3130 })).toEqual({
      'Usual length': '52 h', Developer: 'Key', Writer: 'Maeda Jun',
    });
    expect(shown(title({ type: 'manga' }), { ...NONE, writers: [maker('Azuma Kiyohiko')] })).toEqual({ Author: 'Azuma Kiyohiko' });
    expect(shown(title({ type: 'movie', runtime: 107 }))).toEqual({ Length: '1 h 47 min' });
  });
});

it('shows each writer, designer, and artist of a VN', () => {
  const people = (...names: string[]) => names.map((name) => maker(name, `s${name}`));
  const facts = { ...NONE, writers: people('A', 'B', 'C', 'D'), characterDesigners: people('E'), artists: people('E', 'F') };
  expect(shown(title({ type: 'vn' }), facts)).toEqual({ Writer: 'A, B, C, D', 'Character design': 'E', Artist: 'E, F' });
});

it('shows the music and the voices, with the names in their own language', () => {
  const voice = { ...maker('Hanazawa Kana', 's19'), original: '花澤香菜' };
  const facts = { ...NONE, musicians: [maker('A')], singers: [maker('B')], voices: [voice] };
  expect(shown(title({ type: 'vn' }), facts)).toEqual({ Music: 'A', Vocals: 'B', 'Voice actors': '花澤香菜' });
  expect(titleFacts(title({ type: 'anime' }), null, [], [voice])).toEqual([
    { label: 'Voice actors', parts: [{ text: '花澤香菜', to: '/makers/s19', makerId: 's19' }] },
  ]);
});

it('shortens a fact with many names', () => {
  const fact = (count: number) =>
    titleFacts(title({ type: 'vn' }), { ...NONE, artists: Array.from({ length: count }, (_, index) => maker(`${index + 1}`)) })[0].parts;
  const short = shortFact(fact(8));
  expect([short.shown.map(({ text }) => text).join(''), short.hidden]).toEqual(['1, 2, 3, 4, 5, 6', 2]);
  expect(shortFact(fact(6))).toEqual({ shown: fact(6), hidden: 0 });
});

describe('the links of the facts', () => {
  const links = (...[media, facts, relations]: Parameters<typeof titleFacts>) =>
    Object.fromEntries(titleFacts(media, facts, relations).map(({ label, parts }) => [label, parts.filter(({ to }) => to)]));

  it('opens each maker, and the year in Browse', () => {
    const facts = { ...NONE, season: 'fall', year: 2025, makers: [maker('A', 'ast5')], directors: [maker('B', 'as6'), maker('C', 'as7')] };
    expect(links(title({ type: 'anime', originalLanguage: 'ja' }), facts)).toEqual({
      Released: [{ text: '2025', to: '/browse?types=anime&year=2025' }],
      Studio: [{ text: 'A', to: '/makers/ast5', makerId: 'ast5' }],
      Director: [{ text: 'B', to: '/makers/as6', makerId: 'as6' }, { text: 'C', to: '/makers/as7', makerId: 'as7' }],
      Language: [],
    });
  });

  it('shows the names of an older answer as text', () => {
    const facts = { ...NONE, directors: ['B', 'C'] as unknown as ITitleFacts['directors'] };
    expect(shown(title({ type: 'anime' }), facts)).toEqual({ Director: 'B, C' });
    expect(links(title({ type: 'anime' }), facts)).toEqual({ Director: [] });
  });

  it('opens the authors of a book, and not the ones of free reading', () => {
    expect(links(title({ type: 'book', authors: ['猫'], releaseYear: 2020 }), null)).toEqual({
      Released: [], Author: [{ text: '猫', to: `/makers/${encodeURIComponent('author:猫')}`, makerId: 'author:猫' }],
    });
    expect(links(title({ type: 'reading', authors: ['note.com'] }), null)).toEqual({ Author: [] });
  });

  it('opens the source only when one title fits', () => {
    const facts = { ...NONE, source: 'manga' };
    const source = (contentId: string, type = 'manga') =>
      ({ ...title({ contentId }), type, relation: 'source' }) as IRelatedTitlesResponse['relations'][number];
    const based = (...relations: IRelatedTitlesResponse['relations']) => links(title({ type: 'anime' }), facts, relations)['Based on'];
    expect(based(source('7'), source('8', 'light-novel'))).toEqual([{ text: 'Manga', to: '/manga/7' }]);
    expect(based(source('7'), source('9'))).toEqual([]);
    expect(based()).toEqual([]);
  });
});

it('shows the score of a source from 0 to 10', () => {
  expect(sourceScore({ ...NONE, score: 75.5 })).toBe('7.5 / 10');
  expect(sourceScore(NONE)).toBe('');
});
