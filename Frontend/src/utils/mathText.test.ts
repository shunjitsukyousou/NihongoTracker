import { describe, expect, it } from 'vitest';
import { comparableMath, hasMath, plainMath, splitMath, splitOutsideMath } from './mathText';

describe('the parts of a text', () => {
  it('finds each kind of formula', () => {
    expect(splitMath('If $x^2$ and \\(y\\), then $$z$$ or \\[w\\]')).toEqual([
      { kind: 'text', text: 'If ' }, { kind: 'inline', text: 'x^2' }, { kind: 'text', text: ' and ' }, { kind: 'inline', text: 'y' },
      { kind: 'text', text: ', then ' }, { kind: 'block', text: 'z' }, { kind: 'text', text: ' or ' }, { kind: 'block', text: 'w' },
    ]);
  });

  it.each(['costs $5 and $10', '$5,$6', 'R$ 10 or US$ 7', '$ x $', 'a \\$x\\$ b', 'one $ sign', '駅'])('leaves %s as it is', (text) => {
    expect(hasMath(text)).toBe(false);
  });

  it('keeps a dollar sign in a formula, and shows an escaped one', () => {
    expect(splitMath('$a\\$b$')).toEqual([{ kind: 'inline', text: 'a\\$b' }]);
    expect(splitMath('\\$5')).toEqual([{ kind: 'text', text: '$5' }]);
  });

  it('splits only outside of formulas', () => {
    expect(splitOutsideMath('$f(x;y)$; 2; $a\\;b$', /;/)).toEqual(['$f(x;y)$', ' 2', ' $a\\;b$']);
  });
});

describe('one form for LaTeX and a keyboard', () => {
  it.each([
    ['$\\frac{1}{2}bh$', '1/2 b h'],
    ['$\\frac{bh}{2}$', 'b*h/2'],
    ['$\\frac{\\sqrt{3}}{4}a^2$', 'sqrt(3)/4 a^2'],
    ['$\\frac{\\sqrt{3}}{4}a^2$', '√3/4*a^2'],
    ['$\\frac{4}{3}\\pi r^3$', '(4/3)*pi*r^3'],
    ['$2\\pi r$', '2πr'],
    ['$\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$', '(-b +- sqrt(b^2-4ac))/(2a)'],
    ['$e^{-x}$', 'e^-x'],
    ['$x^{10}$', 'x^10'],
    ['$\\left(a + b\\right)^{2}$', '(a+b)^2'],
    ['$\\sin^2\\theta + \\cos^2\\theta$', 'sin^2 θ + cos^2 θ'],
    ['$x \\leq 3$', 'x <= 3'],
    ['$90^\\circ$', '90°'],
    ['$H_2O$', 'H2O'],
    ['$\\ce{SO4^2-}$', 'SO4^2-'],
    ['$\\text{base} \\times \\text{height}$', 'base*height'],
    ['\\(\\dfrac{a}{b+c}\\)', 'a/(b+c)'],
  ])('reads %s as %s', (latex, typed) => {
    expect(comparableMath(latex)).toBe(comparableMath(typed));
  });

  it.each([
    ['$\\frac{a}{b+c}$', 'a/b+c'],
    ['$\\sqrt{ab}$', 'sqrt(a)b'],
    ['$x^{2n}$', 'x^2 n'],
    ['$3\\frac{1}{2}$', '31/2'],
    ['$2 \\cdot 3$', '23'],
    ['$(a+b)^2$', 'a^2+2ab+b^2'],
    ['$\\frac{a+b}{2}$', 'a+b/2'],
  ])('keeps %s apart from %s', (latex, typed) => {
    expect(comparableMath(latex).replace(/\s/g, '')).not.toBe(comparableMath(typed));
  });

  it.each(['$\\frac{$', '$\\frac$', '$}{$', '$\\$', '$((($', '$^$'])('survives the broken formula %s', (text) => {
    expect(typeof comparableMath(text)).toBe('string');
  });
});

it('gives a plain text for a formula', () => {
  expect(plainMath('Area: $\\frac{bh}{2}$')).toBe('Area: bh/2');
});
