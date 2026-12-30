import type { QuizCard } from '../api/quizApi';
import { comparableMath, hasMath, keyboardForm } from '../utils/mathText';
import { withoutBold } from './cardText';
import { passes, raised, timesTen, withoutName } from './checks';

/** How the answers of a channel are compared. The value is the code of a language, or "stem". */
export type AnswerRule = string;

const LATIN = /^[a-z]/i;
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;

const SYLLABLES: Record<string, string> = {
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ', kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご', gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ',
  sya: 'しゃ', syu: 'しゅ', syo: 'しょ', sha: 'しゃ', shu: 'しゅ', she: 'しぇ', sho: 'しょ',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  ja: 'じゃ', ju: 'じゅ', je: 'じぇ', jo: 'じょ', zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
  ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と',
  tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ', cha: 'ちゃ', chu: 'ちゅ', che: 'ちぇ', cho: 'ちょ',
  da: 'だ', di: 'ぢ', du: 'づ', dzu: 'づ', de: 'で', do: 'ど', dya: 'ぢゃ', dyu: 'ぢゅ', dyo: 'ぢょ',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の', nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ', hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ', bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ', pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も', mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ', rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  wa: 'わ', wi: 'うぃ', we: 'うぇ', wo: 'を',
  va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
  thi: 'てぃ', dhi: 'でぃ',
};

const katakanaToHiragana = (text: string) =>
  text.replace(/[ァ-ヶ]/g, (letter) => String.fromCharCode(letter.charCodeAt(0) - 0x60));

/** Reads romaji as hiragana. Letters that are no syllable stay. */
export function romajiToKana(text: string): string {
  let kana = '';
  let at = 0;
  while (at < text.length) {
    const letter = text[at];
    const next = text[at + 1] ?? '';
    const syllable = [3, 2, 1].map((length) => text.slice(at, at + length)).find((part) => part in SYLLABLES);
    if (syllable) {
      kana += SYLLABLES[syllable];
      at += syllable.length;
    } else if (letter === 'n') {
      kana += 'ん';
      // An input method needs "nn" at the end of a word, and "n'" before a vowel. In "onna", the
      // second n belongs to the next syllable.
      const isDouble = next === 'n' && !/[aiueoy]/.test(text[at + 2] ?? '');
      at += next === "'" || isDouble ? 2 : 1;
    } else if (letter === 'm' && /[bmp]/.test(next)) {
      kana += 'ん';
      at += 1;
    } else if (/[a-z]/.test(letter) && (letter === next || (letter === 't' && next === 'c'))) {
      kana += 'っ';
      at += 1;
    } else {
      kana += letter === '-' ? 'ー' : letter;
      at += 1;
    }
  }
  return kana;
}

/** Whole letters without spaces. */
const plain = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

function japanese(typed: string, answer: string) {
  const reading = plain(answer);
  // Romaji is only a way to type kana, so it does not change how a word such as "station" is read.
  if (!KANA.test(reading)) return plain(typed) === reading;
  return romajiToKana(katakanaToHiragana(plain(typed))) === katakanaToHiragana(reading);
}

const TONES: Record<string, string> = { '\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4' };

