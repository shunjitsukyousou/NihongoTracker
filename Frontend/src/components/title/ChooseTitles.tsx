import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { getUpNextFn, UP_NEXT_KEY, type NextTitle } from '../../api/upNextApi';
import { useOwnTitles } from '../../hooks/useOwnTitles';
import { useTitleMatches } from '../../hooks/useTitleMatches';
import { mediaSelectionKey } from '../../utils/immersionList';
import { getLogTypeLabel, typeOptions } from '../../utils/logTypes';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import MediaCover from '../home/MediaCover';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import Modal from '../ui/Modal';
import QueryError from '../ui/QueryError';
import RowButton from '../ui/RowButton';
import { PageLoader } from '../ui/Spinner';

const PAGE = 40;
const showText = (count: number) => (count ? `Show ${count} ${plural(count, 'title', 'titles')}` : 'Show all titles');

interface ChooseTitlesProps {
  /** The keys of the titles that are chosen already. */
  chosen: string[];
  /** The text of the button for a number of titles. */
  saveText?: (count: number) => string;
  onSave: (keys: string[]) => void;
  onClose: () => void;
}

/** Chooses any number of titles from the ones with a log. */
export default function ChooseTitles({ chosen, saveText = showText, onSave, onClose }: ChooseTitlesProps) {
  const [keys, setKeys] = useState(chosen);
  const toggle = (key: string) => setKeys(keys.includes(key) ? keys.filter((other) => other !== key) : [...keys, key]);
  return (
    <TitlesModal
      title="Choose titles"
      onClose={onClose}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onSave(keys)}>{saveText(keys.length)}</Button>
        </>
      }
      row={(key, _, text) => (
        <label className="flex cursor-pointer items-center gap-3 px-1 py-2 hover:bg-base-200">
          <input
            type="checkbox"
            className="checkbox checkbox-primary checkbox-sm"
            checked={keys.includes(key)}
            onChange={() => toggle(key)}
          />
          {text}
        </label>
      )}
    />
  );
}

/** Chooses one title with one press, from the ones with a log and the planned ones. */
export function ChooseTitle({ onPick, onClose }: { onPick: (title: NextTitle) => void; onClose: () => void }) {
  const { data } = useQuery({ queryKey: UP_NEXT_KEY, queryFn: getUpNextFn, meta: { silentError: true } });
  return (
    <TitlesModal
      title="Choose a title"
      planned={data?.titles}
      onClose={onClose}
      row={(_, media, text) => (
        <RowButton className="px-1 py-2" onClick={() => onPick(media)}>
          {text}
        </RowButton>
      )}
    />
  );
}

interface TitlesModalProps {
  title: string;
  /** Titles that can be without a log. */
  planned?: NextTitle[];
  actions?: ReactNode;
  row: (key: string, title: NextTitle, text: ReactNode) => ReactNode;
  onClose: () => void;
}

function TitlesModal({ title: heading, planned = [], actions, row, onClose }: TitlesModalProps) {
  const { titles, data, error, refetch, isFetching } = useOwnTitles();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [count, setCount] = useState(PAGE);
  const isMatch = useTitleMatches(search);

  const offered = [...new Map<string, NextTitle>([...titles, ...planned.map((title) => [mediaSelectionKey(title), title] as const)])];
  const ownTypes = [...new Set(offered.map(([, title]) => title.type))];
  const found = offered.filter(([, title]) => (type === 'all' || title.type === type) && isMatch(title.type, title.contentId));

  return (
    <Modal
      open
      onClose={onClose}
      title={heading}
      size="lg"
      actions={actions}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <label className="input input-sm min-w-48 flex-1 focus-within:input-primary">
            <Search className="h-4 w-4 text-base-content/70" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search titles"
              placeholder="Search titles"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCount(PAGE);
              }}
            />
          </label>
          {ownTypes.length > 1 && (
            <DropdownSelect
              className="select select-sm w-40"
              aria-label="Type"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setCount(PAGE);
              }}
            >
              <option value="all">All types</option>
              {typeOptions(ownTypes).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </DropdownSelect>
          )}
        </div>
        {!data ? (
          error ? <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} /> : <PageLoader />
        ) : (
          <div className="max-h-[50vh] overflow-y-auto">
            {found.length === 0 && <p className="py-6 text-center text-sm text-base-content/70">No title of yours matches.</p>}
            <ul className="divide-y divide-base-300" aria-label="Your titles">
              {found.slice(0, count).map(([key, title]) => (
                <li key={key}>
                  {row(
                    key,
                    title,
                    <>
                      <MediaCover type={title.type} media={title} className="h-14 w-10" />
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm font-medium break-words" lang={titleLang(title)}>{getMediaDisplayTitle(title)}</span>
                        <span className="block text-xs text-base-content/70">{getLogTypeLabel(title.type)}</span>
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {found.length > count && (
              <Button appearance="ghost" size="sm" block onClick={() => setCount(count + PAGE)}>Show more</Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
