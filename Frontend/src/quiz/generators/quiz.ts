import type { Check } from '../checks';
import type { Dice } from './tools';

/**
 * How the answer is compared. `number` and `word` are read as the answer of a card. `number` is
 * shown as a formula, and `word` as a text. `checks.ts` has the others.
 */
type AnswerKind = Check | 'number' | 'word';

export interface Problem {
  /** The question. Its formulas are in $...$. */
  q: string;
  /** The answer without the $ marks. With more than one, each of them is right. */
  a: string | number | { toString(): string } | (string | number)[];
  /** The rule or the formula, which shows after the answer. */
  note?: string;
}

/** A quiz that makes its problems. It has only one concept or formula, so the owner can train it alone. */
export interface Generator {
  /** The word of the command, which also gives the ID. Never change it, because the reports have the ID. */
  name: string;
  title: string;
  /** What to type. */
  ask: string;
  kind: AnswerKind;
  seconds: number;
  make: (dice: Dice) => Problem;
}

/** A quiz that only holds others. */
export interface Group {
  name: string;
  title: string;
  parts: (Generator | Group)[];
}

export const group = (name: string, title: string, parts: Group['parts']): Group => ({ name, title, parts });

export const quiz = (
  name: string, title: string, ask: string, kind: AnswerKind, make: Generator['make'], seconds = 30,
): Generator => ({ name, title, ask, kind, seconds, make });

export const YES_NO = 'Type yes or no.';
/** The answers for a question with yes or no. */
export const yes = (isYes: boolean) => (isYes ? ['yes', 'y', 'true'] : ['no', 'n', 'false']);
export const NUMBER = 'Type the number.';
export const VALUE = 'Type the exact value.';
export const INTERVAL = 'Type an interval or an inequality.';
export const POINT = 'Type the point.';
