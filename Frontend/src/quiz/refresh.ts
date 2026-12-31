import type { QueryClient } from '@tanstack/react-query';
import { quizKeys } from '../api/quizApi';
import { stemKeys } from '../stem/queryKeys';

/** The answers of the quizzes count for the states of the STEM skills, so these change with them. */
const refresh = (queryClient: QueryClient, ...keys: (readonly unknown[])[]) =>
  Promise.all([...keys, stemKeys.skills, stemKeys.nextSkills].map((queryKey) => queryClient.invalidateQueries({ queryKey })));

/** Call this after a change of the reports. */
export const refreshResults = (queryClient: QueryClient) => refresh(queryClient, quizKeys.results);

/** Call this after a change of the quizzes. */
export const refreshQuizzes = (queryClient: QueryClient) => refresh(queryClient, ['quiz']);
