import { lazy, Suspense, useEffect } from 'react';
import { useFinishCardStore } from '../../store/finishCard';
import { useRewardRevealStore } from '../../store/rewardReveal';
import { useUserDataStore } from '../../store/userData';
import { checkRewards } from '../../utils/checkRewards';

const RewardRevealModal = lazy(() => import('./RewardRevealModal'));

/**
 * The one place that shows the reveal animation. The order after a log is: the XP and the levels, the
 * card of a finished title, and then these cards.
 */
export default function RewardRevealHost() {
  const { queue, suspended, close } = useRewardRevealStore();
  const hasFinishCard = useFinishCardStore((state) => state.waiting.length > 0);
  // The user object changes with each XP change, so only the name starts a check.
  const username = useUserDataStore((state) => state.user?.username);

  // A log can come from a phone, from the sync, or from another program.
  useEffect(() => {
    if (username) checkRewards();
  }, [username]);

  if (suspended || hasFinishCard || queue.length === 0) return null;
  return (
    <Suspense fallback={null}>
      <RewardRevealModal cards={queue} onClose={close} />
    </Suspense>
  );
}
