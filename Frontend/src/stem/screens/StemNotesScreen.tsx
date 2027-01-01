import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import NotesBrowser, { type ListedNote } from '../../components/notes/NotesBrowser';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useNotebook } from '../../hooks/useNotebook';
import { STEM_NOTEBOOK } from '../../utils/notebooks';
import { useStemTopics, useTopicNotes } from '../queries';

const TOPICS = { id: 'topic', name: 'Topics', color: 'info' };

/** The notebook of STEM: its pages, and the topics that have a note. */
export default function StemNotesScreen() {
  const navigate = useNavigate();
  const notebook = useNotebook(STEM_NOTEBOOK);
  const notes = useTopicNotes();
  const topics = useStemTopics();
  const listed = useMemo<ListedNote[]>(
    () =>
      Object.entries(notes.data ?? {}).flatMap(([id, text]) => {
        const topic = topics.tree.get(id);
        if (!topic) return [];
        const path = topics.tree.paths(id)[0]?.slice(0, -1) ?? [];
        return [{ _id: id, type: 'stem', name: topic.name, names: [], text, category: TOPICS, path, to: `/stem/topics/${id}` }];
      }),
    [notes.data, topics.tree],
  );
  const failed = [notebook, notes, topics].find((query) => query.isError && !query.data);
  if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
  if (!notebook.data || !notes.data || !topics.data) return <PageLoader />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Notes</h1>
      <NotesBrowser
        notebook={STEM_NOTEBOOK}
        saved={notebook.data}
        isFresh={notebook.isFetchedAfterMount}
        onLog={() => navigate('/stem/log')}
        extra={{
          category: TOPICS,
          notes: listed,
          emptyText: <>No topic has a note yet. Write one on the page of a <Link to="/stem/topics" className="link">topic</Link>.</>,
        }}
      />
    </div>
  );
}
