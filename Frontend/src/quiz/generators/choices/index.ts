import { letterOf } from '../../answers';
import { passes, type Check } from '../../checks';
import { keyboardForm } from '../../../utils/mathText';
import { readExpression, variablesOf } from '../../expression';
import { cardOfProblem, generatorOf, makeProblem, type GeneratedCard } from '..';
import { Dice } from '../tools';
import { wrongEquations, wrongFormulas } from './formulas';
import { numberOf, numbersIn, profileOf, splitUnit, written, wrongValues, type Profile } from './numbers';
import { ALL, negated, NOTHING, wrongSets } from './sets';
import { askFor, familyOf, statementOf } from './words';

/** The wrong choices of a question. The real exam has the same number. */
const WRONG = 3;
/** Some more than that are found, so the same problem does not always have the same wrong choices. */
const FOUND = 5;
const SAMPLES = 60;
/** A quiz with so few answers has only these as choices, as the angles with an exact sine. */
const FEW = 14;

const plain = (answer: string) => answer.replace(/^\$|\$$/g, '');
const math = (latex: string) => `$${latex}$`;

interface Quiz {
  name: string;
  kind: Check | 'number' | 'word';
  /** Answers of other problems of the quiz, without the ones that come twice. */
  answers: string[];
  profile: Profile;
}

/** Splits at the commas that are not in brackets. A small space also has a comma in LaTeX, so `~` takes its place. */
function splitParts(latex: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const letter of latex.replace(/\\[,;]/g, /\\mathrm/.test(latex) ? '~' : '')) {
    if ('([{'.includes(letter)) depth += 1;
    else if (')]}'.includes(letter)) depth -= 1;
    if (!depth && letter === ',') parts.push('');
    else parts[parts.length - 1] += letter;
  }
  return parts.map((part) => part.trim().replace(/~/g, '\\,'));
}

/** The same order of values, each with its wrong forms: one of them wrong, or both. */
function mixed(parts: string[], wrong: string[][], join: (parts: string[]) => string): string[] {
  const [first, second] = [0, 1].map((place) => wrong[place] ?? []);
  const others = parts.slice(2);
  return [0, 1, 2].flatMap((rank) => [
    ...(first[rank] && second[rank] ? [[first[rank], second[rank]]] : []),
    ...(first[rank] ? [[first[rank], parts[1]]] : []),
    ...(second[rank] ? [[parts[0], second[rank]]] : []),
  ]).map((pair) => join([...pair, ...others]));
}

const wrongNumbers = (latex: string, { question, note }: GeneratedCard, profile: Profile, isQuantity: boolean) => {
  const [number, unit] = splitUnit(latex);
  const target = numberOf(number);
  if (target === null) return [];
  return wrongValues(target, question, note, profile, isQuantity).flatMap((value) => {
    const text = written(value, number, isQuantity);
    return text === null ? [] : [`${text}${unit}`];
  });
};

const ownProfile = (value: number | null) => ({ ...profileOf([value ?? 1]), isPositive: false, isPart: false });

/** Another sign, the other order, or a wrong size of the coordinates. */
function wrongPoints(latex: string): string[] {
  const isLarge = latex.startsWith('\\left');
  const parts = splitParts(latex.replace(/^\\left\(|^\(|\\right\)$|\)$/g, ''));
  const join = (...values: (string | null)[]) => (values.includes(null) ? [] : [isLarge ? `\\left(${values.join(',')}\\right)` : `(${values.join(',')})`]);
  const [x, y] = parts;
  const sized = (part: string, size: number, step = 0) => {
    const value = numberOf(part);
    return value === null ? null : written(value * size + step, part, false);
  };
  return [
    join(negated(x), negated(y)), join(negated(x), y), join(x, negated(y)), join(y, x), join(negated(y), negated(x)),
    join(sized(x, 2), sized(y, 2)), join(sized(x, 0.5), sized(y, 0.5)), join(sized(x, 1, 1), y), join(x, sized(y, 1, 1)), join(sized(x, 1, -1), sized(y, 1, -1)),
  ].flat();
}

