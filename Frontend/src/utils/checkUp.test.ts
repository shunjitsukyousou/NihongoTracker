import { expect, test } from 'vitest';
import { checkAnki, checkBackup, checkBackupCopy, checkCovers, checkKnownWords, checkPhone, checkReleases, checkSource, checkSync } from './checkUp';

const same = (text: string) => text;
const sync = { connected: true, repository: 'me/data', lastSyncAt: 'today', lastError: null, pending: 0, syncing: false };
const autoLog = { isOn: true, at: '', problem: null };
const deck = { _id: 'a', name: 'Core', language: 'ja', loggedUntil: 0, createdAt: '', found: true, pending: null };

test('a failed backup says when the last good one was', () => {
  expect(checkBackup({ problem: null, newest: '2026-12-20' }, same)).toEqual({ state: 'ok', text: 'The newest one is from 2026-12-20.' });
  expect(checkBackup({ problem: 'Backup failed: no space', newest: '2026-12-20' }, same)).toMatchObject({
    state: 'problem', text: 'Backup failed: no space. The newest one is from 2026-12-20.',
  });
  expect(checkBackup({ problem: null, newest: null }, same).state).toBe('ok');
});

test('a failed copy of the backup is a problem of its own', () => {
  expect(checkBackupCopy(null, same).state).toBe('off');
  const copy = { folder: 'E:\\Backup', newest: '2026-12-20', problem: null };
  expect(checkBackupCopy(copy, same)).toEqual({ state: 'ok', text: 'The newest copy is from 2026-12-20.' });
  expect(checkBackupCopy({ ...copy, newest: null }, same)).toEqual({ state: 'ok', text: 'There is no copy yet.' });
  expect(checkBackupCopy({ ...copy, problem: 'The folder is not there' }, same)).toMatchObject({
    state: 'problem', text: 'The folder is not there. The newest copy is from 2026-12-20.',
  });
});

test('says how far the estimates of known words are', () => {
  const report = { isOn: true, words: 1200, readAt: 'today', titles: 1, waiting: 0 };
  expect(checkKnownWords({ ...report, isOn: false }, same).state).toBe('off');
  expect(checkKnownWords({ ...report, readAt: null }, same).text).toBe('The app reads the words when Anki is open.');
  expect(checkKnownWords(report, same).text).toBe('1200 known words from Anki, last read today. 1 title has an estimate.');
  expect(checkKnownWords({ ...report, waiting: 3 }, same).text).toContain('The app still reads 3 from Jiten, slowly.');
});

test('says how many releases are still to come', () => {
  expect(checkReleases({ watched: 0, waiting: 0, checkedAt: null }, same).state).toBe('off');
  expect(checkReleases({ watched: 4, waiting: 0, checkedAt: null }, same).state).toBe('ok');
  expect(checkReleases({ watched: 4, waiting: 1, checkedAt: 'today' }, same).text).toBe('1 sequel or season is not out yet. Last check: today.');
});

test('counts the covers on the computer', () => {
  expect(checkCovers({ wanted: 0, kept: 0 }).text).toBe('No title has a cover from the internet yet.');
  expect(checkCovers({ wanted: 9, kept: 4 }).text).toBe('4 of 9 covers are on this computer. The app loads the others slowly.');
  expect(checkCovers({ wanted: 1, kept: 1 })).toEqual({ state: 'ok', text: '1 of 1 cover is on this computer.' });
});

test('a part that the owner does not use is off, not broken', () => {
  expect(checkSync({ ...sync, connected: false }, same).state).toBe('off');
  expect(checkPhone({ enabled: false, problem: null, fixedAddress: null, addresses: [], hasCode: false, phones: [] }).state).toBe('off');
  expect(checkAnki({ connected: false, error: null, ankiDecks: [], decks: [], autoLog }).state).toBe('off');
  expect(checkSource({ name: 'IGDB', state: 'off', problem: null })).toEqual({ state: 'off', text: 'It has no key, so Jiten finds the games.' });
});

test('says what does not work', () => {
  expect(checkSync({ ...sync, pending: 2 }, same).text).toBe('Last sync: today. 2 changes wait for the next one.');
  expect(checkSync({ ...sync, lastError: 'GitHub refused the token' }, same).state).toBe('problem');
  expect(checkPhone({ enabled: false, problem: 'Port 3001 is not free', fixedAddress: null, addresses: [], hasCode: false, phones: [] }).state).toBe('problem');
  expect(checkAnki({ connected: false, error: null, ankiDecks: [], decks: [deck], autoLog }).state).toBe('off');
  expect(checkAnki({ connected: true, error: null, ankiDecks: [], decks: [{ ...deck, found: false }], autoLog }).text).toContain('Core');
  const failed = { ...autoLog, problem: { part: 'sync' as const, text: 'no connection' } };
  expect(checkAnki({ connected: true, error: null, ankiDecks: [], decks: [deck], autoLog: failed }).text).toContain('no connection');
  expect(checkAnki({ connected: true, error: null, ankiDecks: [], decks: [deck], autoLog: { ...failed, isOn: false } }).state).toBe('ok');
  expect(checkSource({ name: 'IGDB', state: 'failed', problem: 'status 401' }).help).toContain('key');
  expect(checkSource({ name: 'VNDB', state: 'failed', problem: 'status 403' }).help).not.toContain('key');
});
