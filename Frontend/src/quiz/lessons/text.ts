import { isLanguageChannel } from '../../utils/quizChannel';

export interface Lesson {
  title: string;
  text: string;
}

/** A line of a lesson. An item has its mark, such as "•" or "2.". */
export interface LessonLine {
  kind: 'heading' | 'item' | 'text';
  text: string;
  mark?: string;
  isInside: boolean;
}

const PHYSICS = '57e000000000020000000000';

const readFile = (channel: string) => {
  if (isLanguageChannel(channel)) return import('./chinese.md?raw');
  return channel === PHYSICS ? import('./physics.md?raw') : import('./math.md?raw');
};

/** Reads a file of lessons. Each one starts with `# id | title`. */
export function readLessons(file: string): Map<string, Lesson> {
  return new Map(
    file.split(/^# /m).slice(1).map((part) => {
      const end = part.indexOf('\n');
      const [id, title] = part.slice(0, end).split(' | ');
      return [id.trim(), { title: title.trim(), text: part.slice(end).trim() }];
    }),
  );
}

/** The lessons of a channel. Their file loads only for the first lesson. */
export const loadLessons = async (channel: string) => readLessons((await readFile(channel)).default);

export function readLines(text: string): LessonLine[] {
  return text.split('\n').filter((line) => line.trim()).map((line) => {
    const isInside = line.startsWith(' ');
    const words = line.trim();
    if (words.startsWith('## ')) return { kind: 'heading', text: words.slice(3), isInside };
    const item = /^(-|\d+\.) +(.*)$/.exec(words);
    return item ? { kind: 'item', mark: item[1] === '-' ? '•' : item[1], text: item[2], isInside } : { kind: 'text', text: words, isInside };
  });
}

/** Whether the lesson has an example of its own. */
export const hasExample = (text: string) => text.includes('## 例题');
