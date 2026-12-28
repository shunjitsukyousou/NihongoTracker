import { lazy, Suspense, useEffect } from 'react';
import { ILogCelebration } from '../types';

const LogCelebration = lazy(() => import('./LogCelebration'));
import { useLogCelebrationStore } from '../store/logCelebration';
import { useRewardRevealStore } from '../store/rewardReveal';

/**
 * Global mount point for the post-log celebration overlay. Fed by
 * `celebrateLog` from `createLogFn`, so every log entry point (log screen,
 * quick log, playlist batches) triggers it without
 * wiring anything itself.
 *
 * While a celebration is showing, the rewards wait, so the XP and
 * the level come first.
 */
const DEMO: ILogCelebration = {
  xpGained: 245,
  streak: 12,
  levelUp: { from: 14, to: 15 },
  xp: { current: 15320, toCurrentLevel: 15000, toNextLevel: 16800, level: 15 },
};

export default function LogCelebrationHost() {
  const pending = useLogCelebrationStore((state) => state.pending);
  const celebrate = useLogCelebrationStore((state) => state.celebrate);
  const close = useLogCelebrationStore((state) => state.close);

  useEffect(() => {
    if (pending) {
      const { setSuspended } = useRewardRevealStore.getState();
      setSuspended(true);
      return () => setSuspended(false);
    }
  }, [pending]);

  // On-demand preview from the console.
  useEffect(() => {
    window.previewLogCelebration = (overrides?: Partial<ILogCelebration>) =>
      celebrate({ ...DEMO, ...overrides });

    return () => {
      delete window.previewLogCelebration;
    };
  }, [celebrate]);

  if (!pending) return null;

  return <Suspense fallback={null}><LogCelebration celebration={pending} onClose={close} /></Suspense>;
}
