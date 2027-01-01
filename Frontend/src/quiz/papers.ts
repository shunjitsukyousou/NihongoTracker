import type { PaperQuestion, QuizPaper } from '../api/quizApi';
import { letterOf } from './answers';
import type { DeckIndex } from './deckTree';
import { ownLessons } from './lessons';
import type { MockPaper } from './mock';

/** The letters of a question whose choices are only in the copy of the owner. */
export const SHEET = ['A', 'B', 'C', 'D'];

/** More quizzes than this are too many for one practice. */
const MAX_QUIZZES = 5;

/** A paper with its questions. A sealed paper in a list has none. */
export type OpenPaper = QuizPaper & { questions: PaperQuestion[] };

export const isOpen = (paper: QuizPaper): paper is OpenPaper => paper.questions !== undefined;

/** A question of a paper, with its number and its shared text. */
export interface PlacedQuestion extends PaperQuestion {
  paper: OpenPaper;
  number: number;
  sharedText?: string;
}

export const questionsOf = (paper: OpenPaper): PlacedQuestion[] =>
  paper.questions.map((question, place) => ({
    ...question,
    paper,
    number: place + 1,
    sharedText: question.passage === null ? undefined : paper.passages?.[question.passage],
  }));

/** The questions of one type in all open papers, the newest paper first. */
export const questionsOfType = (papers: QuizPaper[], type: string) =>
  papers.filter(isOpen).flatMap(questionsOf).filter((question) => question.type === type);

/** "B. Text" of the right choice, or only its letter. Null when nobody knows the letter. */
export const answerText = ({ answer, options }: PaperQuestion) =>
  answer === null ? null : options ? `${letterOf(answer)}. ${options[answer]}` : letterOf(answer);

/**
 * The exam of a paper. A question without a known letter is left out, because nothing can check it. The ID of
 * the paper is the quiz of its answers, so they count for no quiz, no mistake, and no review.
 */
export const paperExam = (paper: OpenPaper): MockPaper => ({
  minutes: paper.minutes,
  paper: paper._id,
  title: paper.title,
  questions: questionsOf(paper).flatMap(({ text, options, answer, solution, points, number, sharedText }) =>
    answer === null
      ? []
      : {
          card: {
            deckId: paper._id,
            question: text,
            answers: [(options ?? SHEET)[answer]],
            note: solution,
            options: options ?? SHEET,
            ...(sharedText && { passage: sharedText }),
          },
          points,
          number,
          isSheet: !options,
        },
  ),
});

/** The quizzes of the app for a type of question. */
export const quizzesFor = ({ byId }: DeckIndex, lesson: string) =>
  lesson ? [...byId.values()].filter((node) => !node.children.length && ownLessons(node).includes(lesson)).slice(0, MAX_QUIZZES) : [];
