import { expect, test } from 'vitest';
import { checkAnki, checkBackup, checkPhone, checkSource, checkSync } from './checkUp';

const same = (text: string) => text;
const sync = { connected: true, repository: 'me/data', lastSyncAt: 'today', lastError: null, pending: 0, syncing: false };
const deck = { _id: 'a', name: 'Core', language: 'ja', loggedUntil: 0, createdAt: '', found: true, pending: null };

test('a failed backup says when the last good one was', () => {
  expect(checkBackup({ problem: null, newest: '2026-12-20' }, same)).toEqual({ state: 'ok', text: 'The newest one is from 2026-12-20.' });
  expect(checkBackup({ problem: 'Backup failed: no space', newest: '2026-12-20' }, same)).toMatchObject({
    state: 'problem', text: 'Backup failed: no space. The newest one is from 2026-12-20.',
  });
  expect(checkBackup({ problem: null, newest: null }, same).state).toBe('ok');
});

test('a part that the owner does not use is off, not broken', () => {
  expect(checkSync({ ...sync, connected: false }, same).state).toBe('off');
  expect(checkPhone({ enabled: false, problem: null, addresses: [], phones: [] }).state).toBe('off');
  expect(checkAnki({ connected: false, error: null, ankiDecks: [], decks: [] }).state).toBe('off');
  expect(checkSource({ name: 'IGDB', state: 'off', problem: null })).toEqual({ state: 'off', text: 'It has no key, so Jiten finds the games.' });
});

test('says what does not work', () => {
  expect(checkSync({ ...sync, pending: 2 }, same).text).toBe('Last sync: today. 2 changes wait for the next one.');
  expect(checkSync({ ...sync, lastError: 'GitHub refused the token' }, same).state).toBe('problem');
  expect(checkPhone({ enabled: false, problem: 'Port 3001 is not free', addresses: [], phones: [] }).state).toBe('problem');
  expect(checkAnki({ connected: false, error: null, ankiDecks: [], decks: [deck] }).state).toBe('off');
  expect(checkAnki({ connected: true, error: null, ankiDecks: [], decks: [{ ...deck, found: false }] }).text).toContain('Core');
  expect(checkSource({ name: 'IGDB', state: 'failed', problem: 'status 401' }).help).toContain('key');
  expect(checkSource({ name: 'VNDB', state: 'failed', problem: 'status 403' }).help).not.toContain('key');
});
