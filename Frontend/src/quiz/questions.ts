import { anotherProblem, bankCards, makeProblem, makeProblems, withTitles } from './generators';
import { pickCards, type QuizRun, type RunCard } from './run';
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
