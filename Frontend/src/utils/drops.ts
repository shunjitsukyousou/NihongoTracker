import type { IMediaDocument } from '../types';
import { getMediaStatus } from './immersionList';
import { workLeft } from './immersionListStats';
import { JAPANESE } from './immersionLanguages';
import { median } from './median';

export interface DroppedTitle {
  media: IMediaDocument;
  /** The part of the title before the drop, from 0 to 1. Null when nobody knows its length, or no log says how far. */
  progress: number | null;
  minutes: number;
}

/** The drops of one media type or one language. */
export interface DropKind {
  id: string;
  /** The titles with a log, and the finished ones. */
  started: number;
  dropped: number;
  /** The usual point of a drop, from 0 to 1. */
  usual: number | null;
}

/** The parts of a title for the bars. */
export const DROP_RANGES = ['First quarter', 'Second quarter', 'Third quarter', 'Last quarter'];

const usualPoint = (titles: DroppedTitle[]) => median(titles.flatMap(({ progress }) => (progress === null ? [] : [progress])));

/** The language that the owner read the title in, or else the one of the title. */
const languageOf = (media: IMediaDocument) => media.logLanguage ?? media.originalLanguage ?? JAPANESE;

/**
 * How far the owner gets before a drop, and which kinds the owner drops most. A title that was dropped
 * without a log was never started, so it is only in `unstarted`.
 */
export function dropReport(media: IMediaDocument[], characterCounts: Record<string, number> = {}) {
  const listed = media.filter(({ type }) => type !== 'video');
  const isDropped = (item: IMediaDocument) => getMediaStatus(item) === 'dropped';
  const started = listed.filter((item) => item.logCount || item.isCompleted);
  const titles = started
    .filter(isDropped)
    .map((item): DroppedTitle => {
      const { progress } = workLeft(item, characterCounts);
      // The logs can have only a time, and that says nothing about the part of the title.
      return { media: item, progress: progress || null, minutes: item.allMinutes ?? 0 };
    })
    // The app does not know the day of a drop, so the last log gives it.
    .sort((a, b) => (b.media.lastLogDate ?? '').localeCompare(a.media.lastLogDate ?? ''));

  const by = (idOf: (item: IMediaDocument) => string): DropKind[] =>
    [...new Set(started.map(idOf))]
      .map((id) => {
        const own = titles.filter((title) => idOf(title.media) === id);
        return { id, started: started.filter((item) => idOf(item) === id).length, dropped: own.length, usual: usualPoint(own) };
      })
      .sort((a, b) => b.dropped / b.started - a.dropped / a.started || b.dropped - a.dropped || b.started - a.started);

  const known = titles.filter(({ progress }) => progress !== null);
  return {
    titles,
    started: started.length,
    /** The titles that the usual point and the ranges count. */
    known: known.length,
    usual: usualPoint(titles),
    ranges: DROP_RANGES.map((_, index) => known.filter(({ progress }) => Math.min(3, Math.floor(progress! * 4)) === index).length),
    unstarted: listed.filter((item) => isDropped(item) && !item.logCount).length,
    byType: by(({ type }) => type),
    byLanguage: by(languageOf),
  };
}
