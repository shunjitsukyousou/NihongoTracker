/**
 * A conquest leaves out the cards that were right at the first try. A review has the quizzes of the app
 * that come back today. `learn` has the next new quizzes for the exam, and its report is one of a practice.
 */
export type QuizMode = 'practice' | 'test' | 'conquest' | 'review' | 'learn';

/** The page that started a quiz. The chat has a button for it after the quiz. */
export interface QuizOrigin {
  /** The address, with the place on the page. */
  to: string;
  /** The name of the skill. */
  name: string;
}

export interface StartCommand {
  kind: 'start';
  /** More than one quiz for a mix, and none for a review and for new quizzes. The name `mistakes` is the quiz of the missed cards. */
  names: string[];
  /** Null for all cards, which is the default. For `learn`, it is the number of quizzes. */
  count: number | null;
  mode: QuizMode;
  /** Opens all cards of a conquest again. */
  isRestart?: boolean;
  /** One try for each question, also when the switch is off. */
  isHardcore?: boolean;
  /** The owner saw the lessons of the quiz, so it starts now. */
  isAfterLesson?: boolean;
  /** Only for a quiz that starts from the STEM map. */
  origin?: QuizOrigin;
}

export type Command =
  /** `right` counts the last missed question as right. */
  | { kind: 'list' | 'reports' | 'mistakes' | 'right' | 'help' | 'conquests' }
  /** Asks one more question of the last kind, or starts the last quiz again when none is running. */
  | { kind: 'again' }
  /** Without a name, the lesson of the last answered quiz. */
  | { kind: 'lesson'; names: string[] }
  | StartCommand
  | { kind: 'unknown'; text: string };

/** The name of the quiz with the most missed cards of a channel. */
export const MISTAKES = 'mistakes';

/** The questions of a review without a number. */
const REVIEW_QUESTIONS = 20;
/** The quizzes of `!new` without a number, and the most of them. */
const NEW_QUIZZES = 3;
const MAX_NEW = 20;

/** What `!help` shows. */
export const HELP: [command: string, text: string][] = [
  ['!quiz', 'The list of quizzes'],
  ['!quiz name', 'Start a quiz. Mix quizzes with name+name.'],
  ['!quiz name 20', 'Ask only 20 questions'],
  ['!quiz name test', 'One try for each question, with a pass mark'],
  ['!quiz name hardcore', 'A wrong answer counts as a miss, and the next question comes'],
  ['!quiz name conquest', 'Leave out the cards that you got right at the first try'],
  ['!quiz name conquest restart', 'Start a conquest again with all cards'],
  ['!quiz mistakes', 'Practice the cards that you missed'],
  ['!conquests', 'The conquests that are not finished'],
  ['!review', 'The quizzes that come back today'],
  ['!new', 'The next new quizzes for the exam'],
  ['!again', 'One more problem of this kind, or the last quiz again'],
  ['!right', 'Count the last missed question as right'],
  ['!lesson name', 'The lesson of a quiz'],
  ['!mistakes', 'The tab Mistakes'],
  ['!reports', 'The tab Reports'],
  ['!skip', 'Skip the question, also with s'],
  ['!stop', 'End the quiz after this question, also with stop'],
];

/** Reads a message that starts with "!". Full-width letters of a Japanese keyboard count too. */
export function readCommand(message: string): Command | null {
  const words = message.normalize('NFKC').trim().toLowerCase().replace(/\s*\+\s*/g, '+').split(/\s+/);
  const [command, name, ...options] = words;
  if (!command.startsWith('!')) return null;
  if (command === '!reports' && !name) return { kind: 'reports' };
  if (command === '!mistakes' && !name) return { kind: 'mistakes' };
  if (command === '!help' && !name) return { kind: 'help' };
  if ((command === '!conquests' || command === '!conquest') && !name) return { kind: 'conquests' };
  // The short form costs less of the time of the next question.
  if ((command === '!right' || command === '!r') && !name) return { kind: 'right' };
  if ((command === '!again' || command === '!a') && !name) return { kind: 'again' };
  if (command === '!review') {
    const isNumber = /^\d+$/.test(name ?? '') && Number(name) > 0;
    if (options.length || (name && name !== 'all' && !isNumber)) return { kind: 'unknown', text: options[0] ?? name };
    return { kind: 'start', names: [], count: isNumber ? Number(name) : name ? null : REVIEW_QUESTIONS, mode: 'review' };
  }
  if (command === '!new') {
    const count = name === undefined ? NEW_QUIZZES : Number(name);
    if (options.length || !Number.isInteger(count) || count < 1) return { kind: 'unknown', text: options[0] ?? name };
    return { kind: 'start', names: [], count: Math.min(count, MAX_NEW), mode: 'learn' };
  }
  const names = [...new Set((name ?? '').split('+').filter(Boolean))];
  if (command === '!lesson') return options.length ? { kind: 'unknown', text: options[0] } : { kind: 'lesson', names };
  if (command !== '!quiz') return { kind: 'unknown', text: command };
  if (!names.length) return { kind: 'list' };
  let count: number | null = null;
  let mode: QuizMode = 'practice';
  let isRestart = false;
  let isHardcore = false;
  for (const option of options) {
    if (option === 'all') count = null;
    else if ((option === 'test' || option === 'conquest') && mode === 'practice') mode = option;
    else if (option === 'restart' && mode === 'conquest') isRestart = true;
    else if (option === 'hardcore') isHardcore = true;
    else if (/^\d+$/.test(option) && Number(option) > 0) count = Number(option);
    else return { kind: 'unknown', text: option };
  }
  return { kind: 'start', names, count, mode, ...(isRestart && { isRestart }), ...(isHardcore && { isHardcore }) };
}

/** Words that a running quiz reads as an order and not as an answer. */
export function readOrder(message: string): 'skip' | 'stop' | null {
  const word = message.normalize('NFKC').trim().toLowerCase();
  if (word === 's' || word === '!skip') return 'skip';
  if (word === 'stop' || word === '!stop') return 'stop';
  return null;
}
