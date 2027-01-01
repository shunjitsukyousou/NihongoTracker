import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { QuizReportInput } from '../api/quizApi';
import { mockReport, type MockRun } from './mock';

interface MockState {
  run: MockRun | null;
  /** An exam that is handed in and not saved yet. Its ID is the key of the save. */
  handedIn: { id: string; report: QuizReportInput } | null;
}

/** One exam at a time. It is in localStorage, so it also survives a restart of the app. */
export const useMockStore = create<MockState>()(
  persist((): MockState => ({ run: null, handedIn: null }), {
    name: 'mockExam',
    merge: (saved, empty) => {
      const { run = null, handedIn = null } = (saved ?? {}) as Partial<MockState>;
      // The time while the page was closed belongs to no question.
      return { ...empty, run: run && { ...run, since: null }, handedIn };
    },
  }),
);

/** Whether the next exam of Math or Physics has the choices A to D, on this device. */
export const useMockChoices = create<{ hasChoices: boolean }>()(persist((): { hasChoices: boolean } => ({ hasChoices: false }), { name: 'mockChoices' }));

export const changeMock = (change: (run: MockRun) => MockRun) =>
  useMockStore.setState(({ run }) => (run ? { run: change(run) } : {}));

export const beginMock = (run: MockRun) => useMockStore.setState({ run });

export const leaveMock = () => useMockStore.setState({ run: null });

/** Ends the exam. Gives false when it has no answer, because there is nothing to save then. */
export function handInMock(id: string, now = Date.now()): boolean {
  const { run } = useMockStore.getState();
  // The end of the time can come while a dialog asks.
  if (run?.id !== id) return true;
  const report = mockReport(run, now);
  useMockStore.setState({ run: null, handedIn: report && { id, report } });
  return report !== null;
}

export const mockSaved = () => useMockStore.setState({ handedIn: null });
