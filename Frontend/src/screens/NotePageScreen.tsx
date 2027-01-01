import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { deleteNotePageFn, getNotePageFn, getNotePagesFn, updateNotePageFn, type INotePage, type TheoryState } from '../api/notesApi';
import MentionedIn from '../components/notes/MentionedIn';
import NotePicture from '../components/notes/NotePicture';
import NoteText from '../components/notes/NoteText';
import NoteTextarea from '../components/notes/NoteTextarea';
import ReplacedTexts from '../components/notes/ReplacedTexts';
import ActionMenu from '../components/ui/ActionMenu';
import Button from '../components/ui/Button';
import DropdownSelect from '../components/ui/DropdownSelect';
import Field from '../components/ui/Field';
import { MathPreview } from '../components/ui/MathText';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { PageLoader } from '../components/ui/Spinner';
import UnsavedChangesGuard from '../components/UnsavedChangesGuard';
import { noteColor } from '../constants/noteColors';
import { THEORY_STATES } from '../constants/theoryStates';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useNotebook } from '../hooks/useNotebook';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { getMediaDisplayTitle, textLang, titleLang } from '../utils/mediaTitle';
import { notesPath, STEM_NOTEBOOK, type Notebook } from '../utils/notebooks';

const notebookOf = (page: INotePage): Notebook =>
  page.type === 'stem' || !page.mediaId ? STEM_NOTEBOOK : { type: page.type, mediaId: page.mediaId };

/** A page of the notebook: what the owner knows about a character, a place, or a theorem. */
export default function NotePageScreen() {
  const { pageId = '' } = useParams();
  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['notes', 'page', pageId],
    queryFn: () => getNotePageFn(pageId),
    retry: false,
    meta: { silentError: true },
  });
  const name = data?.name;
  useEffect(() => {
    if (name) document.title = `${name} • NihongoTracker`;
  }, [name]);
  return (
    <PageContainer width="lg" className="space-y-6">
      {data ? (
        <Page key={data._id} page={data} />
      ) : isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <PageLoader />
      )}
    </PageContainer>
  );
}

