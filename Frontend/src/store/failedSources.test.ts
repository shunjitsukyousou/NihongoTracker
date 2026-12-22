import { describe, expect, it } from 'vitest';
import { rememberFailedSources, useFailedSources } from './failedSources';

describe('rememberFailedSources', () => {
  it('keeps the names until the next search', () => {
    rememberFailedSources(' zelda ', { 'x-failed-sources': 'IGDB,Jiten' });
    expect(useFailedSources.getState()).toEqual({ search: 'zelda', names: ['IGDB', 'Jiten'] });
    rememberFailedSources('zelda', {});
    expect(useFailedSources.getState().names).toEqual([]);
  });
});
