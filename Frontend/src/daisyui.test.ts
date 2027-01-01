import { readFileSync } from 'node:fs';
import { compile, optimize } from '@tailwindcss/node';
import { expect, test } from 'vitest';

const SLOW = /:has\(.*(::placeholder|::file-selector-button|> :nth-child)/;

/** The selectors that `index.css` gives for some classes. */
async function selectorsOf(classes: string[]) {
  const { build } = await compile(readFileSync('src/index.css', 'utf8'), { base: `${process.cwd()}/src`, onDependency: () => {} });
  return [...optimize(build(classes)).code.matchAll(/([^{};]+)\{/g)].map(([, selector]) => selector.replace(/\s+/g, ' ').trim());
}

test('leaves out the rules of daisyUI that make each new button slow', async () => {
  const selectors = await selectorsOf(['input', 'select', 'textarea', 'file-input', 'toggle', 'filter', 'btn']);
  expect(selectors.filter((selector) => SLOW.test(selector) || selector.startsWith('.filter:'))).toEqual([]);
});

test('keeps the other styles of a disabled field and of a toggle', async () => {
  const selectors = (await selectorsOf(['input', 'toggle'])).join('\n');
  expect(selectors).toMatch(/\.input:is\(:disabled, \[disabled\]\)::placeholder/);
  expect(selectors).toMatch(/\.input:has\(\s*> input\[disabled\]\)/);
  expect(selectors).toMatch(/\.toggle:checked/);
});
