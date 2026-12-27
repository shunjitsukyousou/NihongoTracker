import { MEDIA_STATUS_LABELS, MEDIA_TYPE_LABELS } from '../constants/labels';
import type { IListFilter } from '../types';
import { languageName } from './immersionLanguages';
import type { StatusFilter } from './immersionList';

export const FILTER_STATUS_LABELS: Record<StatusFilter, string> = { ...MEDIA_STATUS_LABELS, unset: 'No status' };

/** The filter in the form, where the hours are texts. */
export type ListFilterDraft = Omit<IListFilter, 'minHours' | 'maxHours'> & { minHours: string; maxHours: string };

export function toDraft(filter?: IListFilter | null): ListFilterDraft {
  const { search = '', types = [], statuses = [], languages = [], genres = [], minHours, maxHours } = filter ?? {};
  return { search, types, statuses, languages, genres, minHours: minHours?.toString() ?? '', maxHours: maxHours?.toString() ?? '' };
}

/** An empty text is no limit. Undefined means that the text is no number of hours. */
function readHours(text: string): number | null | undefined {
  if (!text.trim()) return null;
  const hours = Number(text.trim().replace(',', '.'));
  return Number.isFinite(hours) && hours >= 0 && hours <= 10000 ? hours : undefined;
}

export function readDraft(draft: ListFilterDraft): { filter: IListFilter } | { error: string } {
  const [minHours, maxHours] = [readHours(draft.minHours), readHours(draft.maxHours)];
  if (minHours === undefined || maxHours === undefined) return { error: 'Enter a number of hours, such as 10.' };
  if (minHours !== null && maxHours !== null && minHours > maxHours) return { error: 'The first number must be the smaller one.' };
  return { filter: { ...draft, search: draft.search.trim(), minHours, maxHours } };
}

function lengthText({ minHours, maxHours }: IListFilter): string {
  if (minHours !== null && maxHours !== null) return `${minHours} to ${maxHours} h`;
  if (maxHours !== null) return `Up to ${maxHours} h`;
  return minHours !== null ? `From ${minHours} h` : '';
}

/** What a filter asks for, with one text for each of its parts. */
export function filterTexts(filter: IListFilter): string[] {
  return [
    filter.search && `"${filter.search}"`,
    filter.types.map((type) => MEDIA_TYPE_LABELS[type]).join(' or '),
    filter.statuses.map((status) => FILTER_STATUS_LABELS[status]).join(' or '),
    filter.languages.map(languageName).join(' or '),
    filter.genres.join(' or '),
    lengthText(filter),
  ].filter(Boolean);
}
