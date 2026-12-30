import type { GoalMediaType, GoalType } from '../types';

export const goalMediaTypes: GoalMediaType[] = [
  'light-novel',
  'reading',
  'anime',
  'vn',
  'video',
  'manga',
  'audio',
  'movie',
  'tv show',
  'game',
  'book',
  'anki',
  'quiz',
];

/** The types without an end, so a goal in titles cannot count them. */
const ENDLESS: GoalMediaType[] = ['reading', 'video', 'audio', 'anki', 'quiz'];

/** The media types that a goal of this type can count. */
export const mediaTypesForGoal = (type: GoalType): GoalMediaType[] =>
  type === 'titles' ? goalMediaTypes.filter((mediaType) => !ENDLESS.includes(mediaType)) : goalMediaTypes;

/** Keeps the media type of a form when the new type of the goal can count it. */
export const keptMediaType = (type: GoalType, mediaType: GoalMediaType | null | undefined): GoalMediaType | null =>
  mediaType && mediaTypesForGoal(type).includes(mediaType) ? mediaType : null;
