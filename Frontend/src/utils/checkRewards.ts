import { checkRewardsFn } from '../api/rewardsApi';
import { useRewardRevealStore } from '../store/rewardReveal';
import { rewardCard } from './rewards';

/** Several logs in a row ask only once, and the animation of a STEM log starts first. */
const PAUSE = 1000;

let waiting: ReturnType<typeof setTimeout> | undefined;

/** Asks the server for new records and shows them. Call it after each save that can make one. */
export function checkRewards() {
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    checkRewardsFn().then(
      (rewards) => useRewardRevealStore.getState().add(rewards.map(rewardCard)),
      // The save worked, so an error of the celebration is no problem for the owner.
      () => {}
    );
  }, PAUSE);
}
