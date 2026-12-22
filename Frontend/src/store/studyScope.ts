import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type StudyScope = 'languages' | 'stem' | 'both';

/** The side of the app that Home and the log lists show. It belongs to this device. */
export const useStudyScopeStore = create<{ scope: StudyScope; setScope: (scope: StudyScope) => void }>()(
  persist((set) => ({ scope: 'both', setScope: (scope) => set({ scope }) }), { name: 'studyScope' }),
);

export const useStudyScope = () => useStudyScopeStore((state) => state.scope);
