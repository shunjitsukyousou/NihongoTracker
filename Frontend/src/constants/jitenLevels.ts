/** The names and the colors of the difficulty levels of Jiten, from 0 to 5. */
const JITEN_LEVELS = [
  { name: 'Beginner', color: '#4caf50' },
  { name: 'Easy', color: '#8bc34a' },
  { name: 'Moderate', color: '#d3b431' },
  { name: 'Hard', color: '#ff9800' },
  { name: 'Very Hard', color: '#f44336' },
  { name: 'Expert', color: '#e91e63' },
];

/** The level of a deck. Jiten gives a negative number when it does not know the level. */
export const jitenLevel = (difficulty: number | undefined) => JITEN_LEVELS[Math.floor(difficulty ?? -1)] ?? null;
