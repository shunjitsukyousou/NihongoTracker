import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { getApiErrorMessage } from '../utils/apiError';
import { getAchievementName } from '../utils/achievementText';
import { getNotificationLabel } from '../utils/notificationText';
import { catalogText } from './catalog';

const catalog = {
  log: { notFound: 'Log not found', range: 'Use {{min}} to {{max}}' },
  'insights.trend_zero': 'Up {{change}}%.',
  'insights.trend_one': 'Up {{change}}%. 1 achievement.',
  'insights.trend_other': 'Up {{change}}%. {{count}} achievements.',
};

describe('catalogText', () => {
  it('finds nested keys and keys with dots', () => {
    expect(catalogText(catalog, 'log.notFound')).toBe('Log not found');
    expect(catalogText(catalog, 'insights.trend', { change: 5, count: 0 })).toBe('Up 5%.');
    expect(catalogText(catalog, 'insights.trend', { change: 5, count: 1 })).toBe('Up 5%. 1 achievement.');
    expect(catalogText(catalog, 'insights.trend', { change: 5, count: 3 })).toBe('Up 5%. 3 achievements.');
  });

  it('has no text for an unknown key or a group', () => {
    for (const key of ['log', 'log.other', 'toString', 'log.constructor']) {
      expect(catalogText(catalog, key)).toBeUndefined();
    }
  });

  it('keeps a placeholder without a value', () => {
    expect(catalogText(catalog, 'log.range', { min: 1 })).toBe('Use 1 to {{max}}');
  });
});

function failure(status: number, data: unknown) {
  return new AxiosError('technical text', undefined, undefined, undefined, { status, data } as AxiosResponse);
}

describe('getApiErrorMessage', () => {
  it('prefers the text of the code, then the message, then the fallback', () => {
    expect(getApiErrorMessage(failure(404, { code: 'log.notFound', message: 'x' }), 'Fallback')).toBe('Log not found');
    expect(getApiErrorMessage(failure(400, { code: 'new.code', message: 'Server text' }), 'Fallback')).toBe('Server text');
    expect(getApiErrorMessage(failure(400, {}), 'Fallback')).toBe('Fallback');
    expect(getApiErrorMessage(new Error('Own text'), 'Fallback')).toBe('Own text');
    expect(getApiErrorMessage(null, 'Fallback')).toBe('Fallback');
  });

  it('hides the technical text of Axios', () => {
    expect(getApiErrorMessage(failure(500, undefined))).not.toContain('technical');
    expect(getApiErrorMessage(new AxiosError('technical text'))).not.toContain('technical');
  });
});

describe('texts that the server selects', () => {
  it('fills a notification and falls back to the stored text', () => {
    const item = { label: 'Stored', labelKey: 'insights.weeklyTitle' };
    expect(getNotificationLabel({ ...item, meta: { hours: '7', xp: '945' } })).toBe('Your week: 7 h of immersion and 945 XP');
    expect(getNotificationLabel(item)).toBe('Stored');
    expect(getNotificationLabel({ label: 'Stored', labelKey: 'unknown.key' })).toBe('Stored');
  });

  it('names an achievement by its key and keeps the name of an unknown one', () => {
    expect(getAchievementName({ key: 'century_club', name: 'x' })).toBe('Century Club');
    expect(getAchievementName({ key: 'unknown', name: 'From the API' })).toBe('From the API');
    expect(getAchievementName({ key: 'unknown' })).toBe('');
  });
});
