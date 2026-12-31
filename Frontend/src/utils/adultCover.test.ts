import { describe, expect, it } from 'vitest';
import { hasAdultCover } from './adultCover';

describe('hasAdultCover', () => {
  it('reads the mark of the cover for a VN', () => {
    expect(hasAdultCover({ type: 'vn', isAdult: true, isAdultImage: false })).toBe(false);
    expect(hasAdultCover({ type: 'vn', isAdult: false, isAdultImage: true })).toBe(true);
    expect(hasAdultCover({ type: 'vn', isAdult: true })).toBe(false);
  });

  it('reads the mark of the work for the other types', () => {
    expect(hasAdultCover({ type: 'manga', isAdult: true, isAdultImage: false })).toBe(true);
    expect(hasAdultCover({ type: 'manga', isAdult: false, isAdultImage: true })).toBe(false);
  });

  it('takes the type from outside the title', () => {
    expect(hasAdultCover({ isAdult: true, isAdultImage: false }, 'vn')).toBe(false);
    expect(hasAdultCover({ isAdult: true }, 'anime')).toBe(true);
  });

  it('has no mark without a title', () => {
    expect(hasAdultCover(null)).toBe(false);
    expect(hasAdultCover(undefined, 'vn')).toBe(false);
  });
});
