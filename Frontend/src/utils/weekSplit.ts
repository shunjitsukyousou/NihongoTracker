import type { StudyDay } from '../api/studyApi';
import { isInRange } from './period';

/** The part of STEM. The other parts are languages. Keep it equal to `STEM_PART` in Server/src/settings.rs. */
export const STEM_PART = 'stem';

export interface WeekPart {
  /** The code of a language, or `stem`. */
  id: string;
  minutes: number;
  /** The part of the study of the week in percent. */
  real: number;
  /** The part that the owner wants. Zero for a language outside the split. */
  wanted: number;
  /** The minutes above the wanted part. Negative below it. */
  over: number;
}

/** Compares the parts of the studied time of a week with the wanted ones. */
export function weekParts(days: StudyDay[], week: { from: string; to: string }, split: Record<string, number>): { total: number; parts: WeekPart[] } {
  const minutes = new Map(Object.keys(split).map((id) => [id, 0]));
  const add = (id: string, more: number) => more > 0 && minutes.set(id, (minutes.get(id) ?? 0) + more);
  for (const { day, byLanguage = {}, stem } of days) {
    if (!isInRange(day, week)) continue;
    for (const [code, sum] of Object.entries(byLanguage)) add(code, sum.minutes);
    add(STEM_PART, stem?.minutes ?? 0);
  }
  const total = [...minutes.values()].reduce((sum, part) => sum + part, 0);
  const parts = [...minutes].map(([id, real]) => {
    const wanted = split[id] ?? 0;
    return { id, minutes: real, real: total ? (real / total) * 100 : 0, wanted, over: real - (total * wanted) / 100 };
  });
  return { total, parts: parts.sort((a, b) => b.wanted - a.wanted || (a.wanted ? 0 : b.minutes - a.minutes)) };
}

/** The typed parts as numbers. Null when they are not whole numbers that add up to 100. */
export function readSplit(typed: Record<string, string>): Record<string, number> | null {
  const parts = Object.entries(typed).map(([id, text]) => [id, /^\d*$/.test(text.trim()) ? Number(text) : NaN] as const);
  if (parts.some(([, part]) => Number.isNaN(part)) || splitSum(typed) !== 100) return null;
  return Object.fromEntries(parts.filter(([, part]) => part > 0));
}

/** The sum of the typed parts. A text that is not a number counts as zero. */
export const splitSum = (typed: Record<string, string>) =>
  Object.values(typed).reduce((sum, text) => sum + (/^\d+$/.test(text.trim()) ? Number(text) : 0), 0);