function wrongLists(latex: string, card: GeneratedCard, dice: Dice): string[] {
  const braced = /^\\\{(.*)\\\}$/.exec(latex)?.[1];
  if (braced !== undefined || latex === NOTHING) {
    const own = braced ? splitParts(braced).map(Number) : [];
    const asked = [...card.question.matchAll(/(?<![\w.^])-?\d+/g)].map(([digits]) => Number(digits));
    const near = own.length ? [Math.min(...own) - 1, Math.max(...own) + 1] : [];
    const isRange = /\\mid/.test(card.question);
    const more = isRange ? near : [...new Set(asked)].filter((value) => !own.includes(value));
    const written = (values: number[]) => (values.length ? `\\{${[...values].sort((a, b) => a - b).join(',')}\\}` : NOTHING);
    const without = (values: number[], value: number) => values.filter((other) => other !== value);
    const sorted = [...own].sort((a, b) => a - b);
    const edges = isRange ? [sorted[0], sorted[sorted.length - 1]] : dice.shuffled(sorted).slice(0, 2);
    return [
      ...dice.shuffled(more).slice(0, 2).map((value) => written([...own, value])),
      ...(own.length > 1 ? edges.map((value) => written(without(own, value))) : []),
      ...(more.length && own.length ? [written([...without(own, edges[0]), more[0]])] : []),
      ...(more.length > 1 ? [written(more), written([...own, ...more])] : []),
      ...more.map((value) => written([value])),
    ];
  }
  if (latex.includes('\\pm')) {
    if (/i$/.test(latex)) {
      const [, real, size] = /^(.*)\\pm\s*(.*)i$/.exec(latex) ?? [];
      const imaginary = size || '1';
      const over = real.replace('-', '');
      const pair = (a: string, b: string) => `${a === '0' ? '' : a}\\pm ${b === '1' ? '' : b}i`;
      const double = Number(imaginary) ? [pair(real || '0', `${Number(imaginary) * 2}`)] : [];
      return [pair(negated(real || '0'), imaginary), ...(over ? [pair(imaginary, over), pair(negated(imaginary), over)] : []), ...double, `${real}\\pm ${imaginary}`];
    }
    const one = latex.replace('\\pm', '').trim();
    const others = wrongNumbers(one, card, { ...ownProfile(numberOf(one)), isPositive: true }, false);
    return [one, ...others.slice(0, 1).map((other) => `\\pm${other}`), negated(one), ...others.slice(1, 3).map((other) => `\\pm${other}`), ...others.slice(0, 1)];
  }
  const values = splitParts(latex);
  const join = (list: string[]) => list.join(',\\,');
  const turned = values.map(negated);
  if (values.length === 1) return [join([negated(latex), latex]), negated(latex), ...wrongNumbers(latex, card, ownProfile(numberOf(latex)), false)];
  return [join([...turned].reverse()), values[1], values[0], join([values[0], turned[1]]), join([turned[0], values[1]])];
}

/** The angle from the other side, twice the angle, or half of it. */
function wrongAngles(latex: string, { isPositive, most }: Profile): string[] {
  const angle = numberOf(splitUnit(latex)[0])!;
  const others = [90 - angle, 2 * angle, angle / 2, 180 - angle, 360 - angle, angle + 90, angle + 30, angle - 30, angle + 15, angle - 15, -angle];
  return others.filter((other) => Number.isInteger(other) && (!isPositive || (other > 0 && other <= Math.max(most, 90)))).map((other) => `${other}^\\circ`);
}

/** The other values of a part with a name, as a_1=3. */
const NAMED = /^([a-z](?:_\d)?)=(.+)$/;

