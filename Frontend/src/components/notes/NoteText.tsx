import { useMemo } from 'react';
import { renderMarkdownWithSpoilers } from '../../utils/markdown';
import MarkdownContent from '../ui/MarkdownContent';
import MathText from '../ui/MathText';

/** A note as its side writes it: with formulas in STEM, and with Markdown in a title. */
export default function NoteText({ text, isStem }: { text: string; isStem: boolean }) {
  const html = useMemo(() => (isStem ? '' : renderMarkdownWithSpoilers(text)), [text, isStem]);
  if (isStem)
    return (
      <div className="overflow-x-auto overflow-y-hidden wrap-anywhere whitespace-pre-line">
        <MathText text={text} />
      </div>
    );
  return (
    <MarkdownContent
      html={html}
      inlineOnly
      className="prose prose-sm max-w-none wrap-anywhere"
      onClick={(event) => (event.target as HTMLElement).closest('.spoiler')?.classList.toggle('revealed')}
    />
  );
}
