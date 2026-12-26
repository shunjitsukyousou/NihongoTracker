import { expect, it } from 'vitest';
import { keyTestText } from './keyTest';

it('says why a key does not work', () => {
  const failed = (problem: string | null) => ({ state: 'failed' as const, problem });
  expect(keyTestText('youtube', { state: 'ok', problem: null })).toBe('It works.');
  expect(keyTestText('igdb', { state: 'off', problem: null })).toContain('client ID');
  expect(keyTestText('googleBooks', failed('status 400 Bad Request'))).toBe('The service refused the key.');
  expect(keyTestText('googleBooks', failed('status 503 Service Unavailable'))).toContain('did not answer: status 503');
  expect(keyTestText('anki', failed('valid api key must be provided'))).toBe('Anki refused the key.');
  expect(keyTestText('anki', failed('error sending request'))).toContain('Open Anki');
});