/** The letters and the tones of pinyin. So `dìtiě` and `di4tie3` are equal. The neutral tone is left out. */
function pinyin(text: string) {
  let letters = '';
  let tones = '';
  const parts = plain(text).replace(/u:|v/g, 'ü').replace(/['’-]/g, '').normalize('NFD');
  for (const part of parts) {
    if (part in TONES) tones += TONES[part];
    else if (/[1-4]/.test(part)) tones += part;
    else if (!/[05]/.test(part)) letters += part;
  }
  return `${letters} ${tones}`;
}

function chinese(typed: string, answer: string) {
  if (!LATIN.test(answer.trim().normalize('NFD'))) return plain(typed) === plain(answer);
  return pinyin(typed) === pinyin(answer);
}

/** One form for the signs that a keyboard does not have. */
const formula = (text: string) =>
  timesTen(raised(text).normalize('NFKC'))
    .replace(/\s+/g, '')
    .replace(/(?<=\d)度/g, '°')
    .replace(/[−–]/g, '-')
    .replace(/[×·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi');

const NUMBER = String.raw`(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?`;
const FRACTION = new RegExp(`^([-+]?${NUMBER})(?:/(${NUMBER}))?$`, 'i');

/** The value of "1 1/2", which is no fraction of 11. NaN means that it is not written as one number. */
function mixedValue(text: string): number | null {
  const [, sign, whole, ...rest] = /^([-+]?)\s*(\d+)(?:\s+(\d+)\/(\d+)|\s*\((\d+)\)\/\((\d+)\))$/.exec(keyboardForm(text.normalize('NFKC')).trim()) ?? [];
  if (!whole) return null;
  const [top, bottom] = rest.filter(Boolean).map(Number);
  return top < bottom ? (Number(whole) + top / bottom) * (sign === '-' ? -1 : 1) : NaN;
}

/** The value of a number, a fraction, or a percentage, or null for other text. */
function valueOf(text: string): number | null {
  if (text.endsWith('%')) {
    const percent = valueOf(text.slice(0, -1));
    return percent === null ? null : percent / 100;
  }
  const parts = FRACTION.exec(text.replace(/^([-+]?\d{1,3})((?:,\d{3})+)(?=\.|$)/, (all) => all.replace(/,/g, '')));
  if (!parts) return null;
  const value = Number(parts[1]) / Number(parts[2] ?? 1);
  return Number.isFinite(value) ? value : null;
}

/** The letter case matters in short answers, because `Pa` and `pA` or `Co` and `CO` are not the same. */
const SYMBOL_LENGTH = 3;

function stem(typed: string, answer: string) {
  // The owner types a formula without LaTeX, as sqrt(3)/2.
  const isMath = hasMath(answer) || hasMath(typed);
  const read = (text: string) => (isMath ? comparableMath(formula(comparableMath(text))) : formula(text));
  const [a, b] = [read(typed), read(answer)];
  const [left, right] = [mixedValue(typed) ?? valueOf(a), mixedValue(answer) ?? valueOf(b)];
  if (left !== null && right !== null) return Math.abs(left - right) <= Math.abs(right) * 1e-9;
  return b.length <= SYMBOL_LENGTH ? a === b : a.toLowerCase() === b.toLowerCase();
}

function isEqual(typed: string, answer: string, rule: AnswerRule) {
  if (rule === 'ja') return japanese(typed, answer);
  if (rule === 'zh') return chinese(typed, answer);
  if (rule === 'stem') return stem(typed, answer);
  return plain(typed) === plain(answer);
}

export const isRight = (typed: string, answers: string[], rule: AnswerRule) =>
  answers.some((answer) => isEqual(typed, answer, rule));

export const letterOf = (place: number) => String.fromCharCode(65 + place);

/**
 * The place of the choice that the owner typed, or null. The text of a choice comes before its
 * letter and its number, because a choice can be a number itself.
 */
export function chosenOption(typed: string, options: string[], rule: AnswerRule): number | null {
  const texts = options.map(withoutBold);
  const find = (isChosen: (text: string, place: number) => boolean) => {
    const place = texts.findIndex(isChosen);
    return place < 0 ? null : place;
  };
  const word = plain(typed);
  const sign = word.replace(/[.)]$/, '');
  return (
    find((text) => plain(text) === word) ??
    find((_, place) => sign === letterOf(place).toLowerCase() || sign === `${place + 1}`) ??
    find((text) => isEqual(typed, text, rule))
  );
}

/** A choice with its letter, because a note names the choices by their letters. */
export function withLetter(text: string, options: string[] | undefined): string {
  const place = options?.indexOf(text) ?? -1;
  return place < 0 ? text : `${letterOf(place)}. ${text}`;
}

/** Whether an answer to a card is right. A generated problem can take each equal form. */
export function isCardRight(typed: string, { answers, options, check, generated }: QuizCard, rule: AnswerRule) {
  if (options) {
    const place = chosenOption(typed, options, rule);
    return place !== null && answers.includes(options[place]);
  }
  if (check) return answers.some((answer) => passes(check, typed, answer));
  if (isRight(typed, answers, rule)) return true;
  // The names of points and the words of a generated quiz have the same meaning in small letters.
  return generated === true && isRight(withoutName(typed.normalize('NFKC')).toLowerCase(), answers.map((answer) => answer.toLowerCase()), rule);
}
