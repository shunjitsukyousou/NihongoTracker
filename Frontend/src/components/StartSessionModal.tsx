import FailedSources from './FailedSources';
import { useState } from 'react';
import type { ILog, IMediaDocument } from '../types';
import useSearch from '../hooks/useSearch';
import { LOG_TYPE_OPTIONS } from '../utils/logTypes';
import { getApiErrorMessage } from '../utils/apiError';
import { bookDetails } from '../utils/bookDetails';
import { useBookSource } from '../hooks/useBookSource';
import BookSourceSelect from './BookSourceSelect';
import DropdownSelect from './ui/DropdownSelect';
import Field from './ui/Field';
import Modal from './ui/Modal';
import RowButton from './ui/RowButton';
import Spinner from './ui/Spinner';

/** Types whose search returns media without a pasted URL. */
const SEARCH_TYPES = new Set<ILog['type']>([
  'anime',
  'manga',
  'light-novel',
  'vn',
  'game',
  'tv show',
  'movie',
  'book',
]);
const SEARCH_TYPE_OPTIONS = LOG_TYPE_OPTIONS.filter(({ value }) =>
  SEARCH_TYPES.has(value)
);

interface StartSessionModalProps {
  open: boolean;
  onClose: () => void;
  recent: IMediaDocument[];
  onPick: (media: IMediaDocument) => void;
}

function MediaRow({
  media,
  onPick,
}: {
  media: IMediaDocument;
  onPick: (media: IMediaDocument) => void;
}) {
  const cover = media.coverImage || media.contentImage;
  const blurred = media.type === 'vn' ? media.isAdultImage : media.isAdult;
  const typeLabel = LOG_TYPE_OPTIONS.find(({ value }) => value === media.type)?.label;
  return (
    <RowButton onClick={() => onPick(media)} className="px-2">
      {cover ? (
        <img
          src={cover}
          alt=""
          className={`h-12 w-9 shrink-0 rounded-box object-cover ${blurred ? 'blur-xs' : ''}`}
        />
      ) : (
        <span className="h-12 w-9 shrink-0 rounded-box bg-base-300" />
      )}
      <span className="min-w-0">
        <span className="block truncate font-medium">
          {media.title.contentTitleNative}
        </span>
        {typeLabel && (
          <span className="block truncate text-xs text-base-content/70">
            {(media.type === 'book' && bookDetails(media)) || typeLabel}
          </span>
        )}
      </span>
    </RowButton>
  );
}

/** Choose the media for a new session timer. */
export default function StartSessionModal({
  open,
  onClose,
  recent,
  onPick,
}: StartSessionModalProps) {
  const [type, setType] = useState<ILog['type']>('anime');
  const [query, setQuery] = useState('');
  const [bookSource, setBookSource] = useBookSource();
  const { data: results, error, isFetching } = useSearch(type ?? '', query, undefined, 1, 10, {
    enabled: open,
    source: bookSource,
  });
  const searching = query.trim().length > 0;

  const pick = (media: IMediaDocument) => {
    setQuery('');
    onPick(media);
  };

  return (
    <Modal open={open} onClose={onClose} title="Start a session">
      <div className="space-y-3">
        <Field label="Search media">
          <div className="flex gap-2">
            <DropdownSelect
              className="select w-36 shrink-0"
              value={type ?? ''}
              onChange={(event) => setType(event.target.value as ILog['type'])}
            >
              {SEARCH_TYPE_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </DropdownSelect>
            <input
              type="search"
              className="input min-w-0 flex-1 focus:input-primary"
              placeholder="Title"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          {type === 'book' && (
            <BookSourceSelect className="w-full" value={bookSource} onChange={setBookSource} />
          )}
        </Field>

        {searching ? (
          <div className="space-y-1">
            {!isFetching && <FailedSources search={query} />}
            {isFetching && !results?.length ? (
              <div className="flex justify-center p-4">
                <Spinner />
              </div>
            ) : results?.length ? (
              results.map((media) => (
                <MediaRow
                  key={`${media.type}:${media.contentId}`}
                  media={media as IMediaDocument}
                  onPick={pick}
                />
              ))
            ) : error ? (
              <p className="p-2 text-sm text-error" role="alert">
                {getApiErrorMessage(error)}
              </p>
            ) : (
              <p className="p-2 text-sm text-base-content/70">
                No results
              </p>
            )}
          </div>
        ) : (
          <section className="space-y-1">
            <h4 className="text-sm font-semibold">Recent media</h4>
            {recent.length ? (
              recent.map((media) => (
                <MediaRow
                  key={`${media.type}:${media.contentId}`}
                  media={media}
                  onPick={pick}
                />
              ))
            ) : (
              <p className="p-2 text-sm text-base-content/70">
                No recent media yet.
              </p>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
