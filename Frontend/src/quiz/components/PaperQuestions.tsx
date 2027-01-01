import { useState } from 'react';
import { BookOpen, Play } from 'lucide-react';
import Button from '../../components/ui/Button';
import { quizLang } from '../language';
import type { AnswerRule } from '../answers';
import type { DeckIndex } from '../deckTree';
import { useLessons } from '../lessonContext';
import { answerText, quizzesFor, type PlacedQuestion } from '../papers';
import CardText from './CardText';
import Choices from './Choices';

interface TypeButtonsProps {
  lesson: string;
  index: DeckIndex;
  onPractice: (name: string) => void;
}

/** What the app has for the type of a question: its quizzes and its lesson. */
export function TypeButtons({ lesson, index, onPractice }: TypeButtonsProps) {
  const { openOne } = useLessons();
  const quizzes = quizzesFor(index, lesson);
  if (!quizzes.length) return null;
  return (
    <>
      <Button size="sm" onClick={() => onPractice(quizzes.map(({ deck }) => deck.name).join('+'))}>
        <Play className="h-4 w-4" />
        Practice this
      </Button>
      <Button size="sm" onClick={() => openOne(lesson, quizzes[0].deck._id)}>
        <BookOpen className="h-4 w-4" />
        Lesson
      </Button>
    </>
  );
}

/** A shared text of some questions. */
export function SharedText({ text, lang }: { text: string; lang?: string }) {
  return (
    <details>
      <summary className="cursor-pointer text-sm">Text</summary>
      <div className="pt-2 whitespace-pre-wrap" lang={lang}><CardText text={text} /></div>
    </details>
  );
}

interface PaperQuestionsProps {
  questions: PlacedQuestion[];
  index: DeckIndex;
  rule: AnswerRule;
  /** The questions of one type, which come from different papers. */
  isMixed: boolean;
  onType: (type: string) => void;
  onPractice: (name: string) => void;
}

/** The questions of a real paper, with a button for each solution. */
export default function PaperQuestions({ questions, index, rule, isMixed, onType, onPractice }: PaperQuestionsProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [isAll, setIsAll] = useState(false);
  const lang = (text: string) => quizLang(text, rule);
  return (
    <>
      <Button size="sm" aria-pressed={isAll} onClick={() => setIsAll(!isAll)}>
        {isAll ? 'Hide the solutions' : 'Show all solutions'}
      </Button>
      <ol className="max-w-3xl divide-y divide-base-content/10">
        {questions.map((question) => {
          const { paper, number, text, options, type, lesson, solution, note, sharedText, hasFigure, isOfficial } = question;
          const key = `${paper._id}-${number}`;
          const answer = answerText(question);
          return (
            <li key={key} className="space-y-2 py-4" aria-label={`Question ${number}`}>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-base-content/70">
                <span className="font-semibold tabular-nums">
                  {isMixed && <span lang={lang(paper.title)}>{paper.title}, </span>}
                  {number}
                </span>
                {type && !isMixed && (
                  <button type="button" className="link link-hover text-left" lang={lang(type)} title="All questions of this type" onClick={() => onType(type)}>
                    {type}
                  </button>
                )}
                {hasFigure && <span className="badge badge-sm">Has a picture</span>}
              </p>
              {sharedText && <SharedText text={sharedText} lang={lang(sharedText)} />}
              <p className="text-lg whitespace-pre-wrap" lang={lang(text)}><CardText text={text} /></p>
              {options && <Choices options={options} langOf={lang} isAsked={false} onChoose={() => undefined} />}
              {isAll || open.has(key) ? (
                <div className="space-y-2">
                  <p className="flex flex-wrap items-center gap-x-4">
                    {answer ? (
                      <span className="text-success" lang={lang(answer)}><CardText text={answer} /></span>
                    ) : (
                      <span>The letter of the answer is not known</span>
                    )}
                    {!isOfficial && <span className="badge badge-sm">Not an official solution</span>}
                  </p>
                  {solution && <p className="text-sm whitespace-pre-line text-base-content/70" lang={lang(solution)}><CardText text={solution} /></p>}
                  {note && <p className="text-sm text-warning" lang={lang(note)}><CardText text={note} /></p>}
                  <div className="flex flex-wrap gap-2">
                    <TypeButtons lesson={lesson} index={index} onPractice={onPractice} />
                  </div>
                </div>
              ) : (
                <Button size="sm" onClick={() => setOpen(new Set([...open, key]))}>
                  Show solution
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
