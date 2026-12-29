import type { StemSection } from './types';

/** The sections without other sections below them, which have the exercises. */
export function lowestSections(sections: StemSection[]): StemSection[] {
  const chapters = new Set(sections.map((section) => section.parent));
  return sections.filter((section) => !chapters.has(section._id));
}

/** The topics of an exercise by its section. A topic with a range has only the numbers in it. */
export function topicsOfNumber(section: Pick<StemSection, 'topics' | 'ranges'> | undefined, number: number | null): string[] {
  const topics = section?.topics ?? [];
  const own = topics.filter((topic) => {
    const range = section?.ranges?.[topic];
    return !range || (number !== null && range.from <= number && number <= range.to);
  });
  return own.length ? own : topics;
}
