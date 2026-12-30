/** A part of a text. The kind says if it is a formula in LaTeX, in the line or on a line of its own. */
export interface TextPart {
  kind: 'text' | 'inline' | 'block';
  text: string;
}

/**
 * The marks of a formula: $...$, $$...$$, and the \(...\) and \[...\] of Anki. A price such as
 * "$5 and $10" is no formula, because no space can stand before the last $ and no digit after it.
 */
const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<!\\)\$(?=[^\s$])((?:\\[\s\S]|[^$\\\n])+?)(?<!\s)\$(?!\d)/g;

const unescaped = (text: string) => text.replace(/\\\$/g, '$');

export function splitMath(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const match of text.matchAll(MATH)) {
    if (match.index > at) parts.push({ kind: 'text', text: unescaped(text.slice(at, match.index)) });
    const block = match[1] ?? match[2];
    parts.push(block === undefined ? { kind: 'inline', text: match[3] ?? match[4] } : { kind: 'block', text: block });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ kind: 'text', text: unescaped(text.slice(at)) });
  return parts;
}

export const hasMath = (text: string) => text.search(MATH) >= 0;

/** The end of the formula that starts at this place, or null. */
export function mathEndAt(text: string, at: number): number | null {
  if (text[at] !== '$' && text[at] !== '\\') return null;
  const mark = new RegExp(MATH.source, 'y');
  mark.lastIndex = at;
  return mark.test(text) ? mark.lastIndex : null;
}

/** Splits a text at a separator that is not in a formula. */
export function splitOutsideMath(text: string, separator: RegExp): string[] {
  const formulas: string[] = [];
  const masked = text.replace(MATH, (formula) => `\uE000${formulas.push(formula) - 1}\uE000`);
  return masked.split(separator).map((part) => part.replace(/\uE000(\d+)\uE000/g, (_, index: string) => formulas[Number(index)]));
}

const GREEK = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi',
  'omicron', 'pi', 'rho', '', 'sigma', 'tau', 'upsilon', 'phi', 'chi', 'psi', 'omega'];

/** What somebody types for a command. A command that is not here stays as its name, such as `sin`. */
const COMMANDS: Record<string, string> = {
  cdot: '*', times: '*', ast: '*', div: '/', pm: '±', mp: '∓', le: '<=', leq: '<=', ge: '>=', geq: '>=', ne: '!=', neq: '!=',
  infty: 'infinity', to: '->', rightarrow: '->', degree: '°', circ: '°', ldots: '...', cdots: '...', dots: '...',
  varepsilon: 'epsilon', varphi: 'phi', vartheta: 'theta',
  left: '', right: '', big: '', Big: '', bigl: '', bigr: '', displaystyle: '', limits: '', quad: '', qquad: '',
  ',': '', ':': '', ';': '', '!': '', ' ': '', '\\': ' ', lbrace: '{', rbrace: '}',
};
/** Commands that change only the look of their text. */
const LOOKS = new Set(['text', 'textbf', 'textit', 'mathrm', 'mathbb', 'mathbf', 'mathit', 'mathsf', 'operatorname', 'boxed', 'ce', 'pu']);

/**
 * Writes LaTeX as somebody types it on a keyboard: `\frac{1}{2}` is `(1)/(2)`. With `isGrouped`, a
 * fraction and a root also have brackets around them, so what stands before them belongs to all of it.
 */
function typedForm(latex: string, isGrouped = false): string {
  const grouped = (text: string) => (isGrouped ? `(${text})` : text);
  let at = 0;
  /** The next group in braces, or the next letter or command. */
  const next = (): string => {
    while (/\s/.test(latex[at] ?? '')) at += 1;
    if (latex[at] === '\\') return command();
    if (latex[at] !== '{') return latex[at++] ?? '';
    const start = (at += 1);
    for (let depth = 1; at < latex.length; at += 1) {
      if (latex[at] === '\\') at += 1;
      else if (latex[at] === '{') depth += 1;
      else if (latex[at] === '}' && !(depth -= 1)) break;
    }
    at += 1;
    return typedForm(latex.slice(start, at - 1), isGrouped);
  };
  const command = (): string => {
    const name = /^\\([a-zA-Z]+|[\s\S])/.exec(latex.slice(at))?.[1] ?? '';
    at += name.length + 1;
    if (/^[dt]?frac$/.test(name)) return grouped(`(${next()})/(${next()})`);
    if (name === 'sqrt') {
      const root = /^\s*\[([^\]]*)\]/.exec(latex.slice(at));
      at += root?.[0].length ?? 0;
      return root ? grouped(`(${next()})^(1/${root[1]})`) : `sqrt(${next()})`;
    }
    if (LOOKS.has(name)) return next();
    if (name === 'left' || name === 'right') {
      // The point is a bracket that does not show.
      if (latex[at] === '.') at += 1;
    }
    return COMMANDS[name] ?? name;
  };
  let text = '';
  while (at < latex.length) {
    const letter = latex[at];
    if (letter === '^' || letter === '_') {
      at += 1;
      const raised = next();
      text += raised === '°' ? raised : `${letter}(${raised})`;
    } else if (letter === '\\' || letter === '{') text += next();
    else {
      text += letter;
      at += 1;
    }
  }
  return text;
}

