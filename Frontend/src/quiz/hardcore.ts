import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useQuizStore } from './store';

/** Whether a quiz gives one try for each question, on this device. A command can ask for it too, and a test always does it. */
export const useHardcore = create<{ isHardcore: boolean }>()(persist((): { isHardcore: boolean } => ({ isHardcore: false }), { name: 'quizHardcore' }));

/** Also changes the quiz that runs, and its repeat with `!again`. */
export function setHardcore(isHardcore: boolean) {
  useHardcore.setState({ isHardcore });
  useQuizStore.setState(({ run, lastStarts }) => {
    if (!run) return {};
    const last = lastStarts[run.channel];
    return { run: { ...run, isHardcore }, ...(last && { lastStarts: { ...lastStarts, [run.channel]: { ...last, isHardcore } } }) };
  });
}
