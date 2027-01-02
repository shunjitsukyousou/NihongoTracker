import { beforeEach, expect, test } from 'vitest';
import { useTitleSelection, type CardTitle } from './titleSelection';

const title = (contentId: string): CardTitle => ({ type: 'vn', contentId, title: { contentTitleNative: contentId } });
const keys = () => [...useTitleSelection.getState().titles.keys()];
const { toggle, add, remove, clear, setBusy } = useTitleSelection.getState();

beforeEach(() => {
  setBusy(false);
  clear();
});

test('adds a title, and takes it out again', () => {
  toggle(title('v1'));
  toggle(title('v2'));
  expect(keys()).toEqual(['vn:v1', 'vn:v2']);
  toggle(title('v1'));
  expect(keys()).toEqual(['vn:v2']);
});

test('adds titles once and removes the finished ones', () => {
  toggle(title('v1'));
  add([title('v1'), title('v2'), title('v3')]);
  expect(keys()).toEqual(['vn:v1', 'vn:v2', 'vn:v3']);
  remove(['vn:v1', 'vn:v3']);
  expect(keys()).toEqual(['vn:v2']);
});

test('keeps the choice while a change runs', () => {
  toggle(title('v1'));
  setBusy(true);
  toggle(title('v2'));
  add([title('v3')]);
  expect(keys()).toEqual(['vn:v1']);
});
