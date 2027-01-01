import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NotebookText, Pencil, Plus, Search } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { getNotePagesFn, type INotebook, type INotePage } from '../api/notesApi';
import CategoriesModal from '../components/notes/CategoriesModal';
import ConnectedTitles from '../components/notes/ConnectedTitles';
import NewPageModal from '../components/notes/NewPageModal';
import { NotePlace } from '../components/notes/NoteMention';
import NotePicture from '../components/notes/NotePicture';
import ReadingNote from '../components/notes/ReadingNote';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import { noteColor } from '../constants/noteColors';
import { useNotebook, useNotebookChange } from '../hooks/useNotebook';
import type { IMediaDocument, OutletMediaContextType } from '../types';
import { textLang } from '../utils/mediaTitle';
import { plainMentions } from '../utils/noteMentions';
import { filterPages, NO_CATEGORY } from '../utils/noteSearch';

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
  return <Open media={media} notebook={notebook} saved={query.data} isFresh={query.isFetchedAfterMount} />;
}

function Open({ media, notebook, saved, isFresh }: {
  media: IMediaDocument;
  notebook: { type: string; mediaId: string };
  saved: INotebook;
  isFresh: boolean;
}) {
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<'categories' | 'page' | null>(null);
  const pages = useQuery({ queryKey: ['notes', 'pages', notebook], queryFn: () => getNotePagesFn(notebook) });
  const all = useMemo(() => pages.data ?? [], [pages.data]);
  const counts = useMemo(() => {
    const found = new Map<string, number>();
    for (const page of all) found.set(page.category?.id ?? NO_CATEGORY, (found.get(page.category?.id ?? NO_CATEGORY) ?? 0) + 1);
    return found;
  }, [all]);
  const without = counts.get(NO_CATEGORY) ?? 0;
  const filters = [
    { id: null, name: 'All pages', color: undefined, count: all.length },
    ...saved.categories.map((item) => ({ ...item, count: counts.get(item.id) ?? 0 })),
    ...(without ? [{ id: NO_CATEGORY, name: 'No category', color: 'neutral', count: without }] : []),
  ];
  // The chosen category can be deleted, also on another computer.
  const chosen = filters.some(({ id }) => id === category) ? category : null;
  const shown = filterPages(all, chosen, search);
  return (
    <div className="space-y-6">
      {/* An old answer of the cache could bring back a note that a log has already. */}
      {isFresh && <ReadingNote media={media} notebook={notebook} first={saved.draft} />}
      <div className="grid items-start gap-6 md:grid-cols-[14rem_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
          <div className="min-w-0 space-y-2">
            <ul className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:pb-0" aria-label="Categories">
              {filters.map(({ id, name, color, count }) => (
                <li key={id ?? 'all'} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={id === chosen}
                    className={`flex min-h-10 w-full items-center gap-2 rounded-field px-3 text-sm hover:bg-base-100 ${id === chosen ? 'bg-base-100 font-semibold' : ''}`}
                    onClick={() => setCategory(id)}
                  >
                    {color && <span className={`size-2.5 shrink-0 rounded-sm ${noteColor(color).dot}`} aria-hidden="true" />}
                    <span className="min-w-0 flex-1 truncate text-left">{name}</span>
                    <span className="text-base-content/70 tabular-nums">{count}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Button size="sm" appearance="ghost" onClick={() => setDialog('categories')}>
              <Pencil className="h-4 w-4" />
              Edit categories
            </Button>
          </div>
        <section className="min-w-0 space-y-4 md:col-start-2 md:row-span-2 md:row-start-1" aria-label="Pages">
          <div className="flex gap-2">
            <label className="input min-w-0 flex-1 focus-within:input-primary">
              <Search className="h-4 w-4 text-base-content/70" aria-hidden="true" />
              <input type="search" aria-label="Search pages" placeholder="Search names, readings, and text" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <Button variant="primary" onClick={() => setDialog('page')}>
              <Plus className="h-4 w-4" />
              New page
            </Button>
          </div>
          {pages.isError && !pages.data && <QueryError error={pages.error} onRetry={() => void pages.refetch()} retrying={pages.isFetching} />}
          {pages.isPending && <PageLoader />}
          {pages.data && shown.length === 0 && (
            <p className="surface-muted p-6 text-center text-sm text-base-content/70">
              {search.trim() ? 'No page matches.' : 'No pages here yet. Make one here, or mention a new name while you write.'}
            </p>
          )}
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((page) => <PageCard key={page._id} page={page} language={media.originalLanguage} />)}
          </ul>
        </section>
        <ConnectedTitles notebook={notebook} titles={saved.connected} />
      </div>
      {dialog === 'categories' && <CategoriesModal notebook={notebook} categories={saved.categories} counts={counts} onClose={() => setDialog(null)} />}
      {dialog === 'page' && <NewPageModal notebook={notebook} categories={saved.categories} category={chosen} onClose={() => setDialog(null)} />}
    </div>
  );
}

function PageCard({ page, language }: { page: INotePage; language?: string | null }) {
  return (
    <li className="min-w-0">
      <Link to={`/notes/${page._id}`} className="surface flex h-full gap-3 p-3 hover:bg-base-200">
        <NotePicture page={page} className="h-16 w-12 text-xl" language={language} />
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate font-semibold" lang={textLang(page.name, language)}>{page.name}</span>
          <NotePlace card={{ ...page, media: null }} />
          <span className="line-clamp-2 text-sm wrap-anywhere text-base-content/70">{plainMentions(page.text) || 'Nothing written yet.'}</span>
        </span>
      </Link>
    </li>
  );
}
