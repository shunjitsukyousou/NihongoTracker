import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { idOf } from '.';
import { physics } from './physics';
import type { Group } from './quiz';

const PHYSICS = '57e000000000020000000000';
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const FILE = '../../../../Server/src/data/quiz-fields.json';

const pairs = read('./fields.txt').split('\n').filter((line) => line.includes(' | ')).map((line) => line.split(' | ').map((part) => part.trim()));
const fields = new Map(pairs.map(([name, field]) => [name, field]));

/** The IDs of the quizzes of each field. A test of the server checks the names of the fields. */
function quizzesByField() {
  const found: Record<string, string[]> = {};
  const names = new Set<string>();
  const without: string[] = [];
  const visit = (part: Group['parts'][number], above?: string) => {
    names.add(part.name);
    const field = fields.get(part.name) ?? above;
    if ('parts' in part) return part.parts.forEach((below) => visit(below, field));
    if (field) (found[field] ??= []).push(idOf(PHYSICS, part.name));
    else without.push(part.name);
  };
  physics.forEach((group) => visit(group));
  return { found, names, without };
}

it('gives each quiz of Physics a field', () => {
  const { names, without } = quizzesByField();
  expect(fields.size).toBe(pairs.length);
  expect(without).toEqual([]);
  expect([...fields.keys()].filter((name) => !names.has(name))).toEqual([]);
});

it('keeps the file of the server equal', () => {
  const sorted = Object.fromEntries(Object.entries(quizzesByField().found).sort(([a], [b]) => (a < b ? -1 : 1)));
  const text = `${JSON.stringify({ Physics: sorted }, null, 1)}\n`;
  if (process.env.UPDATE_QUIZ_SKILLS) writeFileSync(new URL(FILE, import.meta.url), text);
  expect(read(FILE), 'Run this test with UPDATE_QUIZ_SKILLS=1').toBe(text);
});