const ATOM = new RegExp(`^(?:\\d+(?:\\.\\d+)?|[^\\d\\s+\\-*/^=,()]|${GREEK.filter(Boolean).join('|')}|infinity)$`, 'i');

function closingAt(text: string, open: number) {
  for (let at = open, depth = 0; at < text.length; at += 1) {
    if (text[at] === '(') depth += 1;
    else if (text[at] === ')' && !(depth -= 1)) return at;
  }
  return -1;
}

/** Whether brackets change nothing, as in `(2)`, `(ab)/2`, or `x^(2)`. */
function isExtraPair(before: string, inner: string, after: string) {
  // Without the brackets, two numbers would become one.
  if (/\d$/.test(before) && /^[\d.]/.test(inner)) return false;
  if (/^[\d.]/.test(after) && /\d$/.test(inner)) return false;
  if (ATOM.test(inner)) return true;
  if (before.endsWith('^')) return /^-(?:\d+|[a-z])$/i.test(inner) || /^\d*[+-]$/.test(inner);
  if (!before && !after) return true;
  // A product or a quotient at the start of a term.
  if (!/(?:^|[+\-*=(,])$/.test(before) || after.startsWith('^')) return false;
  let depth = 0;
  for (let at = 0; at < inner.length; at += 1) {
    if (inner[at] === '(') depth += 1;
    else if (inner[at] === ')') depth -= 1;
    else if (!depth && /[+\-±=,]/.test(inner[at]) && inner[at - 1] !== '^') return false;
  }
  return inner !== '';
}

function withoutExtraPairs(input: string): string {
  let text = input;
  for (let open = text.indexOf('('); open >= 0; open = text.indexOf('(', open + 1)) {
    const close = closingAt(text, open);
    if (close < 0) continue;
    const [before, inner, after] = [text.slice(0, open), text.slice(open + 1, close), text.slice(close + 1)];
    if (!isExtraPair(before, inner, after)) continue;
    text = `${before}${inner}${after}`;
    // The change can make another pair extra.
    open = -1;
  }
  return text;
}

const lettersOfGreek = (text: string) =>
  text.replace(/[α-ωΑ-Ω]/g, (letter) => {
    const small = letter >= 'α';
    const name = GREEK[letter.charCodeAt(0) - (small ? 0x3b1 : 0x391)] || 'sigma';
    return small ? name : name[0].toUpperCase() + name.slice(1);
  });

/** A formula in LaTeX, or a text from a keyboard, as somebody types it: `sqrt(3)/2`, `x^2`, `<=`. */
export function keyboardForm(text: string, isGrouped = false): string {
  // Somebody who types LaTeX as an answer can leave out the marks.
  const isLatex = text.includes('\\') && !hasMath(text);
  const typed = isLatex ? typedForm(text, isGrouped) : splitMath(text).map((part) => (part.kind === 'text' ? part.text : typedForm(part.text, isGrouped))).join('');
  return lettersOfGreek(typed)
    .replace(/\*\*/g, '^')
    .replace(/√/g, 'sqrt')
    .replace(/\+\/?-(?!$|\))/g, '±')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/→/g, '->')
    .replace(/∞|\binf\b/g, 'infinity');
}

/**
 * One form for a formula in LaTeX and for the same formula from a keyboard. It compares the writing
 * and not the value, because a card can ask for one of two equal forms.
 */
export function comparableMath(text: string): string {
  const plain = keyboardForm(text)
    .replace(/\s+/g, '')
    .replace(/[[{]/g, '(')
    .replace(/[\]}]/g, ')')
    // The spaces are gone now, so a sign such as "+ -" is found too.
    .replace(/\+\/?-(?!$|\))/g, '±')
    .replace(/_/g, '')
    // Only between two numbers does the sign change what the text says.
    .replace(/(?<!\d)\*|\*(?!\d)/g, '');
  return withoutExtraPairs(plain);
}

/** A formula as a short plain text, for a screen reader and to measure it. */
export const plainMath = (text: string) =>
  splitMath(text).map((part) => (part.kind === 'text' ? part.text : withoutExtraPairs(typedForm(part.text).replace(/\s+/g, ' ')))).join('');
