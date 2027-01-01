import { Fragment, lazy, Suspense, useMemo } from 'react';
import { hasMath, splitMath } from '../../utils/mathText';
import { splitMentions } from '../../utils/noteMentions';
import NoteMention from '../notes/NoteMention';

const Formula = lazy(() => import('./Formula'));

/**
 * A plain text that shows its formulas: $...$ in the line, and $$...$$ on a line of its own. It also shows
 * its mentions of pages and topics.
 */
export default function MathText({ text }: { text: string }) {
  const parts = useMemo(() => splitMentions(text), [text]);
  return parts.map((part, index) =>
    typeof part === 'string' ? (
      <Fragment key={index}>
        <Formulas text={part} />
      </Fragment>
    ) : (
      <NoteMention key={index} {...part} />
    ),
  );
}

function Formulas({ text }: { text: string }) {
  const parts = useMemo(() => splitMath(text), [text]);
  return parts.map(({ kind, text: part }, index) =>
    kind === 'text' ? (
      part
    ) : (
      <Suspense key={index} fallback={part}>
        <Formula latex={part} isBlock={kind === 'block'} />
      </Suspense>
    ),
  );
}

/** Shows a text below its field while it has a formula or a mention. */
export function MathPreview({ text }: { text: string }) {
  if (!hasMath(text) && !splitMentions(text).some((part) => typeof part !== 'string')) return null;
  return (
    <div aria-label="Preview" role="group" className="mt-2 overflow-x-auto overflow-y-hidden rounded-field bg-base-200 px-3 py-2 break-words whitespace-pre-line">
      <MathText text={text} />
    </div>
  );
}
