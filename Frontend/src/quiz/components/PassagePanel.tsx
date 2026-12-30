import CardText from './CardText';

/** The text of the question on the screen. It has its own scroll bar, so the choices stay in view. */
export default function PassagePanel({ text, lang }: { text: string; lang?: string }) {
  return (
    <section
      aria-label="Text"
      // The keyboard can scroll it.
      tabIndex={0}
      className="max-h-1/2 shrink-0 overflow-y-auto border-b border-base-content/10 bg-base-200 px-4 py-3 leading-relaxed whitespace-pre-wrap lg:max-h-none lg:w-1/2 lg:border-b-0 lg:border-l"
      lang={lang}
    >
      <CardText text={text} />
    </section>
  );
}
