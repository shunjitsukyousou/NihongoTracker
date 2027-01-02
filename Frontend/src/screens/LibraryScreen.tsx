import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AppWindow, Check, CloudDownload, FolderSearch, Laptop, Layers, LayoutGrid, LayoutList, Monitor, Plus, TriangleAlert,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CUSTOM_PROGRAM, getDiskFn } from '../api/programsApi';
import LibraryCard from '../components/library/LibraryCard';
import LibraryRow from '../components/library/LibraryRow';
import LibraryToolbar, { type LibraryFacet } from '../components/library/LibraryToolbar';
import ListFilterRail, { type ListTool } from '../components/list/ListFilterRail';
import ListSection from '../components/list/ListSection';
import IgnoredGames from '../components/programs/IgnoredGames';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import Spinner, { PageLoader } from '../components/ui/Spinner';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { useLibrary } from '../hooks/useLibrary';
import { useLibraryActions } from '../hooks/useLibraryActions';
import { useTitleMatches } from '../hooks/useTitleMatches';
import { sizeText } from '../utils/gamesOnDisk';
import {
  filterLibrary, hasName, LIBRARY_PLACES, libraryAddress, libraryTypes, placeOf, readLibraryAddress, sortLibrary, thereLabel,
  totalBytes, WHOLE_LIBRARY, withDisk, type LibraryAddress, type LibraryFilter, type LibraryItem, type LibraryPlace, type LibraryWhere,
} from '../utils/library';
import { toggled } from '../utils/toggled';

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]';

const PLACES = {
  here: { label: 'On this computer', icon: Monitor, iconClass: 'text-success' },
  there: { label: '', icon: Laptop, iconClass: 'text-info' },
  none: { label: 'Not installed', icon: CloudDownload, iconClass: 'text-base-content/70' },
};

function facetsOf(all: LibraryItem[], found: LibraryItem[], filter: LibraryFilter): LibraryFacet[] {
  const count = (change: Partial<LibraryFilter>) => filterLibrary(found, { ...filter, ...change }).length;
  const where = (value: LibraryWhere, parts: Omit<LibraryFacet['options'][number], 'value' | 'count'>) =>
    ({ value, count: count({ where: value }), ...parts });
  return [
    {
      key: 'where',
      label: 'Where',
      options: [
        where('here', PLACES.here),
        where('there', { ...PLACES.there, label: thereLabel(all) }),
        where('none', PLACES.none),
        where('finished', { label: 'Finished here', icon: Check, iconClass: 'text-success' }),
        where('missing', { label: 'Not found', icon: TriangleAlert, iconClass: 'text-warning' }),
        where('all', { label: 'All', icon: Layers }),
      ],
    },
    {
      key: 'type',
      label: 'Type',
      options: [
        { value: 'all', count: count({ type: 'all' }), label: 'All types', icon: Layers },
        ...libraryTypes(all, filter.type).map((type) => {
          const parts = type === CUSTOM_PROGRAM
            ? { label: 'Custom names', icon: AppWindow, iconClass: 'text-base-content/70' }
            : { label: mediaTypeConfig(type).label, icon: mediaTypeConfig(type).icon, iconClass: mediaTypeConfig(type).color };
          return { value: type, count: count({ type }), ...parts };
        }),
      ],
    },
  ];
}

/** The games and the other programs of the owner, on all computers. */
export default function LibraryScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [address, setAddress] = useState(() => readLibraryAddress(searchParams));
  const [folded, setFolded] = useState<ReadonlySet<LibraryPlace>>(new Set());
  const { status, library } = useLibrary();
  const actions = useLibraryActions(status);
  const isTitleMatch = useTitleMatches(address.search);
  const disk = useQuery({
    queryKey: ['programs', 'disk'],
    queryFn: getDiskFn,
    enabled: Boolean(status),
    refetchInterval: ({ state }) => (state.data?.isCounting ? 2000 : false),
  });

  useEffect(() => {
    const text = libraryAddress(address);
    if (text === window.location.search.replace(/^\?/, '')) return;
    // The router keeps the key and the index of the entry in the state, so this keeps the state.
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${text ? `?${text}` : ''}`);
  }, [address]);

  if (library.isError)
    return (
      <div className="container mx-auto px-4 py-8">
        <QueryError error={library.error} onRetry={() => void library.refetch()} retrying={library.isFetching} />
      </div>
    );
  if (!status || !library.data) return <PageLoader />;

  const change = (values: Partial<LibraryAddress>) => setAddress((before) => ({ ...before, ...values }));
  const all = withDisk(library.data, disk.data);
  const found = address.search.trim()
    ? all.filter((item) => hasName(item, address.search) || (item.type !== CUSTOM_PROGRAM && isTitleMatch(item.type, item.mediaId)))
    : all;
  const shown = sortLibrary(filterLibrary(found, address), address.sort);
  const facets = facetsOf(all, found, address);
  const tools: ListTool[] = [
    { label: 'Add to library', icon: Plus, onSelect: () => actions.add() },
    { label: 'Find my games', icon: FolderSearch, onSelect: () => navigate('/library/find') },
  ];
  const otherView = address.isList ? { label: 'Show as grid', icon: LayoutGrid } : { label: 'Show as list', icon: LayoutList };

  return (
    <div className="container mx-auto flex items-start gap-5 px-4 pb-10 pt-3 lg:gap-8">
      <h1 className="sr-only">Library</h1>
      <ListFilterRail
        facets={facets}
        filter={address}
        onChange={(key, value) => change({ [key]: value })}
        tools={tools}
        className="hidden w-46 min-[700px]:block lg:w-52"
      />
      <div className="min-w-0 flex-1">
        <LibraryToolbar
          address={address}
          onChange={change}
          facets={facets}
          narrowActions={[...tools, { ...otherView, onSelect: () => change({ isList: !address.isList }) }]}
        />
        <div className="space-y-8 pt-2">
          {shown.length === 0 && (
            <div className="surface px-6 py-12 text-center">
              <p className="mb-4 font-semibold">{all.length ? 'Nothing here.' : 'Your library is empty. Add your first game.'}</p>
              {all.length ? (
                <Button variant="primary" onClick={() => change({ ...WHOLE_LIBRARY, search: '' })}>Show the whole library</Button>
              ) : (
                <Button variant="primary" onClick={() => actions.add()}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add to library
                </Button>
              )}
            </div>
          )}
          {LIBRARY_PLACES.map((place) => {
            const items = shown.filter((item) => placeOf(item) === place);
            if (items.length === 0) return null;
            const bytes = totalBytes(items);
            return (
              <ListSection
                key={place}
                {...PLACES[place]}
                label={place === 'there' ? thereLabel(all) : PLACES[place].label}
                count={
                  <>
                    {bytes ? `${items.length}, ${sizeText(bytes)}` : items.length}
                    {place === 'here' && disk.data?.isCounting && <Spinner size="xs" className="ml-2" label="Counting the space" />}
                  </>
                }
                isOpen={!folded.has(place)}
                onToggle={() => setFolded((before) => toggled(before, place))}
              >
                {address.isList ? (
                  <ul className="surface divide-y divide-base-content/10 overflow-hidden">
                    {items.map((item) => <LibraryRow key={item._id} entry={item} actions={actions} />)}
                  </ul>
                ) : (
                  <div className={GRID}>
                    {items.map((item) => <LibraryCard key={item._id} entry={item} actions={actions} />)}
                  </div>
                )}
              </ListSection>
            );
          })}
          <IgnoredGames />
        </div>
      </div>
      {actions.dialogs}
    </div>
  );
}
