import RowButton from '../../components/ui/RowButton';
import { letterOf } from '../answers';
import CardText from './CardText';

const ROW = 'flex items-baseline gap-3 px-3 py-2';

interface ChoicesProps {
  options: string[];
  langOf: (text: string) => string | undefined;
  /** Whether this is the question on the screen. The choices of an old question cannot be pressed. */
  isAsked: boolean;
  onChoose: (letter: string) => void;
  /** The place of the choice of the owner, where it can still change. */
  chosen?: number | null;
}

export default function Choices({ options, langOf, isAsked, onChoose, chosen }: ChoicesProps) {
  return (
    <ul aria-label="Choices" className="-mx-3 pb-1">
      {options.map((option, place) => {
        const letter = letterOf(place);
        const content = (
          <>
            <span className="font-semibold text-base-content/70">{letter}</span>
            <span className="min-w-0 flex-1 break-words" lang={langOf(option)}><CardText text={option} /></span>
          </>
        );
        return (
          <li key={letter}>
            {isAsked ? (
              <RowButton
                className={`items-baseline! px-3! py-2! hover:bg-base-300! focus-visible:bg-base-300! ${chosen === place ? 'bg-primary/25' : ''}`}
                aria-pressed={chosen === undefined ? undefined : chosen === place}
                // The focus stays in the field of the answer.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onChoose(letter)}
              >
                {content}
              </RowButton>
            ) : (
              <div className={ROW}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
