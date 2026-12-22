import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import icons from '../assets/achievement-icons.json';

it('has a path for each achievement icon', () => {
  const source = readFileSync(new URL('./achievementIcon.ts', import.meta.url), 'utf8');
  const slugs = [...source.matchAll(/: '([a-z0-9-]+)'/g)].map((match) => match[1]);
  expect(slugs.length).toBeGreaterThan(100);
  expect(slugs.filter((slug) => !(slug in icons))).toEqual([]);
});
