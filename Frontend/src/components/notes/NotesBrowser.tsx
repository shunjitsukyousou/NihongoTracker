import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getNotePagesFn, type INotebook, type INoteCategory, type INotePage, type TheoryState } from '../../api/notesApi';
import { noteColor } from '../../constants/noteColors';
import { THEORY_STATES } from '../../constants/theoryStates';
import { plainMath } from '../../utils/mathText';
import { textLang } from '../../utils/mediaTitle';
import type { Notebook } from '../../utils/notebooks';
import { plainMentions } from '../../utils/noteMentions';
import { countStates, filterPages, NO_CATEGORY } from '../../utils/noteSearch';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import { PageLoader } from '../ui/Spinner';
import CategoriesModal from './CategoriesModal';
import NewPageModal from './NewPageModal';
import { NotePlace } from './NoteMention';
import NotePicture from './NotePicture';
import ReadingNote from './ReadingNote';
import ReplacedTexts from './ReplacedTexts';

/** What the list shows for a page. A topic of STEM is there too, and it has a page of its own. */
export type ListedNote = Pick<INotePage, '_id' | 'type' | 'name' | 'names' | 'text' | 'category' | 'image' | 'isAdultImage'> & {
  state?: TheoryState | null;
  to?: string;
  /** The topics above a topic. */
  path?: string[];
};

interface NotesBrowserProps {
  notebook: Notebook;
  saved: INotebook;
  /** False while only an old answer of the cache is there. */
  isFresh: boolean;
  language?: string | null;
  onLog: () => void;
  /** The category of notes that are no pages, before the other ones. */
  extra?: { category: INoteCategory; notes: ListedNote[]; emptyText: ReactNode };
  /** The part below the categories. */
  children?: ReactNode;
}

/** The note for the next log, and all pages of a notebook by category. */
export default function NotesBrowser({ notebook, saved, isFresh, language, onLog, extra, children }: NotesBrowserProps) {
  const [category, setCategory] = useState<string | null>(null);
  const [state, setState] = useState<TheoryState | null>(null);
  const [search, setSearch] = useState('');
  // The text that came back starts the field for the next log again. `saved` can still have the text before.
  const [restored, setRestored] = useState<{ id: string; text: string }>();
  const [dialog, setDialog] = useState<'categories' | 'page' | null>(null);
  const pages = useQuery({ queryKey: ['notes', 'pages', notebook], queryFn: () => getNotePagesFn(notebook) });
  const notes = extra?.notes;
  const all = useMemo<ListedNote[]>(() => [...(pages.data ?? []), ...(notes ?? [])], [pages.data, notes]);
  const counts = useMemo(() => {
    const found = new Map<string, number>();
    for (const page of all) found.set(page.category?.id ?? NO_CATEGORY, (found.get(page.category?.id ?? NO_CATEGORY) ?? 0) + 1);
    return found;
  }, [all]);
  const without = counts.get(NO_CATEGORY) ?? 0;
  const filters = [
    { id: null, name: 'All pages', color: undefined, count: all.length },
    ...[...(extra ? [extra.category] : []), ...saved.categories].map((item) => ({ ...item, count: counts.get(item.id) ?? 0 })),
    ...(without ? [{ id: NO_CATEGORY, name: 'No category', color: 'neutral', count: without }] : []),
  ];
  // The chosen category can be deleted, also on another computer.
  const chosen = filters.some(({ id }) => id === category) ? category : null;
  const states = countStates(filterPages(all, chosen, ''));
  const shown = filterPages(all, chosen, search).filter((page) => !states || state === null || page.state === state);
  return (
    <div className="space-y-6">
      {/* An old answer of the cache could bring back a note that a log has already. */}
      {isFresh && <ReadingNote key={restored?.id} notebook={notebook} first={restored?.text ?? saved.draft} onLog={onLog} />}
      <ReplacedTexts notebook={notebook} language={language} onRestored={({ source, _id: id, text }) => source === 'draft' && setRestored({ id, text })} />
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
          {states && (
            <div className="join" role="group" aria-label="State of the theories">
              {[{ value: null, label: 'All' }, ...THEORY_STATES].map(({ value, label }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={state === value}
                  className={state === value ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
                  onClick={() => setState(value)}
                >
                  {value ? `${label} ${states[value]}` : label}
                </button>
              ))}
            </div>
          )}
          {pages.isError && !pages.data && <QueryError error={pages.error} onRetry={() => void pages.refetch()} retrying={pages.isFetching} />}
          {pages.isPending && <PageLoader />}
          {pages.data && shown.length === 0 && (
            <p className="surface-muted p-6 text-center text-sm text-base-content/70">
              {search.trim() || (states && state) ? 'No page matches.' : extra && chosen === extra.category.id ? extra.emptyText : 'No pages here yet. Make one here, or mention a new name while you write.'}
            </p>
          )}
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((page) => <PageCard key={page._id} page={page} language={language} />)}
          </ul>
        </section>
        {children}
      </div>
      {dialog === 'categories' && <CategoriesModal notebook={notebook} categories={saved.categories} counts={counts} onClose={() => setDialog(null)} />}
      {dialog === 'page' && <NewPageModal notebook={notebook} categories={saved.categories} category={chosen} onClose={() => setDialog(null)} />}
    </div>
  );
}

function PageCard({ page, language }: { page: ListedNote; language?: string | null }) {
  return (
    <li className="min-w-0">
      <Link to={page.to ?? `/notes/${page._id}`} className="surface flex h-full gap-3 p-3 hover:bg-base-200">
        <NotePicture page={page} className="h-16 w-12 text-xl" language={language} />
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="line-clamp-2 font-semibold wrap-anywhere" lang={textLang(page.name, language)}>{page.name}</span>
          {/* The whole list is of one notebook, so a card does not name it. */}
          <NotePlace card={{ category: page.category, state: page.state, path: page.path, type: '' }} />
          <span className="line-clamp-2 text-sm wrap-anywhere text-base-content/70">{(page.type === 'stem' ? plainMath(plainMentions(page.text)) : plainMentions(page.text)) || 'Nothing written yet.'}</span>
        </span>
      </Link>
    </li>
  );
}
