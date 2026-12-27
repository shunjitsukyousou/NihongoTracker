import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  getImmersionListFn,
  updateMediaCompletionStatusFn,
  removeMediaFromImmersionListFn,
} from '../api/trackerApi';
import React, { useState, useEffect, useTransition } from 'react';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';

import { IMediaDocument, IImmersionList } from '../types';
import { useUserDataStore } from '../store/userData';
import DOMPurify from 'dompurify';

import {
  Search,
  ListFilter,
  LayoutGrid,
  LayoutList,
  Layers,
  TrendingUp,
  Bookmark,
  Play,
  Book,
  Gamepad,
  Video,
  TriangleAlert,
  Clapperboard,
  MonitorPlay,
  CircleCheck,
  Circle,
  Clock,
  Ban,
  Snowflake,
  Star,
  Plus,
  Filter,
  Table,
  Trash2,
  Dices,
  ListOrdered,
} from 'lucide-react';
import RandomPickModal from '../components/RandomPickModal';

import { convertBBCodeToHtml } from '../utils/utils';
import ColdTitlesModal from '../components/list/ColdTitlesModal';
import UpNextModal from '../components/list/UpNextModal';
import ListTable from '../components/list/ListTable';
import QuickLog from '../components/QuickLog';
import Button from '../components/ui/Button';
import DropdownSelect from '../components/ui/DropdownSelect';
import Spinner from '../components/ui/Spinner';
import ProgressBar from '../components/ProgressBar';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useTitleMatches } from '../hooks/useTitleMatches';
import { getMediaTypeColor, MEDIA_TYPE_CLASSES } from '../constants/mediaColors';
import { EPISODE_TYPES, getLogTypeLabel } from '../utils/logTypes';
import MultiSelectDropdown from '../components/ui/MultiSelectDropdown';
import ImmersionListBatchActions from '../components/ImmersionListBatchActions';
import {
  STATUS_FILTERS,
  coldTitles,
  getMediaStatus,
  mediaSelectionKey,
  parseStatusFilters,
  type StatusFilter,
} from '../utils/immersionList';
import { invalidateProgressQueries } from '../utils/logQueryInvalidation';
import {
  DEFAULT_LIST_SORT,
  LIST_COLUMNS,
  shownColumns,
  listSortText,
  nextListSort,
  parseListSort,
  sortTitles,
  type ListSort,
} from '../utils/listTable';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { tierListText } from '../utils/tierList';
import { downloadFile } from '../utils/downloadFile';
import { plural } from '../utils/plural';
import { repeatCountText, repeatingLabel } from '../utils/repeats';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';

type ViewMode = 'grid' | 'list' | 'table';
type SortOption = 'title' | 'type' | 'recent' | 'score';

interface MediaSelectionProps {
  selectionMode: boolean;
  selectedKeys: Set<string>;
  onToggleSelection: (media: IMediaDocument) => void;
  batchBusy: boolean;
}

type MediaStatusPayload = {
  mediaId: string;
  type: IMediaDocument['type'];
  status: 'completed' | 'dropped' | 'paused' | 'planning' | 'in_progress';
};

const STATUS_CONFIG: Record<
  'completed' | 'dropped' | 'paused' | 'planning' | 'in_progress',
  {
    label: string;
    badgeClass: string;
    buttonClass: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  completed: {
    label: 'Completed',
    badgeClass: 'badge-success',
    buttonClass: 'btn-success',
    icon: CircleCheck,
  },
  dropped: {
    label: 'Dropped',
    badgeClass: 'badge-error',
    buttonClass: 'btn-error',
    icon: Ban,
  },
  paused: {
    label: 'Paused',
    badgeClass: 'badge-warning',
    buttonClass: 'btn-warning',
    icon: Clock,
  },
  planning: {
    label: 'Planning',
    badgeClass: 'badge-info',
    buttonClass: 'btn-info',
    icon: Star,
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'badge-primary',
    buttonClass: 'btn-primary',
    icon: Play,
  },
};

const MEDIA_TYPE_ICONS: Record<string, typeof Play> = {
  anime: Play,
  manga: Book,
  'light-novel': Book,
  vn: Gamepad,
  game: Gamepad,
  video: Video,
  movie: Clapperboard,
  'tv show': MonitorPlay,
  book: Book,
  reading: Book,
};

