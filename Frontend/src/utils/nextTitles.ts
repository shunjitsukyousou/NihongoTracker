import type { NextTitle, SeriesNext } from '../api/upNextApi';

export interface NextChoice {
  media: NextTitle;
  note: string;
  /** A title that is not out can only join the planned titles. */
  action: 'start' | 'plan' | null;
}

const isSame = (a: Pick<NextTitle, 'type' | 'contentId'>, b: Pick<NextTitle, 'type' | 'contentId'>) =>
  a.type === b.type && a.contentId === b.contentId;

/** What to start after a title: its sequels, and then the first planned title. */
export function nextChoices(finished: Pick<NextTitle, 'type' | 'contentId'>, planned: NextTitle[], series: SeriesNext[]): NextChoice[] {
  const sequels = series.map((media): NextChoice => {
    if (media.isOut) return { media, note: 'Next in the series', action: 'start' };
    const date = media.released ? `out ${media.released}` : 'not out yet';
    return { media, note: `Next in the series, ${date}`, action: media.mediaStatus ? null : 'plan' };
  });
  const first = planned.find((media) => !isSame(media, finished) && !series.some((sequel) => isSame(sequel, media)));
  return first ? [...sequels, { media: first, note: 'Up next', action: 'start' }] : sequels;
}
