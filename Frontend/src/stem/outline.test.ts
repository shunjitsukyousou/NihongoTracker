import { describe, expect, it } from 'vitest';
import { groupSections, readOutline, sortByOrder } from './outline';
import type { StemSection } from './types';

describe('readOutline', () => {
  it('puts indented lines in the chapter above', () => {
    expect(readOutline('1 Sets\r\n  1.1 Basics\n\n\t1.2 Maps\n2 Groups')).toEqual([
      { name: '1 Sets', sections: ['1.1 Basics', '1.2 Maps'] },
      { name: '2 Groups', sections: [] },
    ]);
  });

  it('ignores an indent that all lines have', () => {
    expect(readOutline('  One\n    Below\n  Two')).toEqual([
      { name: 'One', sections: ['Below'] },
      { name: 'Two', sections: [] },
    ]);
  });

  it('gives nothing for an empty text', () => {
    expect(readOutline(' \n ')).toEqual([]);
  });
});

describe('order of sections', () => {
  const section = (id: string, parent: string | null = null) => ({ _id: id, parent }) as StemSection;
  const sections = [section('a'), section('a1', 'a'), section('b'), section('new')];

  it('groups by chapter', () => {
    expect(groupSections(sections).map((group) => [group.chapter._id, group.sections.length])).toEqual([
      ['a', 1], ['b', 0], ['new', 0],
    ]);
  });

  it('keeps unknown sections at the end', () => {
    expect(sortByOrder(sections, ['b', 'a', 'a1', 'gone']).map((item) => item._id)).toEqual(['b', 'a', 'a1', 'new']);
  });
});
