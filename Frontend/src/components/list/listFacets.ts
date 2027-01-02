import { Circle, Languages, Layers, type LucideIcon } from 'lucide-react';
import { MEDIA_STATUS_LABELS } from '../../constants/labels';
import { MEDIA_STATUS_CONFIG } from '../../constants/mediaStatusConfig';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import type { IMediaDocument } from '../../types';
import { languageName } from '../../utils/immersionLanguages';
import { ALL, filterTitles, LISTED_TYPES, STATUS_ORDER, titleLanguages, type TitleFilter } from '../../utils/titleFilter';

export interface FacetOption {
  value: string;
  label: string;
  count: number;
  icon?: LucideIcon;
  iconClass?: string;
}

export interface Facet<Key extends string = keyof TitleFilter> {
  key: Key;
  label: string;
  options: FacetOption[];
}

/** The filters of the list. Each count says how many titles show after a press on the option. */
export function listFacets(all: IMediaDocument[], found: IMediaDocument[], filter: TitleFilter): Facet[] {
  const option = (key: keyof TitleFilter, value: string, rest: Omit<FacetOption, 'value' | 'count'>): FacetOption => ({
    value,
    count: filterTitles(found, { ...filter, [key]: value } as TitleFilter).length,
    ...rest,
  });
  const types = LISTED_TYPES.filter((type) => type === filter.type || all.some((item) => item.type === type));
  const languages = [...new Set(all.flatMap(titleLanguages))].sort((a, b) => languageName(a).localeCompare(languageName(b)));

  const status: Facet = {
    key: 'status',
    label: 'Status',
    options: [
      ...STATUS_ORDER.map((value) =>
        option('status', value, {
          label: MEDIA_STATUS_LABELS[value],
          icon: value === 'unset' ? Circle : MEDIA_STATUS_CONFIG[value].icon,
          iconClass: value === 'unset' ? 'text-base-content/70' : MEDIA_STATUS_CONFIG[value].textClass,
        })),
      option('status', ALL, { label: 'All', icon: Layers }),
    ],
  };
  const type: Facet = {
    key: 'type',
    label: 'Type',
    options: [
      option('type', ALL, { label: 'All types', icon: Layers }),
      ...types.map((value) => {
        const { label, icon, color } = mediaTypeConfig(value);
        return option('type', value, { label, icon, iconClass: color });
      }),
    ],
  };
  const language: Facet = {
    key: 'language',
    label: 'Language',
    options: [
      option('language', ALL, { label: 'All languages', icon: Languages }),
      ...languages.map((code) => option('language', code, { label: languageName(code) })),
    ],
  };
  return [status, type, ...(languages.length > 1 || filter.language !== ALL ? [language] : [])];
}