const wrongRatios = (latex: string) => {
  const terms = latex.split(':').map(Number);
  if (terms.length > 2) {
    const places = terms.map((_, place) => place + 1);
    return [places.join(':'), places.map((place) => place * place).join(':'), places.map((place) => (place > 1 ? 2 * place - 2 : 1)).join(':'), [...terms].reverse().join(':'), terms.map(() => 1).join(':')];
  }
  const [a, b] = terms;
  const roots = [a, b].map(Math.sqrt);
  return [`${b}:${a}`, ...(roots.every(Number.isInteger) ? [roots.join(':'), [...roots].reverse().join(':')] : []), `${a * a}:${b * b}`, '1:1', `${b * b}:${a * a}`, `${a}:${a + b}`, `${b}:${a + b}`, '1:2', '2:1'];
};

/** All wrong answers that the engine finds for a problem, the likely ones first. */
function wrongAnswers(quiz: Quiz, card: GeneratedCard, latex: string, dice: Dice): string[] {
  const { kind, answers, profile } = quiz;
  const isAngle = /\\circ$/.test(latex);
  const isTable = answers.length <= 6 || isAngle || !numbersIn(card.question).length;
  const few = answers.length <= FEW && (isTable || kind === 'word' || kind === 'set' || kind === 'condition') ? dice.shuffled(answers) : [];
  const turned = few.filter((answer) => answer === negated(latex));
  switch (kind) {
    case 'word': return few.length > WRONG ? few : familyOf(answers);
    case 'number':
    case 'quantity': {
      if (isAngle) return [...(few.length > WRONG ? few : []), ...wrongAngles(latex, profile)];
      const slips = wrongNumbers(latex, card, profile, kind === 'quantity');
      return few.length > WRONG && kind === 'number' ? [...turned, ...slips.filter((text) => few.includes(text)).slice(0, 2), ...few] : slips;
    }
    case 'set': {
      const numbers = numbersIn(card.question).filter(Number.isInteger).map((value) => `${value}`);
      const rays = latex === ALL || latex === NOTHING ? numbers.flatMap((end) => [`\\left(-\\infty,${end}\\right)\\cup\\left(${end},+\\infty\\right)`, `\\left(${end},+\\infty\\right)`]) : [];
      const powers = few.length > WRONG && (latex === ALL || latex === NOTHING) ? few : [];
      return [...wrongSets(latex), ...powers, ...rays, `\\left(0,+\\infty\\right)`, `\\left(-\\infty,0\\right)`, NOTHING];
    }
    case 'tuple': return wrongPoints(latex);
    case 'list': return few.length > WRONG && /^\d,\s*\d$/.test(latex) ? few : wrongLists(latex, card, dice);
    case 'ratio': return wrongRatios(latex);
    case 'letters': return ['A,B,C', 'A,B,D', 'A,C,D', 'B,C,D'];
    case 'condition': return few;
    case 'vector': return wrongVectors(latex);
    case 'parts': {
      const parts = splitParts(latex);
      const wrong = parts.map((part) => (part.includes('\\mathrm') ? wrongNumbers(part, card, { ...ownProfile(numberOf(splitUnit(part)[0])), isPositive: !part.startsWith('-') }, true)
        : /^\\left[[(].*infty|^\\left\[/.test(part) ? wrongSets(part)
          : /^\(|^\\left\(/.test(part) ? wrongPoints(part)
            : numberOf(part) !== null ? wrongNumbers(part, card, { ...ownProfile(numberOf(part)), isPositive: !part.startsWith('-') }, false)
              : numberOf(NAMED.exec(part)?.[2] ?? 'x') !== null ? wrongNumbers(NAMED.exec(part)![2], card, ownProfile(1), false).map((value) => `${NAMED.exec(part)![1]}=${value}`)
                : wrongEquations(part)).filter((other) => !isSamePart(other, part)));
      return mixed(parts, wrong, (values) => values.join(','));
    }
    default: {
      if (latex === '0') return [...few, ...few.filter((other) => other !== latex).flatMap(wrongFormulas)];
      const expression = readExpression(keyboardForm(math(latex), true));
      if (!expression || variablesOf(expression).length) return [...turned, ...wrongEquations(latex)];
      if (few.length > WRONG) return [...turned, ...few];
      if (/^-?i$/.test(latex)) return [`${negated(latex)}`, '1', '-1'];
      const isSum = /(?<=[\w}])[+-]/.test(latex);
      return isSum ? [...wrongFormulas(latex)] : [...wrongNumbers(latex, card, profile, false), ...wrongFormulas(latex)];
    }
  }
}

/** Another share for each point, or a minus between them. */
function wrongVectors(latex: string): string[] {
  const [, first, one, sign, second, two] = /^(-?.*?)(\\overrightarrow\{[A-Z]+\})([+-])(.*?)(\\overrightarrow\{[A-Z]+\})$/.exec(latex) ?? [];
  if (!one) return wrongFormulas(latex);
  return [`${second}${one}${sign}${first}${two}`, `${first}${one}${sign === '+' ? '-' : '+'}${second}${two}`, `${second}${one}${sign === '+' ? '-' : '+'}${first}${two}`, `${one}${sign}${second}${two}`];
}

/** Whether two choices mean the same, so only one of them can be a choice. */
function isSame(kind: Quiz['kind'], a: string, b: string): boolean {
  if (a === b) return true;
  if (kind === 'word' || kind === 'letters') return false;
  if (kind === 'quantity' || kind === 'number') {
    const [left, right] = [a, b].map((latex) => numberOf(splitUnit(latex)[0]));
    return left === null || right === null || Math.abs(left - right) <= 1e-3 * Math.max(Math.abs(left), Math.abs(right));
  }
  if (kind === 'parts') {
    const [left, right] = [splitParts(a), splitParts(b)];
    return left.length === right.length && left.every((part, place) => isSamePart(part, right[place]));
  }
  return passes(kind === 'expanded' || kind === 'factored' || kind === 'reduced' ? 'value' : kind, math(a), math(b));
}

const isSamePart = (a: string, b: string) =>
  isSame(a.includes('\\mathrm') ? 'quantity' : /^\\left[[(].*infty|^\\left\[/.test(a) ? 'set' : /^\(|^\\left\(/.test(a) ? 'tuple' : 'value', a, b);

function quizOf(id: string, dice: Dice): Quiz {
  const { name, kind, make } = generatorOf(id)!;
  const made = Array.from({ length: SAMPLES }, () => make(dice).a).map((a) => `${Array.isArray(a) ? a[0] : a}`);
  const answers = [...new Set(made)];
  const isNumber = kind === 'number' || kind === 'quantity' || kind === 'value';
  const values = isNumber ? answers.flatMap((answer) => numberOf(splitUnit(answer)[0]) ?? []) : [];
  return { name, kind, answers, profile: profileOf(values.length ? values : [1]) };
}

/** Forces in a picture keep their order. A choice that is a letter, as a point or a unit, has the place of this letter. */
function inOrder(options: string[], dice: Dice): string[] {
  if (options.every((option) => /^F\d$/.test(option))) return [...options].sort();
  const placed = dice.shuffled(options);
  for (const option of options.filter((text) => /^[a-d]$/i.test(text))) {
    const [from, to] = [placed.indexOf(option), 'abcd'.indexOf(option.toLowerCase())];
    [placed[from], placed[to]] = [placed[to], placed[from]];
  }
  return placed;
}

/** A longer statement takes too much of the time of an exam to read. */
const MAX_STATEMENT = 70;

/** The sentence at the start and the brackets at the end that all statements have, which the question then shows once. */
function sharedPart(statements: string[]) {
  const [first] = statements;
  const isShared = (test: (statement: string) => boolean) => statements.every(test);
  const starts = [...first.matchAll(/[。：]/g)].map(({ index }) => first.slice(0, index + 1)).filter((start) => isShared((statement) => statement.startsWith(start)));
  const end = /（[^）]*）$/.exec(first)?.[0] ?? '';
  return { start: starts.pop() ?? '', end: isShared((statement) => statement.endsWith(end)) ? end : '' };
}

/** Four statements of a quiz with yes or no, of which one is right, or one is wrong. */
function statementCard(id: string, { name }: Quiz, random: () => number): GeneratedCard | null {
  const cards = Array.from({ length: SAMPLES }, () => makeProblem(id, random)!);
  const known = new Map<string, { isTrue: boolean; note: string }>();
  for (const { question, answers, note } of cards) {
    const statement = statementOf(name, question);
    if (statement === null) return null;
    // A choice has no place for a picture.
    if (!statement.includes('[figure:')) known.set(statement, { isTrue: answers.includes('是'), note });
  }
  const [right, wrong] = [true, false].map((isTrue) => [...known].filter(([, fact]) => fact.isTrue === isTrue));
  const dice = new Dice(random);
  const canBeWrong = wrong.length > 0 && right.length >= WRONG;
  const isRight = right.length > 0 && wrong.length >= WRONG && (!canBeWrong || dice.is(0.7));
  if (!isRight && !canBeWrong) return null;
  const [one, others] = isRight ? [right, wrong] : [wrong, right];
  const chosen = dice.pick(one);
  const facts = dice.shuffled([chosen, ...dice.shuffled(others).slice(0, WRONG)]);
  const shared = sharedPart(facts.map(([statement]) => statement));
  const short = (statement: string) => statement.slice(shared.start.length, statement.length - shared.end.length);
  const options = facts.map(([statement]) => short(statement));
  if (options.some((option) => option.length > MAX_STATEMENT)) return null;
  return {
    ...cards[0],
    question: `${shared.start}下列说法${isRight ? '正确' : '错误'}的是${shared.end}`,
    answers: [short(chosen[0])],
    options,
    note: facts.map(([, { isTrue, note }], place) => `${letterOf(place)} ${isTrue ? '正确' : '错误'}${note ? `：${note}` : ''}`).join('\n'),
    instructions: '',
    // Four statements take longer than one.
    seconds: cards[0].seconds * 2,
  };
}

/**
 * A new problem of a quiz with four choices, as in the real exam, or null when the quiz has no
 * three good wrong ones. Exactly one choice is right, and no two of them mean the same.
 */
export function makeChoiceProblem(id: string, random = Math.random): GeneratedCard | null {
  const generator = generatorOf(id);
  if (!generator) return null;
  const dice = new Dice(random);
  const quiz = quizOf(id, dice);
  if (quiz.kind === 'word' && quiz.answers.length <= 2 && quiz.answers.includes('是')) return statementCard(id, quiz, random);
  const problem = generator.make(dice);
  const card = cardOfProblem(id, problem);
  const isWord = quiz.kind === 'word';
  const shown = (answer: string) => (isWord ? answer : math(answer));
  const right = plain(card.answers[0]);
  const all = card.answers.map(plain);
  const wrong: string[] = [];
  const isNew = (latex: string) => !/NaN|Infinity|\{0\}/.test(latex) && ![...all, ...wrong].some((other) => isSame(quiz.kind, latex, other));
  const add = (found: string[]) => found.forEach((latex) => wrong.length < FOUND && isNew(latex) && wrong.push(latex));
  add((problem.wrong ?? []).map(String));
  if (wrong.length < WRONG) add(wrongAnswers(quiz, card, right, dice));
  if (wrong.length < WRONG) return null;
  const chosen = [right, wrong[0], ...dice.shuffled(wrong.slice(1)).slice(0, WRONG - 1)];
  // The comparison of a choice needs no check.
  const rest: GeneratedCard = { ...card, check: undefined };
  return { ...rest, answers: [shown(right)], options: inOrder(chosen, dice).map(shown), instructions: askFor(generator.ask, card.question) };
}
