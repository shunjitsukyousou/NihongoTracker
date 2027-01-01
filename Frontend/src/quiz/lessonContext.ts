import { createContext, useContext } from 'react';

export interface LessonAccess {
  /** Whether some quizzes have a lesson. */
  has: (deckIds: string[]) => boolean;
  open: (deckIds: string[]) => void;
  /** Opens one lesson. The quiz gives its example. */
  openOne: (lesson: string, deckId: string) => void;
}

export const LessonContext = createContext<LessonAccess>({ has: () => false, open: () => undefined, openOne: () => undefined });

export const useLessons = () => useContext(LessonContext);
