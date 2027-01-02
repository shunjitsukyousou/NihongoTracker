import { useEffect, useState } from 'react';
import { useIsFetching, useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Check, ChevronDown, ChevronRight, Circle, Dices, Languages, ListChecks, ListOrdered, Snowflake, Trophy } from 'lucide-react';
import { getImmersionListFn } from '../api/trackerApi';
import ImmersionListBatchActions from '../components/ImmersionListBatchActions';
import ColdTitlesModal from '../components/list/ColdTitlesModal';
import ListCard from '../components/list/ListCard';
import { listFacets } from '../components/list/listFacets';
import ListFilterRail, { type ListTool } from '../components/list/ListFilterRail';
import ListRow from '../components/list/ListRow';
import type { ListSelection } from '../components/list/listSelection';
import ListTable from '../components/list/ListTable';
import ListToolbar from '../components/list/ListToolbar';
import { LIST_VIEWS, type ListView } from '../components/list/listViews';
import UpNextModal from '../components/list/UpNextModal';
import RandomPickModal from '../components/RandomPickModal';
import type { MenuAction } from '../components/ui/ActionMenu';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import { MEDIA_STATUS_LABELS } from '../constants/labels';
import { MEDIA_STATUS_CONFIG } from '../constants/mediaStatusConfig';
import { useTitleMatches } from '../hooks/useTitleMatches';
import type { IImmersionList, IMediaDocument } from '../types';
import { downloadFile } from '../utils/downloadFile';
import { coldTitles, mediaSelectionKey, type StatusFilter } from '../utils/immersionList';
import { DEFAULT_LIST_SORT, listSortText, parseListSort, sortTitles } from '../utils/listTable';
import { plural } from '../utils/plural';
import { tierListText } from '../utils/tierList';
import {
  filterTitles, LISTED_TYPES, readTitleFilter, titlesByStatus, WHOLE_LIST, writeTitleFilter, type TitleFilter,
} from '../utils/titleFilter';

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]';
const FRAME = 'container mx-auto flex items-start gap-8 px-4 pb-10 pt-3';

