import { describe, expect, it } from 'vitest';
import { passes, type Check } from './checks';

const RIGHT: [Check, string, string][] = [
  ['value', '3+2x', '$2x+3$'],
  ['value', '2*x + 3', '$2x+3$'],
  ['value', '1/sqrt2', '$\\frac{\\sqrt{2}}{2}$'],
  ['value', '√2/2', '$\\frac{\\sqrt{2}}{2}$'],
  ['value', '(sqrt6+sqrt2)/4', '$\\dfrac{\\sqrt{6}+\\sqrt{2}}{4}$'],
  ['value', 'x²', '$x^2$'],
  ['value', '2sinxcosx', '$\\sin 2x$'],
  ['value', 'sin^2 x', '$1-\\cos^2 x$'],
  ['value', '2i-1', '$-1+2i$'],
  ['value', 'a_5=12', '$12$'],
  ['value', '3*2^(n-1)', '$3\\cdot2^{n-1}$'],
  ['value', '2^n+1', '$2^{n}+1$'],
  ['value', '2x+2y=6', '$x+y-3=0$'],
  ['value', 'y=3-x', '$x+y-3=0$'],
  ['value', '(x-2)^2 + y^2 = 9', '$x^2-4x+y^2-5=0$'],
  ['value', '(x-1)/2', '$y=\\frac{x-1}{2}$'],
  ['value', 'cbrt(x-1)', '$y=\\sqrt[3]{x-1}$'],
  ['value', '(x-1)^(1/3)', '$y=\\sqrt[3]{x-1}$'],
  ['value', 'log_2 8', '$3$'],
  ['value', '|x|', '$\\sqrt{x^2}$'],
  ['expanded', '6+5x+x^2', '$x^2+5x+6$'],
  ['factored', '(x+3)(x+2)', '$(x+2)(x+3)$'],
  ['factored', '(x+2)^2', '$(x+2)^2$'],
  ['factored', '(x+2)(x+2)', '$(x+2)^2$'],
  ['list', '5, 2', '$2,\\,5$'],
  ['list', 'x=5 or x=2', '$2,\\,5$'],
  ['list', '{2,5}', '$\\{2,5\\}$'],
  ['list', '±3', '$\\pm3$'],
  ['list', '+-3', '$\\pm3$'],
  ['list', '3,-3', '$\\pm3$'],
  ['list', '(4,0), (-4,0)', '$(\\pm4,0)$'],
  ['list', 'none', '$\\varnothing$'],
  ['tuple', '2,3', '$(2,3)$'],
  ['tuple', '(2, 1.5)', '$\\left(2,\\frac{3}{2}\\right)$'],
  ['set', 'x<2 or x>5', '$(-\\infty,2)\\cup(5,+\\infty)$'],
  ['set', '(-inf,2)U(5,inf)', '$(-\\infty,2)\\cup(5,+\\infty)$'],
  ['set', '(-inf, 2) u (5, inf)', '$(-\\infty,2)\\cup(5,+\\infty)$'],
  ['set', ']-∞,2[ ∪ ]5,+∞[', '$(-\\infty,2)\\cup(5,+\\infty)$'],
  ['set', '2 <= x < 7/2', '$\\left[2,\\frac{7}{2}\\right)$'],
  ['set', 'x≥1, x≠2', '$[1,2)\\cup(2,+\\infty)$'],
  ['set', 'x != 3', '$(-\\infty,3)\\cup(3,+\\infty)$'],
  ['set', 'x≠±2', '$(-\\infty,-2)\\cup(-2,2)\\cup(2,+\\infty)$'],
  ['set', 'R', '$\\mathbb{R}$'],
  ['set', '{x|x>1}', '$(1,+\\infty)$'],
  ['set', 'no solution', '$\\varnothing$'],
];

const WRONG: [Check, string, string][] = [
  ['value', '2x-3', '$2x+3$'],
  ['value', '0.7071', '$\\frac{\\sqrt{2}}{2}$'],
  ['value', '', '$2$'],
  ['value', 'hello(', '$2$'],
  ['value', 'x+y=4', '$x+y-3=0$'],
  ['value', '0=0', '$x+y-3=0$'],
  ['expanded', '(x+2)(x+3)', '$x^2+5x+6$'],
  ['expanded', 'x(x+5)+6', '$x^2+5x+6$'],
  ['factored', 'x^2+5x+6', '$(x+2)(x+3)$'],
  ['factored', 'x(x+5)+6', '$(x+2)(x+3)$'],
  ['list', '2', '$2,\\,5$'],
  ['list', '2,5,6', '$2,\\,5$'],
  ['list', '3', '$\\pm3$'],
  ['tuple', '3,2', '$(2,3)$'],
  ['set', '[2,5)', '$(2,5)$'],
  ['set', '(2,5]', '$(2,5)$'],
  ['set', 'x<2', '$(-\\infty,2]$'],
  ['set', 'x>1', '$[1,2)\\cup(2,+\\infty)$'],
  ['set', 'x<2 and x>5', '$(-\\infty,2)\\cup(5,+\\infty)$'],
  ['set', '5', '$(-\\infty,5)$'],
];

describe('answers to generated problems', () => {
  it.each(RIGHT)('%s takes %s for %s', (check, typed, answer) => {
    expect(passes(check, typed, answer)).toBe(true);
  });
  it.each(WRONG)('%s does not take %s for %s', (check, typed, answer) => {
    expect(passes(check, typed, answer)).toBe(false);
  });
});
