import { STEM_PART } from '../../utils/weekSplit';
import LanguageDot from '../LanguageDot';

/** The color of a language or of STEM. */
export default function PartDot({ id }: { id: string }) {
  if (id !== STEM_PART) return <LanguageDot code={id} />;
  return <span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />;
}
