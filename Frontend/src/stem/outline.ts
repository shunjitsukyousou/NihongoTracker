import type { StemSection } from './types';

export interface OutlineChapter {
  name: string;
  sections: string[];
}

/**
 * Shows how the server reads a table of contents: an indented line is a section of the chapter
 * above it. Keep it equal to `add_sections` in `Stem/src/resources.rs`.
 */
export function readOutline(text: string): OutlineChapter[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const indent = (line: string) => line.length - line.trimStart().length;
  const first = Math.min(...lines.map(indent));
  const chapters: OutlineChapter[] = [];
  for (const line of lines) {
    const chapter = chapters[chapters.length - 1];
    if (chapter && indent(line) > first) chapter.sections.push(line.trim());
    else chapters.push({ name: line.trim(), sections: [] });
  }
  return chapters;
}

export interface SectionGroup {
  chapter: StemSection;
  sections: StemSection[];
}

/** Groups the sections, which the server sends in book order, by chapter. */
export function groupSections(sections: StemSection[]): SectionGroup[] {
  return sections
    .filter((section) => !section.parent)
    .map((chapter) => ({
      chapter,
      sections: sections.filter((section) => section.parent === chapter._id),
    }));
}

/**
 * Applies an order to the newest sections. Sections that the order does not know go to the end, so
 * a change of another computer does not stop a reorder.
 */
export function sortByOrder(sections: StemSection[], order: string[]): StemSection[] {
  const place = new Map(order.map((id, index) => [id, index]));
  const placeOf = (section: StemSection) => place.get(section._id) ?? order.length;
  return [...sections].sort((a, b) => placeOf(a) - placeOf(b));
}
