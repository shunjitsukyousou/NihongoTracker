import { useState } from 'react';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useOwnTitles } from '../../hooks/useOwnTitles';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { titleKeyPath } from '../../utils/titleKeys';
import Button from '../ui/Button';

const SHOWN = 8;

/** The titles that a page is limited to. Each one can be taken out. */
export default function ChosenTitles({ keys, onChange }: { keys: string[]; onChange: (keys: string[]) => void }) {
  const { titles } = useOwnTitles(keys.length > 0);
  const [showsAll, setShowsAll] = useState(false);
  if (!keys.length) return null;
  const shown = showsAll ? keys : keys.slice(0, SHOWN);
  return (
    <section className="flex flex-wrap items-center gap-2" aria-label="Chosen titles">
      <ul className="contents">
        {shown.map((key) => {
          const title = titles.get(key);
          const name = title ? getMediaDisplayTitle(title) : key;
          return (
            <li key={key} className="surface flex max-w-full min-w-0 items-center gap-1 py-1 pr-1 pl-3 text-sm sm:max-w-72">
              <Link to={titleKeyPath(key)} className="truncate hover:underline" lang={title && titleLang(title)}>{name}</Link>
              <Button
                appearance="ghost"
                size="xs"
                shape="circle"
                aria-label={`Take out ${name}`}
                onClick={() => onChange(keys.filter((other) => other !== key))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          );
        })}
      </ul>
      {keys.length > shown.length && (
        <Button appearance="ghost" size="sm" onClick={() => setShowsAll(true)}>{`${keys.length - shown.length} more`}</Button>
      )}
      <Button appearance="ghost" size="sm" onClick={() => onChange([])}>All titles</Button>
    </section>
  );
}
