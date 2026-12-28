import { describe, expect, it } from 'vitest';
import type { IMediaPage, ITitleFacts } from '../types';
import { sourceScore, titleFacts } from './titleFacts';

const NONE: ITitleFacts = {
  score: null, votes: null, format: null, status: null, season: null, year: null, source: null, minutes: null,
  genres: [], tags: [], makers: [], writers: [], directors: [],
};
const title = (more: Partial<IMediaPage>) =>
  ({ contentId: '1', title: { contentTitleNative: '猫' }, isAdult: false, ...more }) as IMediaPage;
const shown = (media: IMediaPage, facts?: ITitleFacts | null) =>
  Object.fromEntries(titleFacts(media, facts).map(({ label, value }) => [label, value]));

describe('titleFacts', () => {
  it('joins the saved details of an anime with the ones of its source', () => {
    const facts = { ...NONE, format: 'tv', status: 'finished', season: 'summer', year: 2015, source: 'light_novel', makers: ['Doga Kobo'] };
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
    expect(shown(title({ type: 'vn' }), { ...NONE, makers: ['Key'], writers: ['Maeda Jun'], minutes: 3130 })).toEqual({
      'Usual length': '52 h', Developer: 'Key', Writer: 'Maeda Jun',
    });
    expect(shown(title({ type: 'manga' }), { ...NONE, writers: ['Azuma Kiyohiko'] })).toEqual({ Author: 'Azuma Kiyohiko' });
    expect(shown(title({ type: 'movie', runtime: 107 }))).toEqual({ Length: '1 h 47 min' });
  });
});

it('shows the score of a source from 0 to 10', () => {
  expect(sourceScore({ ...NONE, score: 75.5 })).toBe('7.5 / 10');
  expect(sourceScore(NONE)).toBe('');
});
