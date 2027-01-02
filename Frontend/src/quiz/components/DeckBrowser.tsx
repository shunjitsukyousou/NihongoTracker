import { useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Play, Search, X } from 'lucide-react';
import Button from '../../components/ui/Button';
import { isWithin, mixText, nodesAbove, pathText, searchDecks, sizeText, toggleInMix, type DeckIndex, type DeckNode } from '../deckTree';
import LessonButton from './LessonButton';
import { deckLang } from '../language';
import { reviewText } from '../reviews';
import { useQuizReviews } from '../useQuizReviews';

interface DeckBrowserProps {
  index: DeckIndex;
  /** The quizzes on one page. */
  pageSize: number;
  /** Starts one quiz, or a mix such as "square+circle". The option "conquest" can follow the names. */
  onStart: (names: string) => void;
  /** The menu of a quiz. */
  renderMenu?: (node: DeckNode) => ReactNode;
}

/**
 * The quizzes of a channel, one level at a time, because there can be thousands. The search finds
 * them on all levels. The mix stays while the owner opens other levels.
 */
export default function DeckBrowser({ index, pageSize, onStart, renderMenu }: DeckBrowserProps) {
  const { today, byId: reviews } = useQuizReviews();
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [mixIds, setMixIds] = useState<string[]>([]);
  const [isConquest, setIsConquest] = useState(false);

  // A quiz can be deleted or moved while the list is open.
  const place = placeId ? index.byId.get(placeId) : undefined;
  const mix = mixIds.flatMap((id) => index.byId.get(id) ?? []);
  const isSearch = Boolean(query.trim());
  const nodes = useMemo(
    () => (isSearch ? searchDecks(index, query) : (place?.children ?? index.tops)),
    [index, isSearch, query, place],
  );
  const lastPage = Math.max(0, Math.ceil(nodes.length / pageSize) - 1);
  const first = Math.min(page, lastPage) * pageSize;
  const shown = nodes.slice(first, first + pageSize);

  const open = (node: DeckNode | null) => {
    setPlaceId(node?.deck._id ?? null);
    setQuery('');
    setPage(0);
  };
  /** Whether a quiz above this one is in the mix. */
  const isInMixed = (node: DeckNode) => mix.some(({ deck }) => deck._id !== node.deck._id && isWithin(node, deck._id));
  const toggle = (node: DeckNode) => setMixIds(toggleInMix(mix, node).map(({ deck }) => deck._id));
  const checkbox = (node: DeckNode) => {
    const isOwn = mix.some((other) => other.deck._id === node.deck._id);
    const isCovered = isInMixed(node);
    return (
      <input
        type="checkbox"
        className="checkbox checkbox-primary checkbox-sm shrink-0"
        aria-label={`Choose ${node.deck.title}`}
        checked={isOwn || isCovered}
        disabled={isCovered}
        onChange={() => toggle(node)}
      />
    );
  };
  const start = () => {
    setMixIds([]);
    setIsConquest(false);
    onStart(`${mix.map(({ deck }) => deck.name).join('+')}${isConquest ? ' conquest' : ''}`);
  };

  return (
    <div>
      {index.byId.size > pageSize && (
        <label className="input input-sm mb-2 w-full focus-within:input-primary">
          <Search className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search the quizzes"
            placeholder={`Search ${index.byId.size.toLocaleString()} quizzes`}
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
      )}
      {place && !isSearch && (
        <div className="flex items-center gap-2 border-b border-base-content/10 pb-2">
          <label className="flex cursor-pointer items-center self-stretch pr-1">{checkbox(place)}</label>
          <nav aria-label="Place" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 text-sm">
            <button type="button" className="link link-hover" onClick={() => open(null)}>
              All
            </button>
            {nodesAbove(place).map((node) => (
              <span key={node.deck._id} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                <button type="button" className="link link-hover text-left break-words" lang={deckLang(node.deck)} onClick={() => open(node)}>
                  {node.deck.title}
                </button>
              </span>
            ))}
            <span className="flex min-w-0 items-center gap-1 font-semibold" aria-current="page" lang={deckLang(place.deck)}>
              <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              {place.deck.title}
            </span>
          </nav>
          <span className="shrink-0 text-xs text-base-content/70">{sizeText(place)}</span>
          {renderMenu?.(place)}
        </div>
      )}
      {!shown.length && (
        <p className="py-6 text-center text-base-content/70">{isSearch ? 'No quiz with these words.' : 'No quizzes in this one.'}</p>
      )}
      <ul className="divide-y divide-base-content/10">
        {shown.map((node) => {
          const { deck, children } = node;
          const path = isSearch ? pathText(nodesAbove(node)) : '';
          const text = (
            <span className="min-w-0 flex-1">
              <span className="block break-words" lang={deckLang(deck)}>{deck.title}</span>
              <span className="block text-xs break-words text-base-content/70">
                {path && `${path}, `}
                {[sizeText(node), reviewText(node, reviews, today)].filter(Boolean).join(', ')}
              </span>
            </span>
          );
          return (
            <li key={deck._id} className="flex min-h-12 items-center py-1">
              {children.length ? (
                <>
                  <label className="flex cursor-pointer items-center self-stretch pr-3">{checkbox(node)}</label>
                  <button
                    type="button"
                    aria-label={`Open ${deck.title}`}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 self-stretch rounded-field text-left hover:bg-base-content/5"
                    onClick={() => open(node)}
                  >
                    {text}
                    <ChevronRight className="mr-2 h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <label
                  className={`flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-field ${isInMixed(node) ? '' : 'cursor-pointer hover:bg-base-content/5'}`}
                >
                  {checkbox(node)}
                  {text}
                </label>
              )}
              <LessonButton deckId={deck._id} title={deck.title} />
              {renderMenu?.(node)}
            </li>
          );
        })}
      </ul>
      {nodes.length > pageSize && (
        <div className="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
          <span className="text-sm text-base-content/70" role="status">
            {(first + 1).toLocaleString()} to {(first + shown.length).toLocaleString()} of {nodes.length.toLocaleString()}
          </span>
          <div className="join">
            <button
              type="button"
              className="join-item btn btn-sm"
              aria-label="Previous quizzes"
              disabled={!first}
              onClick={() => setPage(first / pageSize - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="join-item btn btn-sm"
              aria-label="Next quizzes"
              disabled={first + pageSize >= nodes.length}
              onClick={() => setPage(first / pageSize + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      {mix.length > 0 && (
        <section aria-label="Chosen quizzes" className="sticky bottom-2 z-10 mt-2 rounded-box border border-primary bg-base-200 p-3">
          <ul className="flex max-h-32 flex-wrap gap-2 overflow-y-auto">
            {mix.map((node) => (
              <li key={node.deck._id}>
                <button
                  type="button"
                  className="badge h-auto min-h-6 cursor-pointer gap-1 badge-soft badge-primary"
                  aria-label={`Remove ${node.deck.title}`}
                  title={pathText([...nodesAbove(node), node])}
                  onClick={() => toggle(node)}
                >
                  {node.deck.name}
                  <X className="h-3 w-3 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={start}
            >
              <Play className="h-4 w-4" />
              {mix.length > 1 ? 'Start mix' : 'Start'}
            </Button>
            <Button size="sm" appearance="ghost" onClick={() => setMixIds([])}>
              Clear
            </Button>
            <span className="text-sm text-base-content/70">{mixText(mix)}</span>
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="toggle toggle-primary toggle-sm"
                checked={isConquest}
                onChange={(event) => setIsConquest(event.target.checked)}
              />
              Conquest
            </label>
          </div>
        </section>
      )}
    </div>
  );
}
