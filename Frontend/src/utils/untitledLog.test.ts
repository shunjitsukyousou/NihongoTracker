import { expect, it } from 'vitest';
import { hasNoTitleYet } from './untitledLog';

it('asks for a title only for the types that can have one', () => {
  expect(hasNoTitleYet({ type: 'vn', mediaId: undefined } as never)).toBe(true);
  expect(hasNoTitleYet({ type: 'video', mediaId: '' } as never)).toBe(true);
  expect(hasNoTitleYet({ type: 'vn', mediaId: 'v1' } as never)).toBe(false);
  expect(['audio', 'anki', 'other', 'reading'].some((type) => hasNoTitleYet({ type } as never))).toBe(false);
});