function ListScreen() {
  const mediaTypeLabel = (type: string) => {
    return getLogTypeLabel(type) ?? type;
  };
  const { username } = useParams<{ username: string }>();
  const { user } = useUserDataStore();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const MEDIA_TYPES = [
    'anime',
    'manga',
    'light-novel',
    'vn',
    'game',
    'video',
    'movie',
    'tv show',
    'book',
    'reading',
  ];
  const sortOptions: SortOption[] = ['title', 'type', 'recent', 'score'];
  const viewOptions: ViewMode[] = ['grid', 'list', 'table'];

  const initialQuery = searchParams.get('q') ?? '';
  const initialSort = searchParams.get('sort');
  const initialView = searchParams.get('view');
  const initialProgress = searchParams.get('progress');
  const initialGrouped = searchParams.get('grouped');

  const initialFilterStr = searchParams.get('type');
  const initialTypes = initialFilterStr !== null
    ? initialFilterStr.split(',').filter((t) => MEDIA_TYPES.includes(t))
    : MEDIA_TYPES;

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const isTitleMatch = useTitleMatches(searchQuery);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(initialTypes);
  const [sortBy, setSortBy] = useState<SortOption>(
    sortOptions.includes(initialSort as SortOption)
      ? (initialSort as SortOption)
      : 'title',
  );
  const [tableSort, setTableSort] = useState<ListSort>(() => parseListSort(searchParams.get('order')));
  const [viewMode, setViewMode] = useState<ViewMode>(
    viewOptions.includes(initialView as ViewMode)
      ? (initialView as ViewMode)
      : 'grid',
  );
  const [selectedStatuses, setSelectedStatuses] = useState<StatusFilter[]>(() =>
    parseStatusFilters(initialProgress),
  );
  const SelectedTypeIcon = selectedTypes.length === 1
    ? MEDIA_TYPE_ICONS[selectedTypes[0]] ?? Filter
    : Filter;
  const SelectedStatusIcon = selectedStatuses.length === 1
    ? selectedStatuses[0] === 'unset'
      ? Circle
      : STATUS_CONFIG[selectedStatuses[0]].icon
    : CircleCheck;
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [grouped, setGrouped] = useState<boolean>(initialGrouped !== 'false');
  const [isPendingGroup, startGroupTransition] = useTransition();
  const [coldOpen, setColdOpen] = useState(false);
  const [openedAt] = useState(Date.now);
  const [upNextOpen, setUpNextOpen] = useState(false);
  const [randomPickOpen, setRandomPickOpen] = useState(false);
  const [pendingToggleId, setPendingToggleId] = useState<string | null>(null);

  const [selectedMediaForLog, setSelectedMediaForLog] =
    useState<IMediaDocument | null>(null);
  const [isQuickLogOpen, setIsQuickLogOpen] = useState(false);
  const [mediaToRemove, setMediaToRemove] = useState<IMediaDocument | null>(
    null,
  );
  const [removeWithLogs, setRemoveWithLogs] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();

    if (searchQuery.trim()) {
      params.set('q', searchQuery);
    }
    if (selectedTypes.length !== MEDIA_TYPES.length) {
      params.set('type', selectedTypes.join(','));
    }
    if (sortBy !== 'title') {
      params.set('sort', sortBy);
    }
    if (viewMode !== 'grid') {
      params.set('view', viewMode);
    }
    if (viewMode === 'table' && listSortText(tableSort) !== listSortText(DEFAULT_LIST_SORT)) {
      params.set('order', listSortText(tableSort));
    }
    if (selectedStatuses.length !== STATUS_FILTERS.length) {
      params.set('progress', selectedStatuses.join(','));
    }
    if (!grouped) {
      params.set('grouped', 'false');
    }

    const newSearch = params.toString();
    const currentSearch = window.location.search.replace(/^\?/, '');
    if (newSearch !== currentSearch) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${newSearch ? `?${newSearch}` : ''}`,
      );
    }
  }, [
    searchQuery,
    selectedTypes,
    sortBy,
    tableSort,
    viewMode,
    selectedStatuses,
    grouped,
    MEDIA_TYPES.length,
  ]);

  useEffect(() => {
    setSelectedKeys(new Set());
    setSelectionMode(false);
  }, [username, user?._id]);

  const onToggleSelection = (media: IMediaDocument) => {
    if (batchBusy) return;
    const key = mediaSelectionKey(media);
    setSelectedKeys((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const selectionProps = {
    selectionMode,
    selectedKeys,
    onToggleSelection,
    batchBusy,
  };

  const {
    data: immersionList,
    isLoading,
    error,
  } = useQuery<IImmersionList>({
    queryKey: ['ImmersionList', username],
    queryFn: () => getImmersionListFn(username!),
    enabled: !!username,
    staleTime: 30 * 1000,
  });

  const updateStatusMutation = useMutation({
    mutationFn: updateMediaCompletionStatusFn,
    onMutate: ({ mediaId, type }: MediaStatusPayload) => {
      setPendingToggleId(`${type}:${mediaId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ImmersionList'] });
      if (username) {
        queryClient.invalidateQueries({ queryKey: ['recentLogs', username] });
      }
      invalidateProgressQueries(queryClient);
    },
    onError: (mutationError) => {
      console.error('Failed to update media status:', mutationError);
    },
    onSettled: () => {
      setPendingToggleId(null);
    },
  });

  const handleSetStatus = (
    media: IMediaDocument,
    newStatus: 'completed' | 'dropped' | 'paused' | 'planning' | 'in_progress',
  ) => {
    if (batchBusy) return;
    updateStatusMutation.mutate({
      mediaId: media.contentId,
      type: media.type,
      status: newStatus,
    });
  };

  const removeMediaMutation = useMutation({
    mutationFn: removeMediaFromImmersionListFn,
    onSuccess: (data) => {
      // Logs were deleted, so XP/streaks/stats change too: refresh broadly
      void queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey) &&
          query.queryKey.some(
            (key) =>
              key === 'logs' || key === 'user' || key === 'ImmersionList',
          ),
      });
      if (username) {
        void queryClient.invalidateQueries({
          queryKey: ['recentLogs', username],
        });
      }
      invalidateProgressQueries(queryClient);

      toast.success(
        data.deletedLogs > 0
          ? `Removed from your list (${data.deletedLogs} log${
              data.deletedLogs === 1 ? '' : 's'
            } deleted)`
          : 'Removed from your list. Your logs were kept.',
      );
      setMediaToRemove(null);
      setRemoveWithLogs(false);
    },
    onError: (mutationError) => {
      toast.error(
        mutationError instanceof AxiosError
          ? (mutationError.response?.data?.message ??
              'Failed to remove media from your list')
          : 'Failed to remove media from your list',
      );
    },
  });

  const handleRemoveMedia = (media: IMediaDocument) => {
    if (batchBusy) return;
    setRemoveWithLogs(false);
    setMediaToRemove(media);
  };

  const closeRemoveModal = () => {
    setMediaToRemove(null);
    setRemoveWithLogs(false);
  };

  const confirmRemoveMedia = () => {
    if (!mediaToRemove) return;
    removeMediaMutation.mutate({
      mediaId: mediaToRemove.contentId,
      type: mediaToRemove.type,
      deleteLogs: removeWithLogs,
    });
  };

  const allMedia = (() => {
    if (!immersionList) return [];

    return [
      ...immersionList.anime.map((item) => ({
        ...item,
        category: 'anime' as const,
      })),
      ...immersionList.manga.map((item) => ({
        ...item,
        category: 'manga' as const,
      })),
      ...immersionList['light-novel'].map((item) => ({
        ...item,
        category: 'light-novel' as const,
      })),
      ...immersionList.vn.map((item) => ({ ...item, category: 'vn' as const })),
      ...immersionList.game.map((item) => ({
        ...item,
        category: 'game' as const,
      })),
      ...immersionList.video.map((item) => ({
        ...item,
        category: 'video' as const,
      })),
      ...(immersionList.movie || []).map((item) => ({
        ...item,
        category: 'movie' as const,
      })),
      ...(immersionList['tv show'] || []).map((item) => ({
        ...item,
        category: 'tv show' as const,
      })),
      ...(immersionList.book || []).map((item) => ({
        ...item,
        category: 'book' as const,
      })),
      ...(immersionList.reading || []).map((item) => ({
        ...item,
        category: 'reading' as const,
      })),
    ];
  })();

  const cold = coldTitles(allMedia, openedAt);

  const filteredAndSortedMedia = (() => {
    let filtered = allMedia;

    if (searchQuery.trim()) {
      filtered = filtered.filter((item) =>
        isTitleMatch(item.type, item.contentId),
      );
    }

    if (selectedTypes.length !== MEDIA_TYPES.length) {
      filtered = filtered.filter((item) => selectedTypes.includes(item.type));
    }

    if (selectedStatuses.length !== STATUS_FILTERS.length) {
      filtered = filtered.filter((item) =>
        selectedStatuses.includes(getMediaStatus(item)),
      );
    }

    if (viewMode === 'table') return sortTitles(filtered, tableSort);

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return (a.title.contentTitleNative || '').localeCompare(
            b.title.contentTitleNative || '',
          );
        case 'type':
          return a.type.localeCompare(b.type);
        case 'recent': {
          const dateA = a.lastLogDate ? new Date(a.lastLogDate).getTime() : 0;
          const dateB = b.lastLogDate ? new Date(b.lastLogDate).getTime() : 0;
          return dateB - dateA;
        }
        case 'score':
          return (b.score ?? 0) - (a.score ?? 0) || getMediaDisplayTitle(a).localeCompare(getMediaDisplayTitle(b));
        default:
          return 0;
      }
    });

    return filtered;
  })();

  const groupedMedia = (() => {
    // The table has one order for all titles.
    const shouldGroup = grouped && !searchQuery.trim() && viewMode !== 'table';

    if (!shouldGroup) {
      return { ungrouped: filteredAndSortedMedia };
    }

    const groups: Record<string, (IMediaDocument & { category: string })[]> =
      {};
    const typeOrder = [
      'anime',
      'manga',
      'light-novel',
      'vn',
      'game',
      'video',
      'movie',
      'tv show',
      'book',
      'reading',
    ];

    filteredAndSortedMedia.forEach((item) => {
      if (!groups[item.type]) {
        groups[item.type] = [];
      }
      groups[item.type].push(item);
    });

    const orderedGroups: Record<
      string,
      (IMediaDocument & { category: string })[]
    > = {};
    typeOrder.forEach((type) => {
      if (groups[type] && groups[type].length > 0) {
        orderedGroups[type] = groups[type];
      }
    });

    return orderedGroups;
  })();

  const stats = (() => {
    const totalCount = allMedia.length;
    const filteredCount = filteredAndSortedMedia.length;
    return { totalCount, filteredCount };
  })();

  const selectedMedia = allMedia.filter((media) =>
    selectedKeys.has(mediaSelectionKey(media)),
  );
  const visibleSelectedCount = filteredAndSortedMedia.filter((media) =>
    selectedKeys.has(mediaSelectionKey(media)),
  ).length;

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedTypes(MEDIA_TYPES);
    setSelectedStatuses([...STATUS_FILTERS]);
  };

  const handleOpenQuickLog = (media: IMediaDocument) => {
    setSelectedMediaForLog(media);
    setIsQuickLogOpen(true);
  };

  const handleCloseQuickLog = () => {
    setIsQuickLogOpen(false);
    setSelectedMediaForLog(null);
  };

  const tierList = tierListText(filteredAndSortedMedia);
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

  if (isLoading) {
    return (
      <div className="min-h-screen bg-base-200">
        <div className="bg-base-100 border-b border-base-300 sticky top-(--site-header-offset) follow-site-header z-30">
          <div className="container mx-auto px-4 py-4">
            <div className="skeleton h-8 w-48 mb-3 rounded-lg" />
            <div className="flex gap-2">
              <div className="skeleton h-10 flex-1 rounded-lg" />
              <div className="skeleton h-10 w-24 rounded-lg" />
              <div className="skeleton h-10 w-24 rounded-lg" />
            </div>
          </div>
        </div>

        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-3 pb-2 mb-4 border-b border-base-300">
            <div className="skeleton w-9 h-9 rounded-lg" />
            <div>
              <div className="skeleton h-5 w-20 rounded mb-1" />
              <div className="skeleton h-3 w-14 rounded" />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6 mb-10">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="card surface">
                <div className="skeleton aspect-[3/4] w-full rounded-t-2xl rounded-b-none" />
                <div className="p-3 space-y-2">
                  <div className="skeleton h-4 w-full rounded" />
                  <div className="skeleton h-3 w-2/3 rounded" />
                  <div className="skeleton h-4 w-14 rounded-full" />
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 pb-2 mb-4 border-b border-base-300">
            <div className="skeleton w-9 h-9 rounded-lg" />
            <div>
              <div className="skeleton h-5 w-16 rounded mb-1" />
              <div className="skeleton h-3 w-12 rounded" />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="card surface">
                <div className="skeleton aspect-[3/4] w-full rounded-t-2xl rounded-b-none" />
                <div className="p-3 space-y-2">
                  <div className="skeleton h-4 w-full rounded" />
                  <div className="skeleton h-3 w-1/2 rounded" />
                  <div className="skeleton h-4 w-14 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center">
        <div className="alert alert-error max-w-md">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="stroke-current shrink-0 h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>Failed to load immersion list</span>
        </div>
      </div>
    );
  }

  return (
    <>

      {mediaToRemove && (
        <dialog className="modal modal-bottom sm:modal-middle modal-open">
          <div className="modal-box border border-error/20">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-full bg-error/10 text-error shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-lg">Remove from your list?</h3>
                <p className="text-sm text-base-content/70 mt-1 break-words" lang={titleLang(mediaToRemove)}>
                  {mediaToRemove.title.contentTitleNative}
                </p>
              </div>
            </div>

            <div className="py-4 space-y-3">
              {mediaToRemove.logCount ? (
                <>
                  <label className="label cursor-pointer justify-start gap-3 py-0">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-error checkbox-sm"
                      checked={removeWithLogs}
                      onChange={(e) => setRemoveWithLogs(e.target.checked)}
                      disabled={removeMediaMutation.isPending}
                    />
                    <span className="text-sm">
                      Also delete my {mediaToRemove.logCount} log
                      {mediaToRemove.logCount === 1 ? '' : 's'} for this media
                    </span>
                  </label>

                  {removeWithLogs ? (
                    <div role="alert" className="alert alert-warning">
                      <TriangleAlert className="h-5 w-5 shrink-0" />
                      <span className="text-sm">
                        This deletes{' '}
                        <span className="font-semibold">
                          {mediaToRemove.logCount} log
                          {mediaToRemove.logCount === 1 ? '' : 's'}
                        </span>
                        {mediaToRemove.totalXp
                          ? ` and ${Math.round(mediaToRemove.totalXp).toLocaleString()} XP`
                          : ''}
                        . Your level and streaks will be recalculated. You can
                        restore the logs from "Deleted logs" in the settings for
                        30 days.
                      </span>
                    </div>
                  ) : (
                    <p className="text-sm text-base-content/70">
                      Your logs and XP are kept; the media just stops showing in
                      your list. Logging it again brings it back.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-base-content/70">
                  This entry has no logs, only its status will be removed.
                </p>
              )}
            </div>

            <div className="modal-action">
              <button
                className="btn btn-ghost"
                onClick={closeRemoveModal}
                disabled={removeMediaMutation.isPending}
              >
                Cancel
              </button>
              <button
                className="btn btn-error gap-2"
                onClick={confirmRemoveMedia}
                disabled={removeMediaMutation.isPending}
              >
                {removeMediaMutation.isPending ? (
                  <Spinner size="xs" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Remove
              </button>
            </div>
          </div>
          <div
            className="modal-backdrop"
            onClick={() => !removeMediaMutation.isPending && closeRemoveModal()}
          ></div>
        </dialog>
      )}

      <UpNextModal open={upNextOpen} onClose={() => setUpNextOpen(false)} />
      <ColdTitlesModal open={coldOpen} onClose={() => setColdOpen(false)} titles={cold} />

      {randomPickOpen && (
        <RandomPickModal
          onClose={() => setRandomPickOpen(false)}
          username={username}
          media={allMedia.filter((item) => selectedTypes.includes(item.type))}
        />
      )}

      {selectedMediaForLog && (
        <QuickLog
          open={isQuickLogOpen}
          onClose={handleCloseQuickLog}
          media={selectedMediaForLog}
          onLogged={() => {
            queryClient.invalidateQueries({
              queryKey: ['recentLogs', username],
            });
            queryClient.invalidateQueries({
              queryKey: ['ImmersionList', username],
            });
          }}
        />
      )}

      <div className="min-h-screen bg-base-200">
        <div className="container mx-auto px-4 mt-4 relative z-30">
          <div className="card surface relative">
            <div className="card-body p-6">
              <div className="flex flex-col gap-4">
                <div className="w-full">
                  <label className="input flex items-center gap-2">
                    <Search className="w-5 h-5 opacity-70" />
                    <input
                      type="text"
                      className="grow"
                      placeholder="Search by title, romaji, or english..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-center sm:justify-between">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 flex-1 min-w-0">
                    <MultiSelectDropdown
                      label={
                        <>
                          <SelectedTypeIcon className="w-4 h-4 shrink-0" />
                          {selectedTypes.length === 0
                            ? 'No Types'
                            : selectedTypes.length === MEDIA_TYPES.length
                              ? 'All Types'
                              : selectedTypes.length === 1
                                ? mediaTypeLabel(selectedTypes[0])
                                : `${selectedTypes.length} Types`}
                        </>
                      }
                      value={selectedTypes}
                      onChange={setSelectedTypes}
                      options={MEDIA_TYPES.map((type) => {
                        const TypeIcon = MEDIA_TYPE_ICONS[type] ?? Bookmark;
                        return {
                          value: type,
                          checkboxColor: getMediaTypeColor(type),
                          label: (
                            <span className="flex items-center gap-3">
                              <TypeIcon
                                aria-hidden="true"
                                className={`w-4 h-4 shrink-0 ${MEDIA_TYPE_CLASSES[type].color}`}
                              />
                              {mediaTypeLabel(type)}
                            </span>
                          ),
                        };
                      })}
                      selectAllLabel="Select All"
                      selectNoneLabel="Select None"
                    />
                    <MultiSelectDropdown
                      label={
                        <>
                          <SelectedStatusIcon className="w-4 h-4 shrink-0" />
                          {`Status: ${selectedStatuses.length === 0 ? 'No statuses' : selectedStatuses.length === STATUS_FILTERS.length ? 'All' : selectedStatuses.length === 1 ? selectedStatuses[0] === 'unset' ? 'No status' : STATUS_CONFIG[selectedStatuses[0]] .label : `${selectedStatuses.length} statuses`}`}
                        </>
                      }
                      value={selectedStatuses}
                      onChange={(values) =>
                        setSelectedStatuses(values as StatusFilter[])
                      }
                      options={STATUS_FILTERS.map((value) => {
                        const StatusIcon = value === 'unset'
                          ? Circle
                          : STATUS_CONFIG[value].icon;
                        return {
                          value,
                          label: (
                            <span className="flex items-center gap-3">
                              <StatusIcon aria-hidden="true" className="w-4 h-4 shrink-0" />
                              {value === 'unset'
                                ? 'No status'
                                : STATUS_CONFIG[value].label}
                            </span>
                          ),
                        };
                      })}
                      selectAllLabel="Select All"
                      selectNoneLabel="Select None"
                    />

                    <div className="dropdown dropdown-end sm:dropdown-start flex-1 sm:flex-none relative z-40 focus-within:z-[60]">
                      <div
                        tabIndex={0}
                        role="button"
                        className="btn btn-outline gap-2 w-full sm:w-auto justify-start"
                      >
                        <ListFilter className="w-4 h-4" />
                        {`Sort: ${viewMode === 'table' ? LIST_COLUMNS[tableSort.column].label : sortBy === 'title' ? 'Title' : sortBy === 'type' ? 'Type' : sortBy === 'score' ? 'Score' : 'Recent'}`}
                      </div>
                      <ul
                        tabIndex={0}
                        className="dropdown-content z-50 menu p-2 surface-raised w-full sm:w-52"
                      >
                        {viewMode === 'table' ? shownColumns(filteredAndSortedMedia, tableSort.column).map((column) => (
                          <li key={column}>
                            <button
                              className={tableSort.column === column ? 'active' : ''}
                              onClick={() => setTableSort(nextListSort(tableSort, column))}
                            >
                              {LIST_COLUMNS[column].label}
                            </button>
                          </li>
                        )) : [
                          { value: 'title', label: 'By Title (A-Z)' },
                          { value: 'type', label: 'By Type' },
                          {
                            value: 'recent',
                            label: 'Recently Logged',
                          },
                          { value: 'score', label: 'By Score' },
                        ].map((option) => (
                          <li key={option.value}>
                            <button
                              className={
                                sortBy === option.value ? 'active' : ''
                              }
                              onClick={() =>
                                setSortBy(option.value as SortOption)
                              }
                            >
                              {option.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 sm:shrink-0">
                    <button
                      type="button"
                      className="btn btn-outline flex-1 sm:flex-none gap-2"
                      onClick={() => setUpNextOpen(true)}
                      title="Up next"
                    >
                      <ListOrdered className="w-4 h-4" />
                      <span className="hidden sm:inline">Up next</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline flex-1 sm:flex-none gap-2"
                      onClick={() => setRandomPickOpen(true)}
                      title="Pick for me"
                    >
                      <Dices className="w-4 h-4" />
                      <span className="hidden sm:inline">Pick for me</span>
                    </button>
                    <div className="join flex-1 sm:flex-none">
                      <button
                        className={`join-item btn btn-sm flex-1 sm:flex-none ${viewMode === 'grid' ? 'btn-primary' : 'btn-outline'}`}
                        aria-label="Grid"
                        aria-pressed={viewMode === 'grid'}
                        onClick={() => setViewMode('grid')}
                      >
                        <LayoutGrid className="w-4 h-4" />
                        <span className="sm:hidden ml-2">Grid</span>
                      </button>
                      <button
                        className={`join-item btn btn-sm flex-1 sm:flex-none ${viewMode === 'list' ? 'btn-primary' : 'btn-outline'}`}
                        aria-label="List"
                        aria-pressed={viewMode === 'list'}
                        onClick={() => setViewMode('list')}
                      >
                        <LayoutList className="w-4 h-4" />
                        <span className="sm:hidden ml-2">List</span>
                      </button>
                      <button
                        className={`join-item btn btn-sm flex-1 sm:flex-none ${viewMode === 'table' ? 'btn-primary' : 'btn-outline'}`}
                        aria-label="Table"
                        aria-pressed={viewMode === 'table'}
                        onClick={() => setViewMode('table')}
                      >
                        <Table className="w-4 h-4" />
                        <span className="sm:hidden ml-2">Table</span>
                      </button>
                    </div>
                    {viewMode !== 'table' && <button
                      className={`btn flex-1 sm:flex-none gap-2 ${grouped ? 'btn-active' : 'btn-outline'}`}
                      onClick={() =>
                        startGroupTransition(() => setGrouped((prev) => !prev))
                      }
                      title={grouped ? 'Ungroup by type' : 'Group by type'}
                    >
                      {isPendingGroup ? (
                        <Spinner size="xs" />
                      ) : (
                        <Layers className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">
                        {grouped ? 'Grouped' : 'Ungrouped'}
                      </span>
                    </button>}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between mt-4 pt-4 border-t">
                <p className="text-sm text-base-content/70">
                  {`Showing ${stats.filteredCount} of ${stats.totalCount} items`}
                  {searchQuery && ` for "${searchQuery}"`}
                </p>
                {cold.length > 0 && (
                  <Button appearance="ghost" size="sm" onClick={() => setColdOpen(true)}>
                    <Snowflake className="w-4 h-4 text-info" aria-hidden="true" />
                    {`${cold.length} going cold`}
                  </Button>
                )}
              </div>
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    appearance="outline"
                    size="sm"
                    disabled={
                      batchBusy ||
                      updateStatusMutation.isPending ||
                      removeMediaMutation.isPending
                    }
                    onClick={() => {
                      setSelectionMode((previous) => !previous);
                      setSelectedKeys(new Set());
                    }}
                  >
                    {selectionMode
                      ? 'Exit selection'
                      : 'Select items'}
                  </Button>
                  {tierList.count > 0 && (
                    <Button appearance="outline" size="sm" onClick={() => void copyTierList()}>
                      Copy scores for a tier list
                    </Button>
                  )}
                  {selectionMode && (
                    <>
                      <Button
                        appearance="outline"
                        size="sm"
                        disabled={
                          batchBusy || filteredAndSortedMedia.length === 0
                        }
                        onClick={() =>
                          setSelectedKeys(
                            (previous) =>
                              new Set([
                                ...previous,
                                ...filteredAndSortedMedia.map(
                                  mediaSelectionKey,
                                ),
                              ]),
                          )
                        }
                      >
                        Select visible
                      </Button>
                    </>
                  )}
                </div>
                {selectionMode && (
                  <ImmersionListBatchActions
                    username={username!}
                    selectedMedia={selectedMedia}
                    hiddenCount={selectedMedia.length - visibleSelectedCount}
                    statusOptions={Object.entries(STATUS_CONFIG).map(
                      ([value, config]) => ({
                        value: value as MediaStatusPayload['status'],
                        label: config.label,
                      }),
                    )}
                    onComplete={(keys) =>
                      setSelectedKeys(
                        (previous) =>
                          new Set(
                            [...previous].filter(
                              (key) => !keys.includes(key),
                            ),
                          ),
                      )
                    }
                    onBusyChange={setBatchBusy}
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="container mx-auto px-4 py-4">
          <div
            className={`relative transition-opacity duration-200 ${isPendingGroup ? 'opacity-50 pointer-events-none' : ''}`}
          >
            {isPendingGroup && (
              <div className="absolute inset-0 z-10 flex items-center justify-center">
                <Spinner size="md" className="text-primary" />
              </div>
            )}
            {Object.keys(groupedMedia).includes('ungrouped') ? (
              groupedMedia.ungrouped && groupedMedia.ungrouped.length === 0 ? (
                <div className="text-center py-20">
                  <div className="max-w-md mx-auto space-y-4">
                    <div className="w-24 h-24 mx-auto bg-base-300 rounded-full flex items-center justify-center">
                      <Bookmark className="w-12 h-12 text-base-content/70" />
                    </div>
                    <h3 className="text-2xl font-bold">No media found</h3>
                    <p className="text-base-content/70">
                      {searchQuery
                        ? `No media matches your search for "${searchQuery}". Try different keywords or filters.`
                        : selectedTypes.length !== MEDIA_TYPES.length ||
                            selectedStatuses.length !== STATUS_FILTERS.length
                          ? 'No media matches the selected filters.'
                          : 'Your library is empty. Log a title to add it here.'}
                    </p>
                    {(searchQuery ||
                      selectedTypes.length !== MEDIA_TYPES.length ||
                      selectedStatuses.length !== STATUS_FILTERS.length) && (
                      <button
                        className="btn btn-outline"
                        onClick={clearFilters}
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                </div>
              ) : viewMode === 'table' ? (
                <ListTable
                  media={filteredAndSortedMedia}
                  sort={tableSort}
                  onSort={setTableSort}
                  {...selectionProps}
                />
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">
                  {groupedMedia.ungrouped?.map((item) => (
                    <MediaCard
                      key={mediaSelectionKey(item)}
                      media={item}
                      {...selectionProps}
                      onSetStatus={handleSetStatus}
                      pendingToggleId={pendingToggleId}
                      onLogMedia={handleOpenQuickLog}
                      onRemoveMedia={handleRemoveMedia}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {groupedMedia.ungrouped?.map((item) => (
                    <MediaListItem
                      key={mediaSelectionKey(item)}
                      media={item}
                      {...selectionProps}
                      onSetStatus={handleSetStatus}
                      pendingToggleId={pendingToggleId}
                      onLogMedia={handleOpenQuickLog}
                      onRemoveMedia={handleRemoveMedia}
                    />
                  ))}
                </div>
              )
            ) : // Grouped view
            Object.keys(groupedMedia).length === 0 ? (
              <div className="text-center py-20">
                <div className="max-w-md mx-auto space-y-4">
                  <div className="w-24 h-24 mx-auto bg-base-300 rounded-full flex items-center justify-center">
                    <Bookmark className="w-12 h-12 text-base-content/70" />
                  </div>
                  <h3 className="text-2xl font-bold">No media found</h3>
                  <p className="text-base-content/70">
                    {selectedTypes.length !== MEDIA_TYPES.length ||
                    selectedStatuses.length !== STATUS_FILTERS.length
                      ? 'No media matches the selected filters.'
                      : 'Your library is empty. Log a title to add it here.'}
                  </p>
                  {(selectedTypes.length !== MEDIA_TYPES.length ||
                    selectedStatuses.length !== STATUS_FILTERS.length) && (
                    <Button appearance="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {Object.entries(groupedMedia).map(([type, mediaList]) => (
                  <MediaGroup
                    key={type}
                    {...selectionProps}
                    type={type}
                    mediaList={mediaList}
                    viewMode={viewMode}
                    count={mediaList.length}
                    onSetStatus={handleSetStatus}
                    pendingToggleId={pendingToggleId}
                    onLogMedia={handleOpenQuickLog}
                    onRemoveMedia={handleRemoveMedia}
                  />
                ))}
              </div>
            )}
          </div>
          {/* end pending overlay wrapper */}
        </div>
      </div>
    </>
  );
}

function ScoreBadge({ media }: { media: IMediaDocument }) {
  if (!media.score) return null;
  return (
    <span className="badge badge-ghost badge-sm shrink-0 gap-1 tabular-nums" aria-label={`Your score: ${media.score}`}>
      <Star className="h-3 w-3 text-warning" aria-hidden="true" />
      {media.score}
    </span>
  );
}

function EpisodeProgress({
  media,
  className = '',
}: {
  media: IMediaDocument;
  className?: string;
}) {
  const { formatNumber } = useDateFormatting();
  const total = media.episodes ?? 0;
  const current = media.totalEpisodes ?? 0;
  if (!EPISODE_TYPES.includes(media.type) || total <= 0 || current <= 0) {
    return null;
  }
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <ProgressBar progress={Math.min(current, total)} maxProgress={total} />
      <span className="text-xs text-base-content/70 whitespace-nowrap">
        {`${formatNumber(current)} / ${formatNumber(total)} episodes`}
      </span>
    </div>
  );
}

function MediaGroup({
  type,
  mediaList,
  viewMode,
  count,
  onSetStatus,
  pendingToggleId,
  onLogMedia,
  onRemoveMedia,
  ...selectionProps
}: MediaSelectionProps & {
  type: string;
  mediaList: (IMediaDocument & { category: string })[];
  viewMode: ViewMode;
  count: number;
  onSetStatus: (
    media: IMediaDocument,
    status: 'completed' | 'dropped' | 'paused' | 'planning' | 'in_progress',
  ) => void;
  pendingToggleId: string | null;
  onLogMedia: (media: IMediaDocument) => void;
  onRemoveMedia: (media: IMediaDocument) => void;
}) {
  const config = mediaTypeConfig(type as IMediaDocument['type']);
  const TypeIcon = config.icon;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 pb-2 border-b border-base-300">
        <div className={`p-2 rounded-lg bg-base-200 ${config.color}`}>
          <TypeIcon className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-xl font-bold">{config.label}</h2>
          <p className="text-sm text-base-content/70">
            {`${count} ${plural(count, 'item', 'items')}`}
          </p>
        </div>
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">
          {mediaList.map((item) => (
            <MediaCard
              key={mediaSelectionKey(item)}
              media={item}
              {...selectionProps}
              onSetStatus={onSetStatus}
              pendingToggleId={pendingToggleId}
              onLogMedia={onLogMedia}
              onRemoveMedia={onRemoveMedia}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {mediaList.map((item) => (
            <MediaListItem
              key={mediaSelectionKey(item)}
              media={item}
              {...selectionProps}
              onSetStatus={onSetStatus}
              pendingToggleId={pendingToggleId}
              onLogMedia={onLogMedia}
              onRemoveMedia={onRemoveMedia}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MediaCard({
  media,
  onSetStatus,
  pendingToggleId,
  onLogMedia,
  onRemoveMedia,
  selectionMode,
  selectedKeys,
  onToggleSelection,
  batchBusy,
}: MediaSelectionProps & {
  media: IMediaDocument & { category: string };
  onSetStatus: (
    media: IMediaDocument,
    status: 'completed' | 'dropped' | 'paused' | 'planning' | 'in_progress',
  ) => void;
  pendingToggleId: string | null;
  onLogMedia: (media: IMediaDocument) => void;
  onRemoveMedia: (media: IMediaDocument) => void;
}) {
  const mediaTypeLabel = (type: string) => {
    return getLogTypeLabel(type) ?? type;
  };
  const { user } = useUserDataStore();
  const { username } = useParams<{ username: string }>();
  const navigate = useNavigate();

  const handleCardClick = () => {
    if (selectionMode) {
      onToggleSelection(media);
      return;
    }
    navigate(`/${media.type}/${media.contentId}/${username}`);
  };

  const toggleKey = `${media.type}:${media.contentId}`;
  const isToggling = batchBusy || pendingToggleId === toggleKey;

  const typeConfig = {
    anime: {
      icon: Play,
      color: 'text-[#26b2f2]',
      bg: 'bg-[#26b2f2]/10',
      border: 'border-[#26b2f2]/30',
    },
    manga: {
      icon: Book,
      color: 'text-[#ee4466]',
      bg: 'bg-[#ee4466]/10',
      border: 'border-[#ee4466]/30',
    },
    'light-novel': {
      icon: Book,
      color: 'text-[#b34ce6]',
      bg: 'bg-[#b34ce6]/10',
      border: 'border-[#b34ce6]/30',
    },
    vn: {
      icon: Gamepad,
      color: 'text-[#3a70e4]',
      bg: 'bg-[#3a70e4]/10',
      border: 'border-[#3a70e4]/30',
    },
    game: {
      icon: Gamepad,
      color: 'text-[#59c94e]',
      bg: 'bg-[#59c94e]/10',
      border: 'border-[#59c94e]/30',
    },
    video: {
      icon: Video,
      color: 'text-[#2cc9a4]',
      bg: 'bg-[#2cc9a4]/10',
      border: 'border-[#2cc9a4]/30',
    },
    movie: {
      icon: Clapperboard,
      color: 'text-[#f77118]',
      bg: 'bg-[#f77118]/10',
      border: 'border-[#f77118]/30',
    },
    'tv show': {
      icon: MonitorPlay,
      color: 'text-[#f8b420]',
      bg: 'bg-[#f8b420]/10',
      border: 'border-[#f8b420]/30',
    },
    book: {
      icon: Book,
      color: 'text-[#7c6cf0]',
      bg: 'bg-[#7c6cf0]/10',
      border: 'border-[#7c6cf0]/30',
    },
    reading: {
      icon: Book,
      color: 'text-[#ec4899]',
      bg: 'bg-[#ec4899]/10',
      border: 'border-[#ec4899]/30',
    },
  };

  const config = typeConfig[media.type as keyof typeof typeConfig];
  const TypeIcon = config.icon;
  // YouTube channels have no status
  const hasStatus = media.type !== 'video';
  const currentStatus = hasStatus
    ? (media.mediaStatus ?? (media.isCompleted ? 'completed' : null))
    : null;
  const statusCfg = currentStatus ? STATUS_CONFIG[currentStatus] : null;
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);

  // `isolate` keeps the z-40 card controls below the z-40 app header.
  return (
    <div
      className={`card relative isolate focus-within:z-30 bg-base-100 shadow-sm transition-all duration-300 group cursor-pointer border ${isStatusMenuOpen ? '' : 'hover:shadow-lg'} ${config.border} ${selectionMode && selectedKeys.has(mediaSelectionKey(media)) ? 'ring-2 ring-primary' : ''}`}
      onClick={handleCardClick}
    >
      {selectionMode && (
        <label
          className="absolute top-2 left-2 z-40 surface p-2 cursor-pointer"
          onClick={(event) => event.stopPropagation()}
        >
          <input
            type="checkbox"
            className="checkbox checkbox-primary checkbox-sm"
            checked={selectedKeys.has(mediaSelectionKey(media))}
            disabled={batchBusy}
            onChange={() => onToggleSelection(media)}
            aria-label={`Select ${media.title.contentTitleNative}`}
          />
        </label>
      )}
      {!selectionMode && !hasStatus && (
        <button
          type="button"
          className="btn btn-ghost btn-xs btn-circle absolute top-2 right-2 z-40 bg-base-100/80 border-base-300 text-error"
          disabled={isToggling}
          onClick={(e) => {
            e.stopPropagation();
            onRemoveMedia(media);
          }}
          aria-label="Remove from list"
          title="Remove from list"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
      {/* Status dropdown button at the top right */}
      {!selectionMode && hasStatus && (
        <div
          className="dropdown dropdown-end absolute top-2 right-2 z-40"
          onClick={(e) => e.stopPropagation()}
          onFocusCapture={() => setIsStatusMenuOpen(true)}
          onBlurCapture={(event) => {
            const nextFocusedElement = event.relatedTarget;
            if (
              !(nextFocusedElement instanceof Node) ||
              !event.currentTarget.contains(nextFocusedElement)
            ) {
              setIsStatusMenuOpen(false);
            }
          }}
        >
          <button
            type="button"
            tabIndex={0}
            className={`btn btn-xs btn-circle ${statusCfg ? statusCfg.badgeClass.replace('badge-', 'btn-') : 'btn-ghost bg-base-100/80 border-base-300'}`}
            disabled={isToggling}
            aria-label="Set status"
          >
            {isToggling ? (
              <Spinner size="xs" />
            ) : statusCfg ? (
              <statusCfg.icon className="w-4 h-4" />
            ) : (
              <Circle className="w-4 h-4" />
            )}
          </button>
          <ul
            tabIndex={0}
            className="dropdown-content z-50 menu p-1 surface-raised w-36 text-sm"
          >
            {(
              Object.entries(STATUS_CONFIG) as [
                keyof typeof STATUS_CONFIG,
                (typeof STATUS_CONFIG)[keyof typeof STATUS_CONFIG],
              ][]
            ).map(([key, cfg]) => (
              <li key={key}>
                <button
                  className={`gap-2 ${currentStatus === key ? 'active' : ''}`}
                  onClick={() => onSetStatus(media, key)}
                >
                  <cfg.icon className="w-3 h-3" />
                  {cfg.label}
                </button>
              </li>
            ))}
            <li>
              <div className="divider my-1"></div>
            </li>
            <li>
              <button
                className="gap-2 text-error"
                onClick={() => onRemoveMedia(media)}
              >
                <Trash2 className="w-3 h-3" />
                Remove
              </button>
            </li>
          </ul>
        </div>
      )}

      <figure className="relative aspect-[3/4] overflow-hidden">
        {media.contentImage || media.coverImage ? (
          <img
            src={media.contentImage || media.coverImage}
            alt={media.title.contentTitleNative}
            className={`w-full h-full object-cover transition-transform duration-300 ${isStatusMenuOpen ? '' : 'group-hover:scale-105'} ${(media.type === 'vn' ? (media.isAdultImage ?? false) : media.isAdult) && user?.settings?.blurAdultContent ? 'filter blur-sm' : ''}`}
            loading="lazy"
          />
        ) : (
          <div
            className={`w-full h-full ${config.bg} flex items-center justify-center`}
          >
            <TypeIcon className={`w-12 h-12 ${config.color} opacity-50`} />
          </div>
        )}

        {statusCfg && (
          <div className="absolute bottom-2 left-2">
            <div className={`badge ${statusCfg.badgeClass} badge-sm gap-1`}>
              <statusCfg.icon className="w-3 h-3" /> {repeatingLabel(media) ?? statusCfg.label}
            </div>
          </div>
        )}

        {/* {media.isAdult && (
          <div className="absolute top-2 left-2">
            <div className="badge badge-error badge-sm">18+</div>
          </div>
        )} */}

        <div
          className={`absolute inset-0 bg-black/50 opacity-0 transition-opacity duration-300 flex items-center justify-center z-0 pointer-events-none ${isStatusMenuOpen || selectionMode ? '' : 'group-hover:opacity-100'}`}
        >
          <div className="text-white text-center p-4">
            <TrendingUp className="w-6 h-6 mx-auto mb-2" />
            <p className="text-sm font-medium">View Details</p>
          </div>
        </div>

        {!selectionMode && (
          <button
            type="button"
            className={`btn btn-primary btn-sm btn-circle absolute bottom-2 right-2 z-20 shadow-sm transition-opacity duration-300 ${isStatusMenuOpen ? 'pointer-events-none opacity-0' : 'opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100'}`}
            aria-label="Quick Log"
            onClick={(e) => {
              e.stopPropagation();
              onLogMedia(media);
            }}
            title="Quick Log"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </figure>

      <div className="card-body p-3 flex flex-col">
        <div className="flex-1 space-y-1">
          <h3
            className="font-bold text-sm leading-tight line-clamp-2"
            title={media.title.contentTitleNative}
            lang={titleLang(media)}
          >
            {media.title.contentTitleNative}
          </h3>

          {media.title.contentTitleEnglish && (
            <p
              className="text-xs text-base-content/70 line-clamp-1"
              title={media.title.contentTitleEnglish}
            >
              {media.title.contentTitleEnglish}
            </p>
          )}
        </div>

        <EpisodeProgress media={media} />

        <div className="pt-2 mt-auto flex items-center justify-between gap-2">
          <span
            className={`badge ${config.bg} ${config.color} badge-ghost badge-xs border-0`}
          >
            <TypeIcon className="w-3 h-3 mr-1" />
            {mediaTypeLabel(media.type)}
          </span>
          <ScoreBadge media={media} />
        </div>
      </div>
    </div>
  );
}

function MediaListItem({
  media,
  onSetStatus,
  pendingToggleId,
  onLogMedia,
  onRemoveMedia,
  selectionMode,
  selectedKeys,
  onToggleSelection,
  batchBusy,
}: MediaSelectionProps & {
  media: IMediaDocument & { category: string };
  onSetStatus: (
    media: IMediaDocument,
    status: 'completed' | 'dropped' | 'paused' | 'planning' | 'in_progress',
  ) => void;
  pendingToggleId: string | null;
  onLogMedia: (media: IMediaDocument) => void;
  onRemoveMedia: (media: IMediaDocument) => void;
}) {
  const mediaTypeLabel = (type: string) => {
    return getLogTypeLabel(type) ?? type;
  };
  const { username } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const toggleKey = `${media.type}:${media.contentId}`;
  const isToggling = batchBusy || pendingToggleId === toggleKey;

  const descriptionText = (() => {
    if (!media.description || media.description.length === 0) {
      return '';
    }

    const rawDescription =
      media.description.find((desc) => desc.language === 'eng')?.description ??
      media.description[0]?.description ??
      '';

    const normalizedSource = rawDescription
      .replace(/\r\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, ' ')
      .replace(/\u00a0/gi, ' ');

    const sourceWithoutQuoteMarkers = normalizedSource.replace(
      /(^|\n)\s*>+\s?/g,
      '$1',
    );

    if (!sourceWithoutQuoteMarkers.trim()) {
      return 'No description available';
    }

    let formattedDescription = sourceWithoutQuoteMarkers;

    if (
      /\[(b|i|u|s|url|img|spoiler|quote|code|list|\*)\b/i.test(
        sourceWithoutQuoteMarkers,
      )
    ) {
      formattedDescription = convertBBCodeToHtml(sourceWithoutQuoteMarkers);
    } else if (!/<[a-z][\s\S]*>/i.test(sourceWithoutQuoteMarkers)) {
      formattedDescription = sourceWithoutQuoteMarkers.replace(/\n+/g, '\n');
    }

    const normalizedDescription = formattedDescription
      .replace(/<br\s*\/?\s*>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<\/?(div|li)>/gi, '\n')
      .replace(/<\/?h[1-6][^>]*>/gi, '\n')
      .replace(/\r/g, '\n')
      .replace(/\n{3,}/g, '\n\n');

    const plainDescription = DOMPurify.sanitize(normalizedDescription, {
      ALLOWED_TAGS: [],
      ALLOWED_ATTR: [],
    });

    const withoutQuoteMarkers = plainDescription
      .replace(/(^|\n)\s*>+\s?/g, '$1')
      .replace(/(^|\n)\s*&gt;\s?/gi, '$1');

    return withoutQuoteMarkers
      .replace(/\\n/g, ' ')
      .replace(/[\s\u00A0]+/g, ' ')
      .trim();
  })();

  const handleCardClick = () => {
    if (selectionMode) {
      onToggleSelection(media);
      return;
    }
    navigate(`/${media.type}/${media.contentId}/${username}`);
  };

  const typeConfig = {
    anime: { icon: Play, color: 'text-[#26b2f2]', bg: 'bg-[#26b2f2]/10' },
    manga: { icon: Book, color: 'text-[#ee4466]', bg: 'bg-[#ee4466]/10' },
    'light-novel': {
      icon: Book,
      color: 'text-[#b34ce6]',
      bg: 'bg-[#b34ce6]/10',
    },
    vn: { icon: Gamepad, color: 'text-[#3a70e4]', bg: 'bg-[#3a70e4]/10' },
    game: { icon: Gamepad, color: 'text-[#59c94e]', bg: 'bg-[#59c94e]/10' },
    video: { icon: Video, color: 'text-[#2cc9a4]', bg: 'bg-[#2cc9a4]/10' },
    movie: {
      icon: Clapperboard,
      color: 'text-[#f77118]',
      bg: 'bg-[#f77118]/10',
    },
    'tv show': {
      icon: MonitorPlay,
      color: 'text-[#f8b420]',
      bg: 'bg-[#f8b420]/10',
    },
    book: {
      icon: Book,
      color: 'text-[#7c6cf0]',
      bg: 'bg-[#7c6cf0]/10',
    },
    reading: {
      icon: Book,
      color: 'text-[#ec4899]',
      bg: 'bg-[#ec4899]/10',
    },
  };

  const config = typeConfig[media.type as keyof typeof typeConfig];
  const TypeIcon = config.icon;
  // YouTube channels have no status
  const hasStatus = media.type !== 'video';
  const currentStatus = hasStatus
    ? (media.mediaStatus ?? (media.isCompleted ? 'completed' : null))
    : null;
  const statusCfg = currentStatus ? STATUS_CONFIG[currentStatus] : null;

  return (
    <div
      className={`card surface hover:shadow-lg transition-all duration-200 cursor-pointer ${selectionMode && selectedKeys.has(mediaSelectionKey(media)) ? 'ring-2 ring-primary' : ''}`}
      onClick={handleCardClick}
    >
      <div className="card-body p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-start">
          {selectionMode && (
            <label
              className="self-start p-2 cursor-pointer"
              onClick={(event) => event.stopPropagation()}
            >
              <input
                type="checkbox"
                className="checkbox checkbox-primary checkbox-sm"
                checked={selectedKeys.has(mediaSelectionKey(media))}
                disabled={batchBusy}
                onChange={() => onToggleSelection(media)}
                aria-label={`Select ${media.title.contentTitleNative}`}
              />
            </label>
          )}
          <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
            <div className="h-28 w-20 flex-shrink-0 overflow-hidden rounded-lg sm:h-20 sm:w-16">
              {media.contentImage || media.coverImage ? (
                <img
                  src={media.contentImage || media.coverImage}
                  alt={media.title.contentTitleNative}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div
                  className={`flex h-full w-full items-center justify-center ${config.bg}`}
                >
                  <TypeIcon className={`h-6 w-6 ${config.color} opacity-50`} />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="min-w-0 break-words text-base font-bold leading-tight sm:text-lg" lang={titleLang(media)}>
                  {media.title.contentTitleNative}
                </h3>
                {statusCfg && (
                  <span
                    className={`badge ${statusCfg.badgeClass} badge-sm shrink-0 gap-1`}
                  >
                    <statusCfg.icon className="h-3 w-3" />{' '}
                    {repeatingLabel(media) ?? statusCfg.label}
                  </span>
                )}
                {media.repeatCount ? (
                  <span className="badge badge-ghost badge-sm shrink-0">
                    {repeatCountText(media.type, media.repeatCount)}
                  </span>
                ) : null}
              </div>

              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span
                  className={`badge badge-sm gap-1 border-0 ${config.bg} ${config.color}`}
                >
                  <TypeIcon className="h-3 w-3" />
                  {mediaTypeLabel(media.type)}
                </span>
                <ScoreBadge media={media} />
                {media.episodes && !media.totalEpisodes ? (
                  <span className="badge badge-ghost badge-sm">
                    {media.episodes} episodes
                  </span>
                ) : null}
                {media.chapters ? (
                  <span className="badge badge-ghost badge-sm">
                    {media.chapters} chapters
                  </span>
                ) : null}
                {media.volumes ? (
                  <span className="badge badge-ghost badge-sm">
                    {media.volumes} volumes
                  </span>
                ) : null}
              </div>

              {media.title.contentTitleEnglish && (
                <p className="mb-2 break-words text-sm text-base-content/70">
                  {media.title.contentTitleEnglish}
                </p>
              )}

              {media.title.contentTitleRomaji && (
                <p className="mb-2 break-words text-xs text-base-content/70">
                  {media.title.contentTitleRomaji}
                </p>
              )}

              <EpisodeProgress media={media} className="mb-2 max-w-md" />

              {descriptionText && (
                <p
                  className="line-clamp-2 break-words text-sm text-base-content/70"
                  title={descriptionText}
                >
                  {descriptionText}
                </p>
              )}
            </div>
          </div>

          {!selectionMode && (
            <div
              className={
                hasStatus
                  ? 'grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-2 border-t border-base-300 pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] lg:flex lg:w-auto lg:shrink-0 lg:items-center lg:gap-1 lg:border-t-0 lg:pt-0'
                  : 'grid w-full grid-cols-2 gap-2 border-t border-base-300 pt-3 lg:flex lg:w-auto lg:shrink-0 lg:items-center lg:gap-1 lg:border-t-0 lg:pt-0'
              }
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                variant="primary"
                className="h-12 min-h-12 w-full gap-2 lg:btn-sm lg:btn-square lg:h-9 lg:min-h-9 lg:w-9"
                onClick={(e) => {
                  e.stopPropagation();
                  onLogMedia(media);
                }}
                title="Quick Log"
              >
                <Plus className="h-4 w-4" />
                <span className="lg:sr-only">Log</span>
              </Button>
              {hasStatus && (
                <DropdownSelect
                  value={currentStatus ?? ''}
                  disabled={isToggling}
                  aria-label="Set status"
                  aria-busy={isToggling}
                  className={`h-12 min-h-12 w-full min-w-0 gap-2 lg:btn-sm lg:h-9 lg:min-h-9 lg:w-44 ${statusCfg?.buttonClass ?? ''}`}
                  optionClassName="min-h-12 gap-2 lg:min-h-9"
                  onChange={(event) =>
                    onSetStatus(
                      media,
                      event.target.value as MediaStatusPayload['status'],
                    )
                  }
                >
                  <option value="" disabled>
                    <span className="flex items-center gap-2">
                      {isToggling ? (
                        <Spinner size="sm" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0" />
                      )}
                      Set status
                    </span>
                  </option>
                  {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                    <option key={key} value={key}>
                      <span className="flex items-center gap-2">
                        {isToggling && currentStatus === key ? (
                          <Spinner size="sm" />
                        ) : (
                          <cfg.icon className="h-4 w-4 shrink-0" />
                        )}
                        {cfg.label}
                      </span>
                    </option>
                  ))}
                </DropdownSelect>
              )}
              <Button
                variant="error"
                appearance="ghost"
                className={
                  hasStatus
                    ? 'col-span-2 h-12 min-h-12 w-full gap-2 sm:col-span-1 lg:btn-sm lg:btn-square lg:h-9 lg:min-h-9 lg:w-9'
                    : 'h-12 min-h-12 w-full gap-2 lg:btn-sm lg:btn-square lg:h-9 lg:min-h-9 lg:w-9'
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveMedia(media);
                }}
                title="Remove from list"
              >
                <Trash2 className="h-4 w-4" />
                <span className="lg:sr-only">Remove</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ListScreen;
