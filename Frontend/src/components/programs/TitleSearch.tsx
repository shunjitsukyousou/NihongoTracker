import FailedSources from '../FailedSources';
import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Plus, Search } from 'lucide-react';
import OwnTitleModal from '../OwnTitleModal';
import Button from '../ui/Button';
import Spinner from '../ui/Spinner';
import DropdownSelect from '../ui/DropdownSelect';
import type { ILog, IMediaDocument, SearchResultType } from '../../types';
import { searchMediaFn, searchYouTubeVideoFn } from '../../api/trackerApi';
import { normalizeYouTubeUrl } from '../../hooks/useSearch';
import { hasAdultCover } from '../../utils/adultCover';
import { getApiErrorMessage } from '../../utils/apiError';
import { useUserDataStore } from '../../store/userData';
import { typeOptions } from '../../utils/logTypes';
import { titleLang } from '../../utils/mediaTitle';

export type SearchType = IMediaDocument['type'];

const SEARCH_TYPES = typeOptions<SearchType>([
  'vn',
  'game',
  'anime',
  'manga',
  'light-novel',
  'book',
  'reading',
  'movie',
  'tv show',
]);
const CHANNELS = typeOptions<SearchType>(['video']);

/** No source searches channels by name, so a name finds the logged ones, and a link finds the one of a video. */
async function searchTitles(type: SearchType, search: string): Promise<SearchResultType[]> {
  const video = type === 'video' ? normalizeYouTubeUrl(search) : null;
  if (video) return [(await searchYouTubeVideoFn(video)).channel];
  return searchMediaFn({ type, search, perPage: 6 });
}

interface TitleSearchProps {
  /** The first search text, such as the cleaned window title. A new value starts a new search. */
  query: string;
  /** A type that has no titles here starts with visual novels. */
  initialType?: ILog['type'];
  disabled?: boolean;
  /** Also offer YouTube channels, the titles of videos. */
  withChannels?: boolean;
  emptyText?: string;
  /** The titles (`type:contentId`) that are chosen already. Their cards show it and take no press. */
  chosen?: ReadonlySet<string>;
  onPick: (media: SearchResultType) => void;
}

/** Searches the media sources and shows the results as cards to pick from. */
export default function TitleSearch({
  query,
  initialType,
  disabled = false,
  withChannels = false,
  emptyText = 'No titles found. Try another search or a custom name.',
  chosen,
  onPick,
}: TitleSearchProps) {
  const types = withChannels ? [...SEARCH_TYPES, ...CHANNELS] : SEARCH_TYPES;
  const [type, setType] = useState<SearchType>(types.find(({ value }) => value === initialType)?.value ?? 'vn');
  const [text, setText] = useState(query);
  const [search, setSearch] = useState(query.trim());
  const [adding, setAdding] = useState(false);
  const blurAdult = useUserDataStore((store) => store.user?.settings?.blurAdultContent ?? true);

  useEffect(() => {
    setText(query);
    setSearch(query.trim());
  }, [query]);

  const results = useQuery({
    queryKey: ['programs', 'title-search', type, search],
    queryFn: () => searchTitles(type, search),
    enabled: search.length > 0,
    staleTime: 5 * 60_000,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setSearch(text.trim());
  };

  return (
    <div className="space-y-3">
      <form className="flex flex-wrap gap-2" onSubmit={submit}>
        <DropdownSelect
          className="select select-sm w-40"
          aria-label="Type"
          value={type}
          onChange={(event) => setType(event.target.value as SearchType)}
        >
          {types.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </DropdownSelect>
        <label className="input input-sm min-w-48 flex-1 focus-within:input-primary">
          <Search className="size-4 opacity-50" />
          <input
            value={text}
            aria-label="Search"
            placeholder={type === 'video' ? 'Channel or video link' : 'Search'}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <Button type="submit" size="sm">Search</Button>
      </form>
      {!results.isFetching && <FailedSources search={search} />}
      {results.isFetching ? (
        <div className="flex justify-center py-3"><Spinner /></div>
      ) : results.data && results.data.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {results.data.map((media) => {
            const key = `${media.type}:${media.contentId}`;
            const isChosen = chosen?.has(key) ?? false;
            return (
              <li key={key}>
                <button
                  type="button"
                  className="surface flex w-full items-center gap-3 p-2 text-left hover:bg-base-200 disabled:opacity-50"
                  disabled={disabled || isChosen}
                  onClick={() => onPick(media)}
                >
                  {media.contentImage ? (
                    <img
                      src={media.contentImage}
                      alt=""
                      className={`h-14 w-10 shrink-0 rounded-box object-cover ${blurAdult && hasAdultCover(media) ? 'blur-sm' : ''}`}
                    />
                  ) : (
                    <div className="h-14 w-10 shrink-0 rounded-box bg-base-300" />
                  )}
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-medium" lang={titleLang(media)}>{media.title.contentTitleNative}</span>
                    {media.title.contentTitleEnglish && (
                      <span className="block truncate text-xs text-base-content/70">{media.title.contentTitleEnglish}</span>
                    )}
                  </span>
                  {isChosen && <Check className="ml-auto size-4 shrink-0 text-success" aria-label="Added" />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : results.isError ? (
        <p className="text-sm text-error" role="alert">{getApiErrorMessage(results.error)}</p>
      ) : search ? (
        <p className="text-sm text-base-content/70">{emptyText}</p>
      ) : null}
      {search && !results.isFetching && (type === 'vn' || type === 'book') && (
        <Button appearance="ghost" size="sm" disabled={disabled} onClick={() => setAdding(true)}>
          <Plus className="size-4" />
          Add a title by hand
        </Button>
      )}
      {adding && (
        <OwnTitleModal initialName={search} initialType={type} onClose={() => setAdding(false)} onSaved={onPick} />
      )}
    </div>
  );
}
