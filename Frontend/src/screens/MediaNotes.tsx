import { useMemo } from 'react';
import { NotebookText } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import ConnectedTitles from '../components/notes/ConnectedTitles';
import NotesBrowser from '../components/notes/NotesBrowser';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { useOpenLog } from '../hooks/useLogStart';
import { useNotebook, useNotebookChange } from '../hooks/useNotebook';
import type { IMediaDocument, OutletMediaContextType } from '../types';
import { titleStart } from '../utils/logStart';

/** The Notes tab of a title: the note for the next log, and the pages by category. */
export default function MediaNotes() {
  const { mediaDocument: media } = useOutletContext<OutletMediaContextType>();
  return (
    <main className="container mx-auto max-w-7xl px-4 py-8">
      {media ? <Notes key={`${media.type}:${media.contentId}`} media={media} /> : <PageLoader />}
    </main>
  );
}

function Notes({ media }: { media: IMediaDocument }) {
  const notebook = useMemo(() => ({ type: media.type, mediaId: media.contentId }), [media.type, media.contentId]);
  const query = useNotebook(notebook);
  const change = useNotebookChange(notebook);
  const openLog = useOpenLog();
  if (!query.data)
    return query.isError ? <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} /> : <PageLoader />;
  if (!query.data.isOn)
    return (
      <div className="surface mx-auto max-w-lg space-y-4 p-6 text-center">
        <NotebookText className="mx-auto h-8 w-8 text-base-content/70" aria-hidden="true" />
        <p>Story notes are off for this title. Its pages and its notes stay saved.</p>
        <Button variant="primary" loading={change.isPending} onClick={() => change.mutate({ isOn: true })}>Turn on story notes</Button>
      </div>
    );
  return (
    <NotesBrowser
      notebook={notebook}
      saved={query.data}
      isFresh={query.isFetchedAfterMount}
      language={media.originalLanguage}
      onLog={() => openLog(titleStart(media))}
    >
      <ConnectedTitles notebook={notebook} titles={query.data.connected} />
    </NotesBrowser>
  );
}
