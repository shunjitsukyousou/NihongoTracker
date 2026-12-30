import katex from 'katex';
import 'katex/contrib/mhchem';
import 'katex/dist/katex.min.css';

/** One formula in LaTeX. Load it only through `MathText`, because the library is large. */
export default function Formula({ latex, isBlock }: { latex: string; isBlock: boolean }) {
  // A mistake in the formula shows its source in the color of an error. The output has no links and
  // no HTML of the owner, because `trust` is off.
  const html = katex.renderToString(latex, {
    displayMode: isBlock,
    throwOnError: false,
    strict: 'ignore',
    errorColor: 'var(--color-error)',
    maxSize: 20,
  });
  return <span className={isBlock ? 'block overflow-x-auto overflow-y-hidden' : undefined} dangerouslySetInnerHTML={{ __html: html }} />;
}
