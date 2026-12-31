import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { idOf } from '.';
import { math } from './math';
import type { Group } from './quiz';

const MATH = '57e000000000010000000000';
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const FILE = '../../../../Server/src/data/quiz-skills.json';

const pairs = read('./skills.txt').split('\n').filter((line) => line.includes(' | ')).map((line) => line.split(' | ').map((part) => part.trim()));
const skills = new Map(pairs.map(([name, key]) => [name, key]));

/** The IDs of the quizzes of each skill. */
function quizzesBySkill() {
  const found: Record<string, string[]> = {};
  const names = new Set<string>();
  const without: string[] = [];
  const visit = (part: Group['parts'][number], above?: string) => {
    names.add(part.name);
    const key = skills.get(part.name) ?? above;
    if ('parts' in part) return part.parts.forEach((below) => visit(below, key));
    if (key) (found[key] ??= []).push(idOf(MATH, part.name));
    else without.push(part.name);
  };
  math.forEach((group) => visit(group));
  return { found, names, without };
}

it('gives each quiz of Math a skill of the map', () => {
  const { names, without, found } = quizzesBySkill();
  const keys = new Set(read('../../../../Stem/maps/math.txt').split('\n').map((line) => line.split(' | ')[0]));
  expect(skills.size).toBe(pairs.length);
  expect(without).toEqual([]);
  expect([...skills.keys()].filter((name) => !names.has(name))).toEqual([]);
  expect(Object.keys(found).filter((key) => !keys.has(key))).toEqual([]);
});

it('keeps the file of the server equal', () => {
  const { found } = quizzesBySkill();
  const sorted = Object.fromEntries(Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1)));
  const text = `${JSON.stringify({ Math: sorted }, null, 1)}\n`;
  if (process.env.UPDATE_QUIZ_SKILLS) writeFileSync(new URL(FILE, import.meta.url), text);
  expect(read(FILE), 'Run this test with UPDATE_QUIZ_SKILLS=1').toBe(text);
});