function Page({ page }: { page: INotePage }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // A page from the form for a new one opens for writing.
  const [isEditing, setIsEditing] = useState(useLocation().state?.isNew === true);
  const isStem = page.type === 'stem';
  const home = isStem ? '/stem/notes' : notesPath({ type: page.type, mediaId: page.mediaId ?? '' });
  const language = page.media?.originalLanguage;
  const remove = useMutation({
    mutationFn: () => deleteNotePageFn(page._id),
    onSuccess: () => {
      navigate(home, { replace: true });
      queryClient.removeQueries({ queryKey: ['notes', 'page', page._id] });
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const confirmRemove = async () => {
    const question = 'Delete this page? The texts that mention it keep its name.';
    if (await confirmDialog(question, { destructive: true, confirmLabel: 'Delete' })) remove.mutate();
  };
  return (
    <>
      <Link to={home} className="inline-flex max-w-full items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content">
        <ArrowLeft className="h-4 w-4 shrink-0" />
        <span className="truncate" lang={titleLang(page.media)}>{isStem ? 'STEM notes' : getMediaDisplayTitle(page.media, 'The title')}</span>
      </Link>
      {isEditing ? (
        <PageForm page={page} onClose={() => setIsEditing(false)} />
      ) : (
        <article className="surface space-y-4 p-4 sm:p-6">
          <div className="flex items-start gap-4">
            <NotePicture page={page} className="h-24 w-18 text-3xl sm:h-32 sm:w-24" language={language} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex items-center gap-1.5 text-sm text-base-content/70">
                <span className={`size-2.5 rounded-sm ${noteColor(page.category?.color).dot}`} aria-hidden="true" />
                {page.category?.name ?? 'No category'}
              </p>
              <h1 className="text-2xl font-bold wrap-anywhere" lang={textLang(page.name, language)}>{page.name}</h1>
              {page.names.length > 0 && <p className="text-sm wrap-anywhere text-base-content/70" lang={textLang(page.names.join(), language)}>{page.names.join(', ')}</p>}
            </div>
            <div className="flex gap-1">
            <Button size="sm" onClick={() => setIsEditing(true)}>
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
            <ActionMenu label="Options for the page" actions={[{ label: 'Delete', icon: Trash2, destructive: true, onSelect: () => void confirmRemove() }]} />
            </div>
          </div>
          {page.state && <StateChoice page={page} />}
          {page.text ? <NoteText text={page.text} isStem={isStem} /> : <p className="text-base-content/70">Nothing written yet.</p>}
        </article>
      )}
      {!isEditing && <ReplacedTexts notebook={notebookOf(page)} target={page._id} language={language} />}
      <MentionedIn target={{ kind: 'note', id: page._id }} />
      <OtherPages page={page} />
    </>
  );
}

/** Sets what the owner thinks of a theory now. A press saves it. */
function StateChoice({ page }: { page: INotePage }) {
  const queryClient = useQueryClient();
  const { formatDate } = useDateFormatting();
  const save = useMutation({
    mutationFn: (state: TheoryState) => updateNotePageFn(page._id, { state }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['notes', 'page', page._id], saved);
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="join" role="group" aria-label="State of the theory">
        {THEORY_STATES.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={page.state === value}
            disabled={save.isPending}
            className={page.state === value ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
            onClick={() => page.state !== value && save.mutate(value)}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {page.state !== 'open' && page.settledAt && <p className="text-sm text-base-content/70">{`Since ${formatDate(page.settledAt)}`}</p>}
    </div>
  );
}

function PageForm({ page, onClose }: { page: INotePage; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [first] = useState({ name: page.name, names: page.names.join(', '), category: page.category?.id ?? '', text: page.text });
  const [draft, setDraft] = useState(first);
  const set = (changes: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...changes }));
  const changed = (Object.keys(first) as (keyof typeof first)[]).filter((field) => draft[field].trim() !== first[field]);
  const notebook = notebookOf(page);
  const categories = useNotebook(notebook).data?.categories ?? (page.category ? [page.category] : []);
  const save = useMutation({
    // Only the changed fields go, so a change from another computer in another field stays.
    mutationFn: () =>
      updateNotePageFn(
        page._id,
        Object.fromEntries([
          ...changed.map((field) => [field, field === 'names' ? draft.names.split(/[,、，]/) : draft[field]]),
          ...(changed.includes('text') ? [['textBefore', first.text]] : []),
        ]),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(['notes', 'page', page._id], saved);
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
      onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (changed.length) save.mutate();
    else onClose();
  };
  const cancel = async () => {
    if (!changed.length || (await confirmDialog('Discard your changes?', { destructive: true, confirmLabel: 'Discard' }))) onClose();
  };
  return (
    <form className="surface space-y-2 p-4 sm:p-6" onSubmit={submit} aria-label="Edit page">
      <UnsavedChangesGuard dirty={changed.length > 0 && !save.isSuccess} />
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Name">
          {(id) => <input id={id} className="input w-full focus:input-primary" maxLength={200} value={draft.name} onChange={(event) => set({ name: event.target.value })} />}
        </Field>
        <Field label="Category">
          {(id) => (
            <DropdownSelect id={id} className="select w-full" value={draft.category} onChange={(event) => set({ category: event.target.value })}>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
              <option value="">No category</option>
            </DropdownSelect>
          )}
        </Field>
      </div>
      <Field label="Other names" hint="Readings and nicknames, with commas between them. The suggestions find the page by each one.">
        {(id) => <input id={id} className="input w-full focus:input-primary" value={draft.names} onChange={(event) => set({ names: event.target.value })} />}
      </Field>
      <Field
        label="What you know"
        hint={`Type @ or [[ to mention a page. ${page.type === 'stem' ? 'Formulas work in LaTeX: $x^2$.' : 'Markdown works too.'}`}
        error={save.error ? getApiErrorMessage(save.error) : undefined}
      >
        {(id) => <NoteTextarea id={id} rows={12} value={draft.text} onChange={(text) => set({ text })} notebook={notebook} />}
      </Field>
      {page.type === 'stem' && <MathPreview text={draft.text} />}
      <div className="flex justify-end gap-2 pt-2">
        <Button appearance="ghost" onClick={() => void cancel()}>Cancel</Button>
        <Button type="submit" variant="primary" loading={save.isPending}>Save</Button>
      </div>
    </form>
  );
}

/** The other pages of the same notebook, by category. */
function OtherPages({ page }: { page: INotePage }) {
  const notebook = notebookOf(page);
  const categories = useNotebook(notebook).data?.categories ?? [];
  const { data = [] } = useQuery({ queryKey: ['notes', 'pages', notebook], queryFn: () => getNotePagesFn(notebook) });
  const others = data.filter((other) => other._id !== page._id);
  if (!others.length) return null;
  const groups = [...categories, { id: '', name: 'No category', color: 'neutral' }].map((category) => ({
    category,
    pages: others.filter((other) => (other.category?.id ?? '') === category.id),
  }));
  return (
    <section className="space-y-3" aria-labelledby="other-pages">
      <h2 id="other-pages" className="text-xl font-semibold">Other pages</h2>
      <div className="surface space-y-3 p-4">
        {groups.filter((group) => group.pages.length).map(({ category, pages }) => (
          <div key={category.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="flex w-28 items-center gap-1.5 text-base-content/70">
              <span className={`size-2 rounded-sm ${noteColor(category.color).dot}`} aria-hidden="true" />
              <span className="truncate">{category.name}</span>
            </span>
            {pages.map((other) => (
              <Link key={other._id} to={`/notes/${other._id}`} className="link link-hover wrap-anywhere" lang={textLang(other.name, page.media?.originalLanguage)}>{other.name}</Link>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
