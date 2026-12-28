import { useState, type MouseEvent } from 'react';
import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TAG_SEPARATOR } from '../../api/browseApi';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import { buttonClass } from '../ui/buttons';

const FIRST_TAGS = 10;

/**
 * The tags of a title. A press opens Browse with the tag, and Shift chooses more than one first.
 * `type` is undefined for a type that Browse does not have.
 */
export default function TitleTags({ tags, type }: { tags: string[]; type?: string }) {
  const [showsAll, setShowsAll] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const browse = (names: string[]) => `/browse?${new URLSearchParams({ types: type ?? '', tags: names.join(TAG_SEPARATOR) })}`;

  const choose = (event: MouseEvent, tag: string) => {
    if (!event.shiftKey) return;
    // Without this, the browser opens a new window.
    event.preventDefault();
    setChosen((current) => (current.includes(tag) ? current.filter((other) => other !== tag) : [...current, tag]));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul className="contents" aria-label="Tags">
        {(showsAll ? tags : tags.filter((tag, index) => index < FIRST_TAGS || chosen.includes(tag))).map((tag) => {
          const isChosen = chosen.includes(tag);
          return (
            <li key={tag} className="flex">
              {type ? (
                <Link
                  to={browse(isChosen ? chosen : [...chosen, tag])}
                  className={isChosen ? 'badge badge-primary badge-sm select-none' : 'badge badge-outline badge-sm select-none hover:badge-primary'}
                  aria-current={isChosen || undefined}
                  title="Shift+click to choose more than one"
                  onClick={(event) => choose(event, tag)}
                >
                  {tag}
                </Link>
              ) : (
                <span className="badge badge-outline badge-sm">{tag}</span>
              )}
            </li>
          );
        })}
      </ul>
      {tags.length > FIRST_TAGS && (
        <Button size="xs" appearance="ghost" aria-expanded={showsAll} onClick={() => setShowsAll((value) => !value)}>
          {showsAll ? 'Show fewer' : `Show all ${tags.length} tags`}
        </Button>
      )}
      {chosen.length > 0 && (
        <>
          <Link to={browse(chosen)} className={buttonClass({ variant: 'primary', size: 'xs' })}>
            <Search className="size-3.5" aria-hidden="true" />
            Search {chosen.length} {plural(chosen.length, 'tag', 'tags')}
          </Link>
          <Button size="xs" appearance="ghost" onClick={() => setChosen([])}>Clear</Button>
        </>
      )}
    </div>
  );
}
