import axios from 'axios';
import { apiBaseUrl } from '../utils/nativeRuntime';

const PROBE_MS = 3000;
/** How long the app trusts that the computer answers. */
const REACHABLE_MS = 60000;
const AWAY_MS = 20000;

let reachableUntil = 0;
let awayUntil = 0;
let probe: Promise<boolean> | null = null;
let away = false;

export const CONNECTION_EVENT = 'nihongo:connection';

/** Tells if the computer did not answer the last check. */
export const isComputerAway = () => away;

function setAway(next: boolean) {
  if (away === next) return;
  away = next;
  window.dispatchEvent(new Event(CONNECTION_EVENT));
}

/**
 * Checks that a server answers. Any answer counts, also an error.
 * Capacitor ignores the timeout of a request, so this function has its own.
 */
export async function answers(baseURL: string) {
  const request = axios
    .get(baseURL, { validateStatus: () => true })
    .then(() => true)
    .catch(() => false);
  const limit = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(false), PROBE_MS);
  });
  return Promise.race([request, limit]);
}

/** Forgets the last result, for example when the user opens the app again. */
export function forgetConnection() {
  reachableUntil = 0;
  awayUntil = 0;
}

export function confirmConnection() {
  reachableUntil = Date.now() + REACHABLE_MS;
  awayUntil = 0;
  setAway(false);
}

/**
 * The phone can be online but away from the computer.
 * Without this check, each request waits a long time before the app uses saved data.
 */
export async function computerAnswers() {
  const now = Date.now();
  if (now < awayUntil) return false;
  if (now < reachableUntil) return true;
  probe ??= answers(apiBaseUrl())
    .then((found) => {
      if (found) confirmConnection();
      else {
        awayUntil = Date.now() + AWAY_MS;
        setAway(true);
      }
      return found;
    })
    .finally(() => {
      probe = null;
    });
  return probe;
}
