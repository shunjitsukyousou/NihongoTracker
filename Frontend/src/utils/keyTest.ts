import type { KeyService, KeyTest } from '../api/settingsFileApi';

const REFUSED = /status (400|401|403)\b/;

/** The answer to a test of a key, for the owner. */
export function keyTestText(service: KeyService, { state, problem }: KeyTest): string {
  if (state === 'ok') return 'It works.';
  if (state === 'off') return service === 'igdb' ? 'Enter the client ID and the secret first.' : 'Enter a key first.';
  if (service === 'anki') {
    return problem?.includes('key')
      ? 'Anki refused the key.'
      : 'Anki did not answer. Open Anki with the AnkiConnect add-on.';
  }
  if (REFUSED.test(problem ?? '')) return 'The service refused the key.';
  return `The service did not answer${problem ? `: ${problem}` : ''}. Try again later.`;
}
