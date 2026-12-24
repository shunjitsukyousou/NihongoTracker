import { STATS_TYPES } from './statsReport';

export interface StatsFilterValues {
  types: string[];
  includedTags: string[];
  excludedTags: string[];
  onlyImmersedDays: boolean;
}

export const NO_FILTERS: StatsFilterValues = {
  types: [...STATS_TYPES],
  includedTags: [],
  excludedTags: [],
  onlyImmersedDays: false,
};

/** How many filters differ from the ones of a new page. */
export const countFilters = ({ types, includedTags, excludedTags, onlyImmersedDays }: StatsFilterValues) =>
  Number(types.length < STATS_TYPES.length) + includedTags.length + excludedTags.length + Number(onlyImmersedDays);
