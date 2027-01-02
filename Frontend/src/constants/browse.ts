/** The levels of Browse, in the scale of Jiten. */
export const DIFFICULTIES = {
  beginner: { maxJiten: 2 },
  intermediate: { minJiten: 2, maxJiten: 3 },
  advanced: { minJiten: 3, maxJiten: 4 },
  expert: { minJiten: 4 },
} as const;
export type Difficulty = keyof typeof DIFFICULTIES;

export const LEVEL_LABELS: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  expert: 'Expert',
};
