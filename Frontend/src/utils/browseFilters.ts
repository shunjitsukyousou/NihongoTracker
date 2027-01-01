import { TAG_SEPARATOR } from '../api/browseApi';

const FIRST_YEAR = 1900;

/** A link from the page of a title has only the name of a tag, and the server finds its ID. */
export interface ChosenValue {
  id?: string;
  name: string;
}

/** `true` wants a value, and `false` leaves out the titles that have it. */
export type ChosenValues = { value: ChosenValue; isWanted: boolean }[];

export const keysOf = <T extends string>(labels: Record<T, string>) => Object.keys(labels) as T[];

export function listOf<T extends string>(text: string | null, allowed: T[]): T[] {
  const chosen = (text ?? '').split(',');
  return allowed.filter((value) => chosen.includes(value));
}

export function readYear(text: string | null): number | undefined {
  const year = Number(text);
  return /^\d{4}$/.test(text ?? '') && year >= FIRST_YEAR ? year : undefined;
}

export const isSameValue = (a: ChosenValue, b: ChosenValue) =>
  a.id && b.id ? a.id === b.id : a.name.toLowerCase() === b.name.toLowerCase();

export function readValues(text: string | null, isWanted: boolean): ChosenValues {
  const parts = (text ?? '').split(TAG_SEPARATOR).filter(Boolean);
  return parts.map((part) => {
    const known = part.match(/^((?:[gpsi]|ast?)\d+):(.+)$/);
    return { value: known ? { id: known[1], name: known[2] } : { name: part }, isWanted };
  });
}

export const writeValue = ({ id, name }: ChosenValue) => {
  const safeName = name.split(TAG_SEPARATOR).join(' ');
  return id ? `${id}:${safeName}` : safeName;
};

export const joinValues = (values: ChosenValues, isWanted: boolean, write: (value: ChosenValue) => string) =>
  values.filter((chosen) => chosen.isWanted === isWanted).map((chosen) => write(chosen.value)).join(TAG_SEPARATOR);

/** The values of a filter and of its opposite, such as `tags` and `not-tags`. */
export const valuesIn = (params: URLSearchParams, name: string): ChosenValues => [
  ...readValues(params.get(name), true),
  ...readValues(params.get(`not-${name}`), false),
];

/** The genres of a link from the page of a title. */
export const genresIn = (params: URLSearchParams): ChosenValues =>
  readValues((params.get('genres') ?? '').split(',').join(TAG_SEPARATOR), true);

/** Chooses a value, or takes it off when `isWanted` is undefined. */
export function withChosen(chosen: ChosenValues, value: ChosenValue, isWanted?: boolean): ChosenValues {
  const place = chosen.findIndex((other) => isSameValue(other.value, value));
  const next = isWanted === undefined ? [] : [{ value, isWanted }];
  return place < 0 ? [...chosen, ...next] : [...chosen.slice(0, place), ...next, ...chosen.slice(place + 1)];
}

export const withToggled = <T,>(chosen: T[], value: T): T[] =>
  chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value];

/** Leaves out the fields without a value. */
export const filledFields = (fields: [string, string | number | undefined][]): Record<string, string> =>
  Object.fromEntries(fields.filter(([, value]) => value).map(([name, value]) => [name, String(value)]));

/** Such as "2010 to 2012". */
export function yearsText(from?: number, to?: number): string {
  if (from === to) return String(from);
  if (from && to) return `${from} to ${to}`;
  return from ? `From ${from}` : `Until ${to}`;
}
