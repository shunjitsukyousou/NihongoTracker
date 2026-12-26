/** The number of questions without a number in the command. */
export const DEFAULT_COUNT = 10;

export type Command =
  | { kind: 'list' | 'reports' | 'mistakes' }
  /** `count` is null for all cards. The name `mistakes` is the quiz of the missed cards. */
  | { kind: 'start'; name: string; count: number | null }
  | { kind: 'unknown'; text: string };

/** The name of the quiz with the most missed cards of a channel. */
export const MISTAKES = 'mistakes';

/** Reads a message that starts with "!". Full-width letters of a Japanese keyboard count too. */
export function readCommand(message: string): Command | null {
  const words = message.normalize('NFKC').trim().toLowerCase().split(/\s+/);
  const [command, name, ...options] = words;
  if (!command.startsWith('!')) return null;
  if (command === '!reports' && !name) return { kind: 'reports' };
  if (command === '!mistakes' && !name) return { kind: 'mistakes' };
  if (command !== '!quiz') return { kind: 'unknown', text: command };
  if (!name) return { kind: 'list' };
  let count: number | null = DEFAULT_COUNT;
  for (const option of options) {
    if (option === 'all') count = null;
    else if (/^\d+$/.test(option) && Number(option) > 0) count = Number(option);
    else return { kind: 'unknown', text: option };
  }
  return { kind: 'start', name, count };
}

/** Words that a running quiz reads as an order and not as an answer. */
export function readOrder(message: string): 'skip' | 'stop' | null {
  const word = message.normalize('NFKC').trim().toLowerCase();
  if (word === 's' || word === '!skip') return 'skip';
  if (word === 'stop' || word === '!stop') return 'stop';
  return null;
}