function ListSkeleton() {
  return (
    <div className={FRAME}>
      <div className="skeleton hidden h-96 w-52 shrink-0 rounded-box lg:block" />
      <div className="min-w-0 flex-1 space-y-6 py-3">
        <div className="skeleton h-10 w-full" />
        <div className={GRID}>
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="skeleton aspect-[3/4] w-full rounded-box" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ListScreen() {
  const { username = '' } = useParams<{ username: string }>();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [filter, setFilter] = useState(() => readTitleFilter(searchParams));
  const [sort, setSort] = useState(() => parseListSort(searchParams.get('order')));
  const [view, setView] = useState<ListView>(() => LIST_VIEWS.find(({ value }) => value === searchParams.get('view'))?.value ?? 'grid');
  const [folded, setFolded] = useState<ReadonlySet<StatusFilter>>(new Set());
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(new Set());
  const [isBusy, setIsBusy] = useState(false);
  const [dialog, setDialog] = useState<'cold' | 'upNext' | 'pick' | null>(null);
  const [openedAt] = useState(Date.now);

  const isTitleMatch = useTitleMatches(search);
  const isMatching = useIsFetching({ queryKey: ['titleMatches'] }) > 0;
  const query = useQuery<IImmersionList>({
    queryKey: ['ImmersionList', username],
    queryFn: () => getImmersionListFn(username),
    enabled: !!username,
    staleTime: 30 * 1000,
    meta: { silentError: true },
  });

  useEffect(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search);
    writeTitleFilter(params, filter);
    if (view !== 'grid') params.set('view', view);
    if (listSortText(sort) !== listSortText(DEFAULT_LIST_SORT)) params.set('order', listSortText(sort));
    const address = params.toString();
    if (address === window.location.search.replace(/^\?/, '')) return;
    // The router keeps the key and the index of the entry in the state.
    // Without them, Back asks nothing about a draft, and this page loses its scroll position.
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${address ? `?${address}` : ''}`);
  }, [search, filter, view, sort]);

  if (query.isLoading) return <ListSkeleton />;
  if (!query.data)
    return (
      <div className="container mx-auto px-4 py-8">
        <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </div>
    );

  const list = query.data;
  const all: IMediaDocument[] = LISTED_TYPES.flatMap((type) => list[type] ?? []);
  const found = search.trim() ? all.filter((item) => isTitleMatch(item.type, item.contentId)) : all;
  const shown = sortTitles(filterTitles(found, filter), sort);
  const elsewhere = search.trim() && !isMatching ? found.length - shown.length : 0;
  const facets = listFacets(all, found, filter);
  const change = (values: Partial<TitleFilter>) => setFilter((before) => ({ ...before, ...values }));

  const cold = coldTitles(all, openedAt);
  const selectedMedia = all.filter((item) => selectedKeys.has(mediaSelectionKey(item)));
  const shownKeys = new Set(shown.map(mediaSelectionKey));
  const selection: ListSelection = {
    isOn: isSelecting,
    isBusy,
    has: (media) => selectedKeys.has(mediaSelectionKey(media)),
    toggle: (media) => {
      if (isBusy) return;
      const key = mediaSelectionKey(media);
      setSelectedKeys((before) => {
        const next = new Set(before);
        if (!next.delete(key)) next.add(key);
        return next;
      });
    },
  };

  const tierList = tierListText(shown);
  const copyTierList = async () => {
    const amount = `${tierList.count} ${plural(tierList.count, 'score', 'scores')}`;
    const place = 'Paste them in the tier list app: Markdown, Import.';
    try {
      // The page of a phone has no clipboard, so the text is a file there.
      if (!navigator.clipboard) throw new Error('No clipboard');
      await navigator.clipboard.writeText(tierList.text);
      toast.success(`Copied ${amount}. ${place}`);
    } catch {
      downloadFile(new Blob([tierList.text], { type: 'text/markdown' }), 'scores.md');
      toast.success(`Saved ${amount} as a file. ${place}`);
    }
  };

  const tools: ListTool[] = [
    { label: 'Up next', icon: ListOrdered, onSelect: () => setDialog('upNext') },
    { label: 'Pick for me', icon: Dices, onSelect: () => setDialog('pick') },
    ...(cold.length ? [{ label: 'Going cold', icon: Snowflake, count: cold.length, onSelect: () => setDialog('cold') }] : []),
  ];
  const actions: MenuAction[] = [
    {
      label: 'Select titles',
      icon: ListChecks,
      disabled: isBusy,
      onSelect: () => {
        setSelectedKeys(new Set());
        setIsSelecting(true);
      },
    },
    ...(tierList.count ? [{ label: 'Copy scores for a tier list', icon: Trophy, onSelect: () => void copyTierList() }] : []),
  ];
  const languages = facets.find(({ key }) => key === 'language')?.options ?? [];
  const narrowActions: MenuAction[] = [
    ...LIST_VIEWS.filter(({ value }) => value !== view).map(({ value, label, icon }) => ({
      label: `Show as ${label.toLowerCase()}`, icon, onSelect: () => setView(value),
    })),
    ...languages.map(({ value, label, count, icon }) => ({
      label: `${label} (${count})`,
      icon: value === filter.language ? Check : icon ? Languages : Circle,
      onSelect: () => change({ language: value }),
    })),
    ...tools.map(({ label, count, ...tool }) => ({ ...tool, label: count ? `${label} (${count})` : label })),
  ];

  const isFiltered = search.trim() !== '' || filter.status !== 'all' || filter.type !== 'all' || filter.language !== 'all';
  const showAll = () => {
    setSearch('');
    setFilter(WHOLE_LIST);
  };

  return (
    <div className={FRAME}>
      <h1 className="sr-only">Immersion List</h1>
      <UpNextModal open={dialog === 'upNext'} onClose={() => setDialog(null)} />
      <ColdTitlesModal open={dialog === 'cold'} onClose={() => setDialog(null)} titles={cold} />
      {dialog === 'pick' && (
        <RandomPickModal
          onClose={() => setDialog(null)}
          username={username}
          media={filterTitles(all, { ...filter, status: 'all' })}
        />
      )}

      <ListFilterRail facets={facets} filter={filter} onChange={change} tools={tools} />

      <div className="min-w-0 flex-1">
        <ListToolbar
          search={search}
          onSearch={setSearch}
          media={shown}
          sort={sort}
          onSort={setSort}
          view={view}
          onView={setView}
          facets={facets}
          filter={filter}
          onFilter={change}
          actions={actions}
          narrowActions={narrowActions}
        />

        <div className="space-y-8 pt-2">
          {elsewhere > 0 && (
            <Button size="sm" appearance="outline" variant="primary" onClick={() => setFilter(WHOLE_LIST)}>
              {`${elsewhere} more ${plural(elsewhere, 'match', 'matches')} in the rest of your list`}
            </Button>
          )}

          {shown.length === 0 ? (
            elsewhere === 0 && (
              <div className="surface px-6 py-12 text-center">
                <p className="mb-4 font-semibold">{all.length ? 'No titles here.' : 'Your list is empty. Log a title to add it here.'}</p>
                {all.length > 0 && isFiltered && <Button variant="primary" onClick={showAll}>Show the whole list</Button>}
              </div>
            )
          ) : view === 'table' ? (
            <ListTable
              media={shown}
              sort={sort}
              onSort={setSort}
              selectionMode={isSelecting}
              selectedKeys={selectedKeys}
              onToggleSelection={selection.toggle}
              batchBusy={isBusy}
            />
          ) : (
            titlesByStatus(shown).map(({ status, titles }) => {
              const { icon: Icon, textClass } = status === 'unset' ? { icon: Circle, textClass: 'text-base-content/70' } : MEDIA_STATUS_CONFIG[status];
              const isOpen = !folded.has(status);
              const Chevron = isOpen ? ChevronDown : ChevronRight;
              return (
                <section key={status} aria-label={MEDIA_STATUS_LABELS[status]}>
                  <h2 className="mb-3">
                    <button
                      type="button"
                      className="flex cursor-pointer items-center gap-2 py-1 text-lg font-bold"
                      aria-expanded={isOpen}
                      onClick={() => setFolded((before) => {
                        const next = new Set(before);
                        if (!next.delete(status)) next.add(status);
                        return next;
                      })}
                    >
                      <Icon className={`h-5 w-5 ${textClass}`} aria-hidden="true" />
                      {MEDIA_STATUS_LABELS[status]}
                      <span className="text-sm font-normal tabular-nums text-base-content/70">{titles.length}</span>
                      <Chevron className="h-4 w-4 text-base-content/70" aria-hidden="true" />
                    </button>
                  </h2>
                  {isOpen && (view === 'grid' ? (
                    <div className={GRID}>
                      {titles.map((item) => <ListCard key={mediaSelectionKey(item)} media={item} selection={selection} />)}
                    </div>
                  ) : (
                    <ul className="surface divide-y divide-base-content/10 overflow-hidden">
                      {titles.map((item) => <ListRow key={mediaSelectionKey(item)} media={item} selection={selection} />)}
                    </ul>
                  ))}
                </section>
              );
            })
          )}

          {isSelecting && (
            <ImmersionListBatchActions
              username={username}
              selectedMedia={selectedMedia}
              hiddenCount={selectedMedia.filter((item) => !shownKeys.has(mediaSelectionKey(item))).length}
              onSelectShown={() => setSelectedKeys((before) => new Set([...before, ...shownKeys]))}
              onDone={() => {
                setIsSelecting(false);
                setSelectedKeys(new Set());
              }}
              onComplete={(keys) => setSelectedKeys((before) => new Set([...before].filter((key) => !keys.includes(key))))}
              onBusyChange={setIsBusy}
            />
          )}
        </div>
      </div>
    </div>
  );
}
