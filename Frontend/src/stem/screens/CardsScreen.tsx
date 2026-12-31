import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import CardList from '../components/CardList';
import CardModal from '../components/CardModal';
import TopicFilter from '../components/TopicFilter';
import { useStemCards, useStemTopics } from '../queries';
import { foldName } from '../topicTree';
import { useAddressFilters } from '../useAddressFilters';

/** All formula cards, with a filter by topic and by text. */
export default function CardsScreen() {
  const { params, set } = useAddressFilters();
  const topic = params.get('topic');
  const { tree } = useStemTopics();
  const { data, isError, error, isFetching, refetch } = useStemCards(topic ?? undefined);
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const words = foldName(text);
  const cards = data?.filter(({ question, answer }) => foldName(`${question} ${answer}`).includes(words));
  return (
    <div className="space-y-4">
      <Link to="/stem/reviews" className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content">
        <ArrowLeft className="h-4 w-4" />
        Reviews
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-3xl font-bold">Formula cards</h1>
        <Button variant="primary" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" />
          Add card
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="input min-w-56 flex-1 focus-within:input-primary">
          <Search className="h-4 w-4 shrink-0 text-base-content/70" aria-hidden="true" />
          <input
            type="search"
            className="grow"
            placeholder="Search cards"
            aria-label="Search cards"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <TopicFilter topic={topic} tree={tree} onChange={(id) => set('topic', id)} />
      </div>
      {cards ? (
        cards.length ? (
          <CardList cards={cards} showTopics />
        ) : (
          <p className="surface px-4 py-12 text-center text-base-content/70">{topic || words ? 'No cards here' : 'No cards yet'}</p>
        )
      ) : isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <PageLoader />
      )}
      {adding && <CardModal topics={topic ? [topic] : []} onClose={() => setAdding(false)} />}
    </div>
  );
}
