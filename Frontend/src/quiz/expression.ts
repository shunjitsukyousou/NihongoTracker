/** A formula from the keyboard as a tree, to compare values and to see its form. */
export type Expression =
  | { kind: 'number'; value: number }
  | { kind: 'variable'; name: string }
  | { kind: 'negative'; of: Expression }
  | { kind: 'call'; name: string; of: Expression; base?: Expression }
  | { kind: '+' | '*' | '/' | '^'; left: Expression; right: Expression };

const FUNCTIONS = ['arcsin', 'arccos', 'arctan', 'sqrt', 'cbrt', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'log', 'ln', 'lg'];
const NAMES = ['alpha', 'beta', 'gamma', 'theta', 'omega', 'phi', 'rho'];
const TOKEN = new RegExp(`\\s*(?:(\\d+(?:\\.\\d+)?|\\.\\d+)|(${[...FUNCTIONS, ...NAMES, 'pi'].join('|')})|([a-z])|([-+*/^()_°|]))`, 'iy');

const number = (value: number): Expression => ({ kind: 'number', value });
const DEGREE = number(Math.PI / 180);

function tokensOf(text: string): string[] | null {
  const tokens: string[] = [];
  let at = 0;
  const end = text.trimEnd().length;
  while (at < end) {
    TOKEN.lastIndex = at;
    const match = TOKEN.exec(text);
    if (!match) return null;
    tokens.push(match[2] ? match[2].toLowerCase() : match[0].trim());
    at = TOKEN.lastIndex;
  }
  return tokens;
}

