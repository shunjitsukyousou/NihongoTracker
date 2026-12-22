import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import Button from '../ui/Button';
import Spinner from '../ui/Spinner';
import DropdownSelect from '../ui/DropdownSelect';
import OfflineImage from '../OfflineImage';
import type { IMediaDocument, SearchResultType } from '../../types';
import { searchMediaFn } from '../../api/trackerApi';
import { getApiErrorMessage } from '../../utils/apiError';
import { useUserDataStore } from '../../store/userData';

export type SearchType = IMediaDocument['type'];

const SEARCH_TYPES: { value: SearchType; label: string }[] = [
  { value: 'vn', label: 'Visual Novel' },
  { value: 'game', label: 'Video Game' },
  { value: 'anime', label: 'Anime' },
  { value: 'manga', label: 'Manga' },
  { value: 'light-novel', label: 'Light Novel' },
  { value: 'book', label: 'Book' },
  { value: 'movie', label: 'Movie' },
  { value: 'tv show', label: 'TV Show' },
];

interface TitleSearchProps {
  /** The first search text, such as the cleaned window title. A new value starts a new search. */
  query: string;
  initialType?: SearchType;
  disabled?: boolean;
  onPick: (media: SearchResultType) => void;
}

/** Searches the media sources and shows the results as cards to pick from. */
export default function TitleSearch({ query, initialType = 'vn', disabled = false, onPick }: TitleSearchProps) {
  const [type, setType] = useState<SearchType>(initialType);
  const [text, setText] = useState(query);
  const [search, setSearch] = useState(query.trim());
  const blurAdult = useUserDataStore((store) => store.user?.settings?.blurAdultContent ?? true);

  useEffect(() => {
    setText(query);
    setSearch(query.trim());
  }, [query]);

  const results = useQuery({
    queryKey: ['programs', 'title-search', type, search],
    queryFn: () => searchMediaFn({ type, search, perPage: 6 }),
    enabled: search.length > 0,
    staleTime: 5 * 60_000,
    meta: { persist: false },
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
          {SEARCH_TYPES.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </DropdownSelect>
        <label className="input input-sm min-w-48 flex-1 focus-within:input-primary">
          <Search className="size-4 opacity-50" />
          <input
            value={text}
            aria-label="Search"
            placeholder="Search"
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <Button type="submit" size="sm">Search</Button>
      </form>
      {results.isFetching ? (
        <div className="flex justify-center py-3"><Spinner /></div>
      ) : results.data && results.data.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {results.data.map((media) => (
            <li key={`${media.type}:${media.contentId}`}>
              <button
                type="button"
                className="surface flex w-full items-center gap-3 p-2 text-left hover:bg-base-200 disabled:opacity-50"
                disabled={disabled}
                onClick={() => onPick(media)}
              >
                {media.contentImage ? (
                  <OfflineImage
                    src={media.contentImage}
                    alt=""
                    className={`h-14 w-10 shrink-0 rounded-box object-cover ${media.isAdult && blurAdult ? 'blur-sm' : ''}`}
                  />
                ) : (
                  <div className="h-14 w-10 shrink-0 rounded-box bg-base-300" />
                )}
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm font-medium">{media.title.contentTitleNative}</span>
                  {media.title.contentTitleEnglish && (
                    <span className="block truncate text-xs text-base-content/70">{media.title.contentTitleEnglish}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : results.isError ? (
        <p className="text-sm text-error" role="alert">{getApiErrorMessage(results.error)}</p>
      ) : search ? (
        <p className="text-sm text-base-content/70">No titles found. Try another search or a custom name.</p>
      ) : null}
    </div>
  );
}
