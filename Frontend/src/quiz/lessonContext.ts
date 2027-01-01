import { createContext, useContext } from 'react';

export interface LessonAccess {
  /** Whether some quizzes have a lesson. */
  has: (deckIds: string[]) => boolean;
  open: (deckIds: string[]) => void;
}

export const LessonContext = createContext<LessonAccess>({ has: () => false, open: () => undefined });

export const useLessons = () => useContext(LessonContext);