/** Reads a text such as `2x^2 - sqrt(3)/2`, or gives null when it is no formula. */
export function readExpression(text: string): Expression | null {
  const tokens = tokensOf(text);
  if (!tokens?.length) return null;
  let at = 0;
  let bars = 0;
  const fail = (): never => {
    throw new SyntaxError(text);
  };
  const take = (wanted: string) => {
    if (tokens[at] !== wanted) fail();
    at += 1;
  };
  const isFunction = (token: string | undefined) => token !== undefined && FUNCTIONS.includes(token);
  /** Whether the next token starts a factor without a sign before it, as the x in 2x. */
  const startsFactor = () => {
    const token = tokens[at];
    // Two numbers beside each other are no product, so "1 1/2" is not a half.
    if (/^[\d.]/.test(token ?? '') && /^[\d.]/.test(tokens[at - 1] ?? '')) return false;
    return token !== undefined && (/^[\da-z(.]/i.test(token) || (token === '|' && !bars));
  };

  const sum = (): Expression => {
    let left = product();
    while (tokens[at] === '+' || tokens[at] === '-') {
      const isMinus = tokens[at] === '-';
      at += 1;
      const right = product();
      left = { kind: '+', left, right: isMinus ? { kind: 'negative', of: right } : right };
    }
    return left;
  };
  const product = (): Expression => {
    let left = signed();
    for (;;) {
      if (tokens[at] === '*' || tokens[at] === '/') {
        const kind = tokens[at] as '*' | '/';
        at += 1;
        left = { kind, left, right: signed() };
      } else if (startsFactor()) left = { kind: '*', left, right: power() };
      else return left;
    }
  };
  const signed = (): Expression => {
    if (tokens[at] === '+') {
      at += 1;
      return signed();
    }
    if (tokens[at] !== '-') return power();
    at += 1;
    return { kind: 'negative', of: signed() };
  };
  const power = (): Expression => {
    let base = atom();
    if (tokens[at] === '°') {
      at += 1;
      base = { kind: '*', left: base, right: DEGREE };
    }
    if (tokens[at] !== '^') return base;
    at += 1;
    return { kind: '^', left: base, right: signed() };
  };
  const call = (name: string): Expression => {
    let base: Expression | undefined;
    let exponent: Expression | undefined;
    if (name === 'log' && tokens[at] === '_') {
      at += 1;
      base = atom();
    }
    // As in sin^2(x).
    if (tokens[at] === '^') {
      at += 1;
      exponent = tokens[at] === '-' ? signed() : atom();
    }
    let of: Expression;
    if (tokens[at] === '(' || name === 'sqrt' || name === 'cbrt') of = atom();
    else {
      of = signed();
      // Without brackets, sin 2x is the sine of 2x.
      while (startsFactor() && !isFunction(tokens[at]) && tokens[at] !== '(') of = { kind: '*', left: of, right: power() };
    }
    const value: Expression = { kind: 'call', name, of, base };
    return exponent ? { kind: '^', left: value, right: exponent } : value;
  };
  const atom = (): Expression => {
    const token = tokens[at];
    if (token === undefined) return fail();
    at += 1;
    if (/^[\d.]/.test(token)) return number(Number(token));
    if (token === '(') {
      const outer = bars;
      bars = 0;
      const inner = sum();
      take(')');
      bars = outer;
      return inner;
    }
    if (token === '|') {
      bars += 1;
      const inner = sum();
      take('|');
      bars -= 1;
      return { kind: 'call', name: 'abs', of: inner };
    }
    if (isFunction(token)) return call(token);
    if (token === 'pi') return number(Math.PI);
    if (token === 'e') return number(Math.E);
    return /^[a-z]+$/i.test(token) ? { kind: 'variable', name: token } : fail();
  };

  try {
    const read = sum();
    return at === tokens.length ? read : null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

export type Values = (name: string) => number;

function callValue(name: string, value: number, base: number) {
  if (name === 'sqrt') return Math.sqrt(value);
  if (name === 'cbrt') return Math.cbrt(value);
  if (name === 'abs') return Math.abs(value);
  if (name === 'sin') return Math.sin(value);
  if (name === 'cos') return Math.cos(value);
  if (name === 'tan') return Math.tan(value);
  if (name === 'sec') return 1 / Math.cos(value);
  if (name === 'csc') return 1 / Math.sin(value);
  if (name === 'cot') return Math.cos(value) / Math.sin(value);
  if (name === 'arcsin') return Math.asin(value);
  if (name === 'arccos') return Math.acos(value);
  if (name === 'arctan') return Math.atan(value);
  // Without this, one over the logarithm of 0 would have a value.
  if (value <= 0) return NaN;
  if (name === 'ln') return Math.log(value);
  return Math.log(value) / Math.log(base);
}

export function valueOf(expression: Expression, values: Values): number {
  switch (expression.kind) {
    case 'number': return expression.value;
    case 'variable': return values(expression.name);
    case 'negative': return -valueOf(expression.of, values);
    case 'call':
      return callValue(expression.name, valueOf(expression.of, values), expression.base ? valueOf(expression.base, values) : 10);
    default: {
      const left = valueOf(expression.left, values);
      const right = valueOf(expression.right, values);
      if (expression.kind === '+') return left + right;
      if (expression.kind === '*') return left * right;
      if (expression.kind === '/') return left / right;
      // A cube root of a negative number has a value, and a computer gives none for the power 1/3.
      if (left < 0 && Math.abs(1 / right - 3) < 1e-9) return Math.cbrt(left);
      return left ** right;
    }
  }
}

export function variablesOf(expression: Expression): string[] {
  if (expression.kind === 'number') return [];
  if (expression.kind === 'variable') return [expression.name];
  if (expression.kind === 'negative' || expression.kind === 'call') return variablesOf(expression.of);
  return [...variablesOf(expression.left), ...variablesOf(expression.right)];
}

/** Whether no product or power has a sum in it, as in x^2+5x+6. */
export function isExpanded(expression: Expression): boolean {
  if (expression.kind === 'number' || expression.kind === 'variable') return true;
  if (expression.kind === 'negative') return expression.of.kind !== '+' && isExpanded(expression.of);
  if (expression.kind === 'call') return true;
  const { kind, left, right } = expression;
  if (kind === '*' && (left.kind === '+' || right.kind === '+')) return false;
  if (kind === '^' && left.kind === '+') return false;
  return isExpanded(left) && isExpanded(right);
}

/** The number of terms of a sum: 3 for x^2+5x+6. */
export function termCount(expression: Expression): number {
  if (expression.kind === 'negative') return termCount(expression.of);
  return expression.kind === '+' ? termCount(expression.left) + termCount(expression.right) : 1;
}

/** The number of factors with a variable: 3 for 2x(x+1)^2 minus the number 2. A sum is one factor. */
export function factorCount(expression: Expression): number {
  if (expression.kind === 'negative') return factorCount(expression.of);
  if (expression.kind === '*') return factorCount(expression.left) + factorCount(expression.right);
  if (expression.kind === '/') return factorCount(expression.left);
  if (expression.kind === '^' && expression.right.kind === 'number') return factorCount(expression.left) * expression.right.value;
  return variablesOf(expression).length ? 1 : 0;
}
