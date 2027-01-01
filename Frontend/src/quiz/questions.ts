import type { QuizReview } from '../api/quizApi';
import { anotherProblem, bankCards, makeProblem, makeProblems, withTitles } from './generators';
import { isFirstTry, pickCards, type QuizRun, type RunCard } from './run';
import { useQuizStore } from './store';

// Import this file only from the page of the quizzes. The generators are large, and `store.ts` is on each page.

/** The problems of a run of generators without a number. Each quiz has at least one. */
const MIN_PROBLEMS = 10;

/** The questions of a run: the cards of own quizzes and of the app, and new problems of its generators. */
export function pickQuestions(cards: RunCard[], generators: string[], count: number | null, random = Math.random): RunCard[] {
  // Without own cards, exactly the asked number, so that a short mix has each quiz equally often.
  const wanted = count && !cards.length ? count : Math.max(count ?? 0, generators.length, MIN_PROBLEMS);
  const picked = pickCards([...cards, ...makeProblems(generators, wanted, random)], count, random);
  const isMix = new Set([...generators, ...cards.map(({ deckId }) => deckId)]).size > 1;
  return isMix ? withTitles(picked) : picked;
}

/** How a conquest names a question of the app. `Server/src/quiz_conquest.rs` makes the same text. */
const conquestKey = ({ deckId, variant }: RunCard) => `${deckId}:${variant}`;

/** The questions of these quizzes of the app, without the ones that a conquest has already. */
export function openBankCards(banks: string[], done: string[]): RunCard[] {
  const conquered = new Set(done);
  return banks.flatMap((id) => bankCards(id)).filter((card) => !conquered.has(conquestKey(card)));
}

/** The questions of a conquest: the open cards, and one problem of each open generator. */
export function conquestQuestions(cards: RunCard[], generators: string[], count: number | null, random = Math.random): RunCard[] {
  const problems = generators.flatMap((id) => makeProblem(id, random) ?? []);
  return withTitles(pickCards([...cards, ...problems], count, random));
}

/** Asks the kind of the last question once more, after the question on the screen. Null before the first answer. */
export function withAgain(run: QuizRun): QuizRun | null {
  const place = run.answers.length;
  const last = run.cards[place - 1];
  if (!last) return null;
  const asked = run.cards.flatMap(({ deckId, variant }) => (deckId === last.deckId && variant ? [variant] : []));
  const made = last.generated ? anotherProblem(last.deckId, asked) : last;
  const again = made && { ...made, instructions: last.instructions };
  return again ? { ...run, cards: [...run.cards.slice(0, place + 1), again, ...run.cards.slice(place + 1)] } : null;
}

/** Puts one more question of the last kind after the one on the screen. Gives false without an answer before it. */
export function askAgain() {
  const { run } = useQuizStore.getState();
  const longer = run && withAgain(run);
  if (longer) useQuizStore.setState({ run: longer });
  return Boolean(longer);
}

/** The right answers in a row that a missed quiz needs. `PRACTICE` in `Server/src/quiz_reviews.rs` is the same. */
const AFTER_MISS = 3;
/** After this many misses of a quiz, it waits for the next review, so a review always ends. */
const MAX_MISSES = 3;

/** `count` problems of one quiz. A quiz that keeps its questions gives different ones. */
function problemsOf(id: string, count: number, asked: string[], random: () => number): RunCard[] {
  const known = [...asked];
  return Array.from({ length: count }).flatMap(() => {
    const card = anotherProblem(id, known, random);
    if (card?.variant) known.push(card.variant);
    return card ?? [];
  });
}

/**
 * The questions of a review, about `count` of them from the start of `due`. They do not show the title of
 * their quiz, because the owner must see alone what a problem needs.
 */
export function reviewQuestions(due: Pick<QuizReview, 'deckId' | 'questions'>[], count: number | null, random = Math.random): RunCard[] {
  const cards: RunCard[] = [];
  for (const { deckId, questions } of due) {
    if (count !== null && cards.length >= count) break;
    cards.push(...problemsOf(deckId, questions, [], random));
  }
  return pickCards(cards, null, random);
}

/** The questions for new quizzes, one quiz after another, each with the right answers that end its practice. */
export const newQuestions = (ids: string[], random = Math.random): RunCard[] =>
  withTitles(ids.flatMap((id) => problemsOf(id, AFTER_MISS, [], random)));

/** Puts more problems of a missed quiz at the end of a review or of new quizzes, as many as it needs to be learned again. */
export function withMissed(run: QuizRun, random = Math.random): QuizRun {
  const place = run.answers.length;
  const last = run.answers[place - 1];
  if ((run.mode !== 'review' && run.mode !== 'learn') || !last || isFirstTry(last)) return run;
  const ofQuiz = ({ deckId }: { deckId: string }) => deckId === last.deckId;
  if (run.answers.filter((answer) => ofQuiz(answer) && !isFirstTry(answer)).length >= MAX_MISSES) return run;
  const missing = AFTER_MISS - run.cards.slice(place).filter(ofQuiz).length;
  const asked = run.cards.flatMap((card) => (ofQuiz(card) && card.variant ? [card.variant] : []));
  return missing > 0 ? { ...run, cards: [...run.cards, ...problemsOf(last.deckId, missing, asked, random)] } : run;
}
