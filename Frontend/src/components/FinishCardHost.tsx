import { lazy, Suspense } from 'react';
import { useFinishCardStore } from '../store/finishCard';
import { useLogCelebrationStore } from '../store/logCelebration';

const FinishCard = lazy(() => import('./title/FinishCard'));

/** Shows the card of a finished title. After a log, it waits for the end of the celebration. */
export default function FinishCardHost() {
  const title = useFinishCardStore((state) => state.waiting[0]);
  const drop = useFinishCardStore((state) => state.drop);
  const isCelebrating = useLogCelebrationStore((state) => state.pending !== null);
  if (!title || isCelebrating) return null;
  return (
    <Suspense fallback={null}>
      <FinishCard key={`${title.type}:${title.contentId}:${title.language ?? ''}`} title={title} onClose={() => drop(title.contentId)} />
    </Suspense>
  );
}
