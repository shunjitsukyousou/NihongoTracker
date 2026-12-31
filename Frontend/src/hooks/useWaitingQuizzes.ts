import { useQuizReviews } from '../quiz/useQuizReviews';
import { useStudyScope } from '../store/studyScope';
import { isLanguageChannel } from '../utils/quizChannel';

/** The quizzes to review today of the side that Home shows, and the channel with the most of them. */
export function useWaitingQuizzes() {
  const scope = useStudyScope();
  const { due } = useQuizReviews();
  const counts = new Map<string, number>();
  for (const { channel } of due) {
    if (scope === 'both' || isLanguageChannel(channel) === (scope === 'languages')) counts.set(channel, (counts.get(channel) ?? 0) + 1);
  }
  const [channel] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [];
  return { count: [...counts.values()].reduce((sum, count) => sum + count, 0), channel };
}
