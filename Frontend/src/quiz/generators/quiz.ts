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
  /**
   * Answers that somebody gets with a usual mistake, the likely ones first, for an exam with choices. They are
   * written as `a`. One that is right can be among them. `choices/` finds more of them, so most quizzes need none.
   */
  wrong?: (string | number | { toString(): string })[];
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

/** A question that stays as it is. */
export interface Question {
  /** Never change it, because the reports have it. */
  id: string;
  q: string;
  options: string[];
  /** The place of the right choice, from 0. */
  answer: number;
  /** The choices get a new order each time. So the note names them by their places from 1, as `{2}项` or `{3,4}项`. */
  note: string;
  /** The text that some questions share. */
  passage?: string;
  /** The choices keep their order, because they are places in the text. */
  isOrdered?: boolean;
}

/** A quiz with questions of its own, for a subject that no generator can make. Each question counts as one card. */
export interface Bank {
  /** As the name of a generator. */
  name: string;
  title: string;
  ask: string;
  seconds: number;
  questions: Question[];
}

/** A quiz that only holds others. */
export interface Group {
  name: string;
  title: string;
  parts: (Generator | Bank | Group)[];
}

export const group = (name: string, title: string, parts: Group['parts']): Group => ({ name, title, parts });

/** A topic with more groups at its end, as the problems that combine its concepts. */
export const withMore = (topic: Group, ...more: Group[]): Group => ({ ...topic, parts: [...topic.parts, ...more] });

/** The topics that come from the generators of `pack-csca`, apart from the ones that the app adds. */
export const csca = (...topics: Group[]) => group('csca', 'CSCA', topics);

export const quiz = (
  name: string, title: string, ask: string, kind: AnswerKind, make: Generator['make'], seconds = 30,
): Generator => ({ name, title, ask, kind, seconds, make });

export const bank = (name: string, title: string, ask: string, seconds: number, questions: Question[]): Bank =>
  ({ name, title, ask, seconds, questions });

export const YES_NO = '输入“是”或“否”（也可输入 y / n）。';
/** The answers for a question with yes or no. */
export const yes = (isYes: boolean) => (isYes ? ['是', '对', 'yes', 'y'] : ['否', '不是', '错', 'no', 'n']);
export const NUMBER = '输入数值。';
export const VALUE = '输入精确值。';
export const INTERVAL = '输入区间或不等式。';
export const POINT = '输入点的坐标。';

/** A statement that is right or wrong, with its reason. */
export const facts = (name: string, title: string, rows: [string, boolean, string][]) =>
  quiz(name, title, YES_NO, 'word', (d) => {
    const [text, isTrue, note] = d.pick(rows);
    return { q: `正确吗？${text}`, a: yes(isTrue), note };
  }, 20);
