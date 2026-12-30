import { hasMath } from '../../utils/mathText';
import { readCards } from '../cards';
import CardText from './CardText';

/** Shows the parts of one typed card while it has a formula, as the quiz reads them. */
export default function CardPreview({ line }: { line: string }) {
  if (!hasMath(line)) return null;
  const [card] = readCards(line).cards;
  const parts: [string, string[]][] = card
    ? [['Question', [card.question]], [card.answers.length > 1 ? 'Answers' : 'Answer', card.answers], ['Note', card.note ? [card.note] : []], ['Choices', card.options ?? []]]
    : [['Question', [line]]];
  return (
    <dl aria-label="Preview" role="group" className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2 rounded-field bg-base-200 px-3 py-2">
      {parts.filter(([, texts]) => texts.length).map(([label, texts]) => (
        <div key={label} className="contents">
          <dt className="text-xs text-base-content/70">{label}</dt>
          <dd className="space-y-1 overflow-x-auto overflow-y-hidden break-words">
            {texts.map((text) => (
              <div key={text}><CardText text={text} /></div>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
