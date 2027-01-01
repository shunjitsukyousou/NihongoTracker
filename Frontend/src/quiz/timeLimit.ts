import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { withTimeLimit } from './run';
import { useQuizStore } from './store';

/** Whether the questions have a time limit, on this device. Tests and mock exams always have one. */
export const useTimeLimit = create<{ hasLimit: boolean }>()(persist((): { hasLimit: boolean } => ({ hasLimit: true }), { name: 'quizTimeLimit' }));

/** Also changes the quiz that runs. */
export function setTimeLimit(hasLimit: boolean, now = Date.now()) {
  useTimeLimit.setState({ hasLimit });
  useQuizStore.setState(({ run }) => (run ? { run: withTimeLimit(run, hasLimit, now) } : {}));
}
