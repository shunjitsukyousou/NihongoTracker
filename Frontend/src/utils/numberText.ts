import { getLocale } from './timezone';

/** A whole number with separators, such as "1,250". */
export const numberText = (value: number) => Math.round(value).toLocaleString(getLocale());
