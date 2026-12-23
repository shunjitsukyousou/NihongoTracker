import type { SectionStatus, StemSection } from './types';

/** The same rule as `chapter_status` in `Stem/src/resources.rs`. */
export function chapterStatus(current: SectionStatus, sections: Pick<StemSection, 'status'>[]): SectionStatus {
  if (sections.every((section) => section.status === 'done')) return 'done';
  const isStarted = current === 'done' || sections.some((section) => section.status !== 'not-started');
  return isStarted ? 'in-progress' : current;
}
