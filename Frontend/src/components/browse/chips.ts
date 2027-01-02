import type { ChosenValue, ChosenValues } from '../../utils/browseFilters';
import type { Chip } from './FilterChips';

/** The chips of tags or makers. `change` gives the filters with a value, or without it. */
export const valueChips = <T,>(
  kind: string,
  chosen: ChosenValues,
  change: (value: ChosenValue, isWanted?: boolean) => T,
): Chip<T>[] =>
  chosen.map(({ value, isWanted }) => ({
    key: `${kind}:${value.id ?? value.name}`,
    label: isWanted ? value.name : `Not ${value.name}`,
    isExcluded: !isWanted,
    without: change(value),
    flipped: change(value, !isWanted),
  }));
