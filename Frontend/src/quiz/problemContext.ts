import { createContext, useContext } from 'react';

/** Asks what is wrong with a question, and gives the text to `save`. */
export type AskProblem = (save: (text: string) => void) => void;

export const ProblemContext = createContext<AskProblem>(() => undefined);

export const useAskProblem = () => useContext(ProblemContext);
