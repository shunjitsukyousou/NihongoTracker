import { expect, it } from 'vitest';
import { logTitle } from './logText';
import { buildTopicTree } from './topicTree';
import type { ResourceKind, StemLog, StemTopic } from './types';

const topic = (name: string, parents: string[] = []) => ({ _id: name, name, parents, order: 1 }) as StemTopic;
const skills = ['Powers', 'Roots', 'Vectors', 'Limits', 'Sets'];
const tree = buildTopicTree([topic('Math'), ...skills.map((name) => topic(name, ['Math']))]);

const log = (allTopics: string[], kind?: ResourceKind) =>
  ({ allTopics, resource: kind ? { title: 'Quizzes', kind } : null }) as StemLog;

it('names a log by its resource, or by its topics', () => {
  expect(logTitle(log(['Math', 'Roots'], 'textbook'), tree)).toBe('Quizzes');
  expect(logTitle(log(['Math', 'Roots']), tree)).toBe('Roots');
  expect(logTitle(log([]), tree)).toBe('Study');
});

it('names the topics of a log of quizzes', () => {
  expect(logTitle(log(['Math', 'Powers', 'Roots'], 'quiz'), tree)).toBe('Quizzes: Powers, Roots');
  expect(logTitle(log(['Math', ...skills], 'quiz'), tree)).toBe('Quizzes: Powers, Roots, Vectors, and 2 more');
  expect(logTitle(log([], 'quiz'), tree)).toBe('Quizzes');
});
