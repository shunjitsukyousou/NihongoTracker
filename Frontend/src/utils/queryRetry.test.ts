import { AxiosError, type AxiosResponse } from 'axios';
import { expect, it } from 'vitest';
import { shouldRetry } from './queryRetry';

const failed = (status: number) => new AxiosError('', undefined, undefined, undefined, { status } as AxiosResponse);

it('does not ask again for a missing item', () => {
  expect(shouldRetry(0, failed(404))).toBe(false);
});

it('asks three more times after another error or without an answer', () => {
  for (const error of [failed(500), failed(429), new AxiosError('Network Error'), new Error('x')])
    expect([0, 1, 2, 3].map((failures) => shouldRetry(failures, error))).toEqual([true, true, true, false]);
});
