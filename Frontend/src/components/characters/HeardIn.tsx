import { Headphones } from 'lucide-react';
import { plural } from '../../utils/plural';

/** In how many other titles the owner heard the voice of a character. */
export default function HeardIn({ titles }: { titles: number }) {
  if (titles === 0) return null;
  return (
    <p className="mt-0.5 flex items-center gap-1 text-xs text-base-content/70">
      <Headphones className="h-3 w-3 shrink-0" aria-hidden="true" />
      Heard in {titles} {plural(titles, 'title', 'titles')}
    </p>
  );
}
