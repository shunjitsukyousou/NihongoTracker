import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getMentionedInFn, type IMentioned } from '../../api/notesApi';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import { noteTargetPath, type NoteTarget } from '../../utils/noteMentions';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import { NotePlace } from './NoteMention';
import NoteText from './NoteText';

/** The number of texts before the owner asks for all. */
const FIRST = 20;

function Source({ item }: { item: IMentioned }) {
  const look = 'link link-hover wrap-anywhere';
  if (item.source === 'exercise') return <Link className={look} to={`/stem/exercises/${item.id}`}>{item.name || 'Exercise'}</Link>;
  if (item.source === 'stemLog') return <Link className={look} to={`/stem/logs/${item.id}`}>{item.name || 'STEM log'}</Link>;
  if (!item.media) return <span>{item.name || 'Log'}</span>;
  return (
    <Link className={look} to={`/${encodeURIComponent(item.media.type)}/${encodeURIComponent(item.media.contentId)}`} lang={titleLang(item.media)}>
      {getMediaDisplayTitle(item.media)}
    </Link>
  );
}

/**
 * Where the texts of the owner mention a page or a topic. The logs go from the oldest to the newest, so the
 * owner sees how the view of a character changed.
 */
export default function MentionedIn({ target, isQuiet = false }: { target: NoteTarget; isQuiet?: boolean }) {
  const { formatDate } = useDateFormatting();
  const [showsAll, setShowsAll] = useState(false);
  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['notes', 'mentionedIn', target.kind, target.id],
    queryFn: () => getMentionedInFn(target),
  });
  const isEmpty = data && !data.dated.length && !data.pages.length;
  // A topic page has many parts, so an empty one does not show there.
  if (isQuiet && (!data || isEmpty)) return null;
  const hidden = data && !showsAll ? Math.max(0, data.dated.length - FIRST) : 0;
  return (
    <section className="space-y-3" aria-labelledby="mentioned-in">
      <h2 id="mentioned-in" className="text-xl font-semibold">Mentioned in</h2>
      {isError && !data && <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />}
      {isEmpty && <p className="surface-muted p-4 text-sm text-base-content/70">No log, saved line, or page mentions this one yet.</p>}
      {data && data.dated.length > 0 && (
        <ul className="surface divide-y divide-base-300/50">
          {data.dated.slice(hidden).map((item) => (
            <li key={`${item.source}-${item.id}`} className="grid gap-1 p-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
              <p className="text-sm font-medium">{item.unknownDate ? 'Unknown date' : formatDate(item.date)}</p>
              <div className="min-w-0 space-y-1">
                <p className="text-xs text-base-content/70">
                  <Source item={item} />
                  {item.source === 'savedLine' && ' · Saved line'}
                </p>
                {item.line && (
                  <p className="wrap-anywhere whitespace-pre-line" lang={textLang(item.line, item.language ?? item.media?.originalLanguage)}>{item.line}</p>
                )}
                <NoteText text={item.text} isStem={item.source === 'stemLog' || item.source === 'exercise'} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <Button size="sm" appearance="ghost" onClick={() => setShowsAll(true)}>{`Show ${hidden} earlier`}</Button>}
      {data && data.pages.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Pages that mention it">
          {data.pages.map((page) => (
            <li key={`${page.kind}-${page.id}`} className="min-w-0">
              <Link to={noteTargetPath(page)} className="surface block space-y-0.5 p-3 hover:bg-base-200">
                <span className="block truncate font-medium" lang={textLang(page.name, page.media?.originalLanguage)}>{page.name}</span>
                <NotePlace card={page} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
