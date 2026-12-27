import { expect, it } from 'vitest';
import type { IMediaDocument } from '../types';
import { tierListText } from './tierList';

const title = (type: IMediaDocument['type'], contentId: string, name: string, score?: number | null): IMediaDocument => ({
  type,
  contentId,
  title: { contentTitleNative: name },
  isAdult: false,
  score,
});

it('writes the scored titles for the import of the tier list app', () => {
  const { text, count } = tierListText([
    title('book', 'olib-OL1W', '猫 [新装版]', 7),
    title('vn', 'v17', 'Ever17', 10),
    title('vn', 'v2', 'No score', null),
    title('light-novel', '9', '狼と香辛料', 9),
    title('vn', 'own-1', '一人旅', 1),
  ]);
  expect(count).toBe(4);
  expect(text).toBe(
    [
      '# My scores',
      '',
      '## Unranked',
      '',
      '- [Ever17](https://vndb.org/v17) - 10',
      '- [狼と香辛料](https://anilist.co/manga/9) - 9',
      '- 猫 \\[新装版\\] - 7',
      '- 一人旅 - 1',
      '',
    ].join('\n')
  );
});
