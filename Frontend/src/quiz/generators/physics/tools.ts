import { quiz, type Generator } from '../quiz';
import { fr, type Dice, type Fraction } from '../tools';

/** A number as a text: a decimal with few places, a fraction, or a power of ten for a very large or small one. */
export function text(value: number | Fraction | string): string {
  if (typeof value === 'string') return value;
  if (typeof value !== 'number') return text(value.value);
  const clean = Number(value.toPrecision(12)) || 0;
  const size = Math.abs(clean);
  if (size && (size >= 1e5 || size < 1e-3)) {
    const power = Math.floor(Math.log10(size) + 1e-9);
    const front = Number((clean / 10 ** power).toPrecision(10));
    const start = front === 1 ? '' : front === -1 ? '-' : `${text(front)}\\times`;
    return `${start}10^{${power}}`;
  }
  if (Number(clean.toFixed(4)) === clean) return `${clean}`;
  for (let below = 3; below <= 2000; below += 1) {
    const top = clean * below;
    if (Math.abs(top - Math.round(top)) < 1e-7) return `${fr(Math.round(top), below)}`;
  }
  return `${Number(clean.toPrecision(3))}`;
}

const UNIT_LATEX: Record<string, string> = { 'kg·m/s': 'kg\\cdot m/s', 'N·s': 'N\\cdot s', 'Ω': '\\Omega', 'μC': '\\mu C', 'm²': 'm^2', 'm³': 'm^3', 'm/s²': 'm/s^2' };
const withUnit = (value: number | Fraction | string, unit: string) =>
  unit === '°' ? `${text(value)}^\\circ` : `${text(value)}${unit && `\\,\\mathrm{${UNIT_LATEX[unit] ?? unit}}`}`;
/** A quantity in a question: "$15\,\mathrm{m/s}$". */
export const qty = (value: number | Fraction | string, unit: string) => `$${withUnit(value, unit)}$`;

export const G = '$g$ 取 $10\\,\\mathrm{m/s^2}$';
export const g = 10;

/** The question, the number of the answer, the rule, and the numbers of usual mistakes. */
type Calculation = [q: string, a: number | Fraction | string, note: string, wrong?: (number | Fraction | string)[]];

/** A quiz whose answer is a number with a unit. The question can leave the unit out of the answer. */
export const calc = (name: string, title: string, unit: string, make: (d: Dice) => Calculation, seconds = 45): Generator =>
  quiz(name, title, unit ? `输入数值，单位为 ${unit}。` : '输入数值。', 'quantity', (d) => {
    const [q, a, note, wrong = []] = make(d);
    return { q, a: withUnit(a, unit), note, wrong: wrong.map((value) => withUnit(value, unit)) };
  }, seconds);

/** A quiz with two quantities in one answer. */
export const calcBoth = (name: string, title: string, names: string, units: [string, string], make: (d: Dice) => [string, number | string, number | string, string], seconds = 60): Generator =>
  quiz(name, title, `依次输入${names}，单位为 ${units.join('、')}，例如 5, 20。`, 'parts', (d) => {
    const [q, first, second, note] = make(d);
    return { q, a: `${withUnit(first, units[0])},${withUnit(second, units[1])}`, note };
  }, seconds);

export const TIMES = '输入倍数。';
/** A quiz that asks how many times larger something becomes. */
export const scale = (name: string, title: string, make: (d: Dice) => Calculation, seconds = 30): Generator =>
  quiz(name, title, TIMES, 'quantity', (d) => {
    const [q, a, note] = make(d);
    return { q, a: text(a), note };
  }, seconds);

/** A quiz whose answer is a formula with the letters of the question. */
export const formula = (name: string, title: string, letters: string, make: (d: Dice) => [string, string, string], seconds = 60): Generator =>
  quiz(name, title, `用 ${letters} 表示。`, 'value', (d) => {
    const [q, a, note] = make(d);
    return { q, a, note };
  }, seconds);

export const ratio = (name: string, title: string, make: (d: Dice) => Calculation, seconds = 30): Generator =>
  quiz(name, title, '输入最简整数比，例如 1:3。', 'ratio', (d) => {
    const [q, a, note] = make(d);
    return { q, a: `${a}`, note };
  }, seconds);

/** Words that mean the same, with the short form that the instructions give. */
export const WORDS = {
  more: ['增大', '变大', '增加', 'u'],
  less: ['减小', '变小', '减少', 'd'],
  same: ['不变', '保持不变', 's'],
  scalar: ['标量', 's'],
  vector: ['矢量', '向量', 'v'],
  pull: ['吸引', '相互吸引', '引力', 'a'],
  push: ['排斥', '相互排斥', '斥力', 'r'],
};
export const CHANGE = '输入“增大”“减小”或“不变”（也可输入 u / d / s）。';

/** A quiz about a list of situations, each with the words that are right. */
export const situations = (name: string, title: string, ask: string, rows: [q: string, a: string[], note: string][], seconds = 20): Generator =>
  quiz(name, title, ask, 'word', (d) => {
    const [q, a, note] = d.pick(rows);
    return { q, a, note };
  }, seconds);

/** Angles with an exact sine and cosine, and what the question must say about them. */
export const ANGLES = [
  { angle: 30, sin: 0.5, hint: '' },
  { angle: 37, sin: 0.6, cos: 0.8, hint: '（$\\sin37^\\circ=0.6$，$\\cos37^\\circ=0.8$）' },
  { angle: 53, sin: 0.8, cos: 0.6, hint: '（$\\sin53^\\circ=0.8$，$\\cos53^\\circ=0.6$）' },
] as const;
export const SLOPES = ANGLES.slice(1) as { angle: number; sin: number; cos: number; hint: string }[];
