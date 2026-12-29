import { MAX_NUMBER, MAX_ROWS } from './logForm';

export interface ExerciseLine {
  numbers: number[];
  wrong: number[];
}

const WRONG = /(?:\b(?:wrong|errad[ao]s?|erros?|errei|x)\b|做错了?|错误|错题|错了?)\s*[:=]?/;
const RANGE = /(\d+)\s*(?:[-~\u2010-\u2015]|to|through|até|ate|a|到|至)\s*(\d+)/g;
const BETWEEN = /[\s,;、.:]+|\b(?:and|e)\b|和/;

/** The numbers of a list such as "1 to 20, 25". A text is the error. */
function readNumbers(text: string): number[] | string {
  const numbers = new Set<number>();
  for (const part of text.replace(RANGE, ' $1-$2 ').split(BETWEEN).filter(Boolean)) {
    const match = /^(\d{1,6})(?:-(\d{1,6}))?$/.exec(part);
    if (!match) return `The app cannot read “${part}”.`;
    const [first, last] = [Number(match[1]), Number(match[2] ?? match[1])];
    if (first > last) return `${first} to ${last} goes backward.`;
    if (first < 1 || last > MAX_NUMBER) return `Enter numbers from 1 to ${MAX_NUMBER}.`;
    if (last - first >= MAX_ROWS) return `A log has at most ${MAX_ROWS} exercises.`;
    for (let number = first; number <= last; number += 1) numbers.add(number);
  }
  return [...numbers].sort((one, other) => one - other);
}

/** Reads a line such as "1 to 20, wrong: 4, 7, 13", also in Portuguese and Chinese. */
export function readExerciseLine(line: string): ExerciseLine | { error: string } {
  // The form of the width differs between keyboards.
  const text = line.normalize('NFKC').toLowerCase();
  const mark = WRONG.exec(text);
  const numbers = readNumbers(mark ? text.slice(0, mark.index) : text);
  if (typeof numbers === 'string') return { error: numbers };
  if (!numbers.length) return { error: 'Start with the exercises, such as 1 to 20.' };
  const wrong = readNumbers(mark ? text.slice(mark.index + mark[0].length) : '');
  if (typeof wrong === 'string') return { error: wrong };
  if (mark && !wrong.length) return { error: 'Enter the numbers that were wrong.' };
  const other = wrong.filter((number) => !numbers.includes(number));
  if (other.length) return { error: `Wrong, but not in the exercises: ${other.join(', ')}.` };
  return { numbers, wrong };
}
