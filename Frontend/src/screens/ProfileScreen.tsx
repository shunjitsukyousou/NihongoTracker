import { Fragment, useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Clock,
  Funnel,
  ListFilter,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import { Link, useOutletContext } from 'react-router-dom';
import { getPinnedLogFn } from '../api/pinnedLogApi';
import { getUserLogsFn } from '../api/trackerApi';
import AchievementFeedItem from '../components/achievements/AchievementFeedItem';
import { BulkLogToolbar, SelectableLogRow } from '../components/BulkLogEdit';
import CurrentMedia from '../components/CurrentMedia';
import FavoriteCharacters from '../components/FavoriteCharacters';
import FavoriteMedia from '../components/FavoriteMedia';
import LogCard from '../components/LogCard';
import PlaylistBatchCard from '../components/PlaylistBatchCard';
import ActivityDays, { type ActivityEntry } from '../components/profile/ActivityDays';
import ProfileAchievements from '../components/profile/ProfileAchievements';
import ProfileGoals from '../components/profile/ProfileGoals';
import ProfileLevels from '../components/profile/ProfileLevels';
import ProfileTotals from '../components/profile/ProfileTotals';
import SideCard from '../components/profile/SideCard';
import StudyCalendar from '../components/profile/StudyCalendar';
import Button from '../components/ui/Button';
import QueryError from '../components/ui/QueryError';
import Spinner from '../components/ui/Spinner';
import { useAchievements } from '../hooks/useAchievements';
import { useTitleMatches } from '../hooks/useTitleMatches';
import { useToday } from '../hooks/useToday';
import SelectableStemLog from '../stem/components/SelectableStemLog';
import StemLogCard from '../stem/components/StemLogCard';
import StemSelectionBar from '../stem/components/StemSelectionBar';
import { useStemLogPages, useStemTopics } from '../stem/queries';
import type { StemLog } from '../stem/types';
import { useStemSelection } from '../stem/useStemSelection';
import { useUserDataStore } from '../store/userData';
import {
  AchievementCategory,
  AchievementRarity,
  ILog,
  OutletProfileContextType,
  ProfileWidgetId,
  UnifiedFeedFilter,
  UnifiedFeedItem,
} from '../types';
import { achievementDescription, achievementName } from '../utils/achievementText';
import { logDateRange, pickedDayText } from '../utils/logDateFilter';
import { getLogTypeLabel, typeOptions } from '../utils/logTypes';
import { dropdownKeys } from '../utils/menuKeys';
import { mixLogs } from '../utils/mixLogs';
import { sideCards, topRows } from '../utils/profileWidgets';

const NO_STEM_LOGS: StemLog[] = [];

const RARITY_ORDER: Record<AchievementRarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  secret: 5,
};

/** Module scope: key names, never text. */
const achievementCategoryOptions: Array<{
  value: 'all' | AchievementCategory;
  label: string;
}> = [
  { value: 'all', label: 'All Categories' },
  { value: 'streaks', label: 'Streaks' },
  { value: 'immersion', label: 'Immersion' },
  { value: 'milestone', label: 'Milestone' },
  { value: 'quiz', label: 'Quizzes' },
  { value: 'secret', label: 'Secret' },
];

const FILTER_TYPES = typeOptions([
  'anime',
  'manga',
  'light-novel',
  'reading',
  'vn',
  'game',
  'video',
  'movie',
  'tv show',
  'book',
  'audio',
  'anki',
  'quiz',
]);

function ProfileScreen() {
  const limit = 10;
  const { user, username } = useOutletContext<OutletProfileContextType>();
  const { user: loggedUser } = useUserDataStore();
  const weekStartsOn = loggedUser?.settings?.weekStartsOn ?? 1;
  const { today, zone } = useToday();
  const [searchTerm, setSearchTerm] = useState('');
  const isTitleMatch = useTitleMatches(searchTerm);
  const [filterType, setFilterType] = useState<
    | 'all'
    | 'stem'
    | 'anime'
    | 'manga'
    | 'light-novel'
    | 'reading'
    | 'vn'
    | 'game'
    | 'video'
    | 'movie'
    | 'tv show'
    | 'book'
    | 'audio'
    | 'anki'
    | 'quiz'
  >('all');
  const [achievementCategory, setAchievementCategory] = useState<
    'all' | AchievementCategory
  >('all');
  const [dateFilter, setDateFilter] = useState<
    'all' | 'today' | 'week' | 'month' | 'year' | 'custom'
  >('all');
  const [showUnknownDates, setShowUnknownDates] = useState(false);
  const [customStartDate, setCustomStartDate] = useState<Date | undefined>(
    undefined
  );
  const [customEndDate, setCustomEndDate] = useState<Date | undefined>(
    undefined
  );
  const [sortBy, setSortBy] = useState<
    | 'date'
    | 'xp'
    | 'episodes'
    | 'chars'
    | 'pages'
    | 'time'
    | 'readingSpeed'
    | 'rarity'
    | 'points'
  >('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [showFilters, setShowFilters] = useState(false);
  const typeName = filterType === 'all' ? 'All Types' : filterType === 'stem' ? 'STEM' : getLogTypeLabel(filterType);
  const [feedKind, setFeedKind] = useState<UnifiedFeedFilter>('all');
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const [visibleActivityCount, setVisibleActivityCount] = useState(limit);

  const feedKindOptions: Array<{ label: string; value: UnifiedFeedFilter }> = [
    { label: 'All', value: 'all' },
    { label: 'Logs', value: 'logs' },
    { label: 'Achievements', value: 'achievements' },
  ];
  const showsLogs = feedKind === 'all' || feedKind === 'logs';
  // A type belongs to logs, so a chosen one leaves out the achievements.
  const showsAchievements = feedKind === 'achievements' || (feedKind === 'all' && filterType === 'all');

  const sortFieldOptions =
    feedKind === 'achievements'
      ? [
          { value: 'date', label: 'Date' },
          { value: 'rarity', label: 'Rarity' },
          { value: 'points', label: 'Points' },
        ]
      : feedKind === 'logs'
        ? [
            { value: 'date', label: 'Date' },
            { value: 'xp', label: 'XP' },
            { value: 'episodes', label: 'Episodes' },
            { value: 'chars', label: 'Characters' },
            { value: 'pages', label: 'Pages' },
            { value: 'time', label: 'Time' },
            { value: 'readingSpeed', label: 'Reading Speed' },
          ]
        : [
            { value: 'date', label: 'Date' },
            { value: 'xp', label: 'XP' },
            { value: 'episodes', label: 'Episodes' },
            { value: 'chars', label: 'Characters' },
            { value: 'pages', label: 'Pages' },
            { value: 'time', label: 'Time' },
            { value: 'readingSpeed', label: 'Reading Speed' },
            { value: 'rarity', label: 'Rarity' },
            { value: 'points', label: 'Points' },
          ];

  // "All activity" is one feed, so its page size must include both logs and
  // achievements. Reset whenever a filter changes and reveal another combined
  // page only when the user asks for it.
  useEffect(() => {
    setVisibleActivityCount(limit);
  }, [
    username,
    searchTerm,
    filterType,
    achievementCategory,
    dateFilter,
    customStartDate,
    customEndDate,
    showUnknownDates,
    sortBy,
    sortDirection,
  ]);

  // Sort options differ by feed kind: reset to a value valid for the newly selected kind.
  // "all" supports every field (items missing it sort to the end), so it never needs a reset.
  useEffect(() => {
    const logOnlyFields = [
      'xp',
      'episodes',
      'chars',
      'pages',
      'time',
      'readingSpeed',
    ];
    const achievementOnlyFields = ['rarity', 'points'];
    if (feedKind === 'achievements' && logOnlyFields.includes(sortBy)) {
      setSortBy('date');
    } else if (feedKind === 'logs' && achievementOnlyFields.includes(sortBy)) {
      setSortBy('date');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedKind]);

  const isValidLogType = (
    value: string
  ): value is
    | 'anime'
    | 'manga'
    | 'light-novel'
    | 'reading'
    | 'vn'
    | 'game'
    | 'video'
    | 'movie'
    | 'tv show'
    | 'book'
    | 'audio'
    | 'anki'
    | 'quiz' => {
    return [
      'anime',
      'manga',
      'light-novel',
      'reading',
      'vn',
      'game',
      'video',
      'movie',
      'tv show',
      'book',
      'audio',
      'anki',
      'quiz',
    ].includes(value);
  };

  const dateRange = logDateRange(
    dateFilter,
    { start: customStartDate, end: customEndDate },
    { today, zone, weekStartsOn }
  );

  // STEM logs have a request of their own without another order, so they join only the newest logs.
  const canMix = sortBy === 'date' && sortDirection === 'desc';
  const wantsStem = showsLogs && (filterType === 'all' || filterType === 'stem');
  const withStem = wantsStem && canMix;
  const hasFilters = searchTerm.trim() !== '' || filterType !== 'all' || dateFilter !== 'all';
  const stemFilter = {
    ...(dateRange
      ? { from: dateRange.startDate.toISOString(), to: dateRange.endDate.toISOString() }
      : {}),
    ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
  };
  const stem = useStemLogPages(stemFilter, withStem);
  const { tree } = useStemTopics();
  const stemLogs = withStem ? stem.logs : NO_STEM_LOGS;
  const hasMoreStem = withStem && stem.query.hasNextPage;

  const isLogSortValue = sortBy !== 'rarity' && sortBy !== 'points';
  const backendSortBy = isLogSortValue ? sortBy : 'date';
  const backendSortDirection = isLogSortValue ? sortDirection : 'desc';

  const {
    data: logs,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: [
      'logs',
      username,
      searchTerm,
      filterType,
      dateRange?.startDate.toISOString(),
      dateRange?.endDate.toISOString(),
      backendSortBy,
      backendSortDirection,
      showUnknownDates,
    ],
    queryFn: ({ pageParam }) =>
      getUserLogsFn(username as string, {
        limit,
        page: pageParam as number,
        search: searchTerm,
        type: filterType !== 'all' && filterType !== 'stem' ? filterType : undefined,
        start: dateRange?.startDate?.toISOString(),
        end: dateRange?.endDate?.toISOString(),
        sortBy: backendSortBy,
        sortDirection: backendSortDirection,
        onlyDated: showUnknownDates ? undefined : true,
      }),
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage || lastPage.length === 0) return undefined;
      // The server paginates by groups (playlist batches = 1 group).
      // Count unique groups in this page to check if we got a full page.
      const groupKeys = new Set(
        lastPage.map(
          (log) => log.playlistBatchId?.trim() || `single:${log._id}`
        )
      );
      if (groupKeys.size < limit) return undefined;
      return allPages ? allPages.length + 1 : 2;
    },
    initialPageParam: 1,
    staleTime: Infinity,
    enabled: Boolean(username) && filterType !== 'stem',
  });

  const displayedLogs = (logs?.pages ?? []).flatMap((page) =>
    Array.isArray(page) ? page : []
  );

  // Group logs by playlistBatchId  - playlist batches become single entries
  type LogGroup = {
    key: string;
    logs: typeof displayedLogs;
    isPlaylistGroup: boolean;
  };

  const groupedLogs = useMemo<LogGroup[]>(() => {
    const grouped = new Map<string, typeof displayedLogs>();
    const order: string[] = [];

    for (const log of displayedLogs) {
      const key = log.playlistBatchId?.trim() || `single:${log._id}`;
      if (!grouped.has(key)) {
        grouped.set(key, []);
        order.push(key);
      }
      grouped.get(key)!.push(log);
    }

    return order.map((key) => {
      const logs = grouped.get(key) ?? [];
      return {
        key,
        logs,
        isPlaylistGroup: Boolean(logs[0]?.playlistBatchId),
      };
    });
  }, [displayedLogs]);

  // The activity has a day for each entry, so it leaves out an achievement without a date.
  const { data: achievements } = useAchievements();
  const unlocked = useMemo(
    () => (achievements ?? []).flatMap((a) => (a.unlockedAt ? [{ ...a, unlockedAt: a.unlockedAt }] : [])),
    [achievements]
  );

  // Apply the search/category/date/sort filters to achievements too (client-side,
  // since a user's unlocked achievements are a small bounded set already fetched in full).
  const filteredAchievements = useMemo(() => {
    let items = unlocked;

    if (achievementCategory !== 'all') {
      items = items.filter(
        (a) => a.category === achievementCategory
      );
    }

    const term = searchTerm.trim().toLowerCase();
    if (term) {
      items = items.filter(
        (a) =>
          achievementName(a.key).toLowerCase().includes(term) ||
          achievementDescription(a.key).toLowerCase().includes(term)
      );
    }

    if (dateRange) {
      items = items.filter((a) => {
        const unlockedAt = new Date(a.unlockedAt);
        return (
          unlockedAt >= dateRange.startDate && unlockedAt <= dateRange.endDate
        );
      });
    }

    const sorted = [...items];
    if (sortBy === 'rarity') {
      sorted.sort((a, b) => {
        const diff =
          RARITY_ORDER[b.rarity] -
          RARITY_ORDER[a.rarity];
        return sortDirection === 'asc' ? -diff : diff;
      });
    } else if (sortBy === 'points') {
      sorted.sort((a, b) => {
        const diff = b.points - a.points;
        return sortDirection === 'asc' ? -diff : diff;
      });
    } else {
      sorted.sort((a, b) => {
        const diff =
          new Date(b.unlockedAt).getTime() - new Date(a.unlockedAt).getTime();
        return sortDirection === 'asc' ? -diff : diff;
      });
    }

    return sorted;
  }, [
    unlocked,
    achievementCategory,
    searchTerm,
    dateRange,
    sortBy,
    sortDirection,
  ]);

  const { data: savedPin } = useQuery({ queryKey: ['logs', username, 'pinned'], queryFn: getPinnedLogFn });
  // The pinned log uses the filters of the feed too.
  const isPinShown = (log: ILog) => {
    if (feedKind === 'achievements') return false;
    if (filterType !== 'all' && log.type !== filterType) return false;
    const term = searchTerm.trim().toLowerCase();
    const hasTerm = (text?: string) => Boolean(text?.toLowerCase().includes(term));
    const isFound =
      !term || Boolean(log.mediaId && isTitleMatch(log.type, log.mediaId)) || hasTerm(log.description) || hasTerm(log.mediaTitle);
    const date = new Date(log.date ?? 0);
    return isFound && (!dateRange || (date >= dateRange.startDate && date <= dateRange.endDate));
  };
  const pinnedLog = savedPin && isPinShown(savedPin) ? savedPin : null;
  // The pinned log shows above the feed, so it is not repeated in its place.
  const pinnedLogId = pinnedLog?._id ?? null;
  const pinnedCard = pinnedLog && (
    <LogCard log={pinnedLog} user={username} pinned isRow />
  );

  // Do not sort by a field that only one type has, such as XP or rarity.
  // The other type lacks that field and would move to the end of the list.
  // Sort both types by date to preserve chronological order.
  const unifiedFeed = useMemo<UnifiedFeedItem[]>(() => {
    const logItems: UnifiedFeedItem[] = displayedLogs
      .filter((log) => log._id !== pinnedLogId)
      .map((log) => ({
      kind: 'log',
      sortDate: new Date(log.date ?? 0),
      data: log,
    }));
    const achievementItems: UnifiedFeedItem[] = (showsAchievements ? filteredAchievements : []).map(
      (a) => ({
        kind: 'achievement',
        sortDate: new Date(a.unlockedAt),
        data: a,
      })
    );

    const getSortValue = (item: UnifiedFeedItem): number | null => {
      if (sortBy === 'date') return item.sortDate.getTime();

      if (item.kind === 'log') {
        switch (sortBy) {
          case 'xp':
            return item.data.xp ?? null;
          case 'episodes':
            return item.data.episodes ?? null;
          case 'chars':
            return item.data.chars ?? null;
          case 'pages':
            return item.data.pages ?? null;
          case 'time':
            return item.data.time ?? null;
          case 'readingSpeed':
            return (item.data.time ?? 0) > 0 && (item.data.chars ?? 0) > 0
              ? ((item.data.chars ?? 0) / (item.data.time ?? 1)) * 60
              : null;
          default:
            return null;
        }
      }

      if (item.kind === 'stem') return null;

      switch (sortBy) {
        case 'rarity':
          return RARITY_ORDER[item.data.rarity] ?? null;
        case 'points':
          return item.data.points ?? null;
        default:
          return null;
      }
    };

    const stemItems: UnifiedFeedItem[] = stemLogs.map((log) => ({
      kind: 'stem',
      sortDate: new Date(log.date),
      data: log,
    }));

    return [...logItems, ...achievementItems, ...stemItems].sort((a, b) => {
      const valueA = getSortValue(a);
      const valueB = getSortValue(b);

      if (valueA === null && valueB === null) {
        return b.sortDate.getTime() - a.sortDate.getTime();
      }
      if (valueA === null) return 1;
      if (valueB === null) return -1;

      const diff = valueB - valueA;
      return sortDirection === 'asc' ? -diff : diff;
    });
  }, [displayedLogs, filteredAchievements, showsAchievements, sortBy, sortDirection, pinnedLogId, stemLogs]);

  const visibleUnifiedFeed = unifiedFeed.slice(0, visibleActivityCount);
  const hasMoreUnifiedActivity =
    Boolean(hasNextPage) ||
    hasMoreStem ||
    visibleUnifiedFeed.length < unifiedFeed.length;

  const loadMoreUnifiedActivity = async () => {
    await Promise.all([
      hasNextPage ? fetchNextPage() : null,
      hasMoreStem ? stem.query.fetchNextPage() : null,
    ]);
    setVisibleActivityCount((count) => count + limit);
  };

  const mixedLogs = mixLogs(
    { items: groupedLogs, dateOf: (group) => group.logs[0].date ?? 0, hasMore: Boolean(hasNextPage) },
    { items: stemLogs, dateOf: (log) => log.date, hasMore: hasMoreStem }
  );
  const stemSelection = useStemSelection(
    mixedLogs.items.flatMap((mixed) => (mixed.side === 'second' ? [mixed.item] : [])),
    JSON.stringify([stemFilter, withStem])
  );
  const loadMoreLogs = () => {
    if (!withStem || mixedLogs.loadFirst) void fetchNextPage();
    if (mixedLogs.loadSecond) void stem.query.fetchNextPage();
  };

  const blurAdult = loggedUser?.settings?.blurAdultContent ?? false;
  const topParts: Partial<Record<ProfileWidgetId, React.ReactNode>> = {
    profileStats: <ProfileTotals />,
    immersionActivity: <StudyCalendar accent={user?.customization} />,
    progressStats: <ProfileLevels />,
  };
  const sideParts: Partial<Record<ProfileWidgetId, React.ReactNode>> = username
    ? {
        currentMedia: <CurrentMedia username={username} />,
        immersionGoals: <ProfileGoals username={username} />,
        favorites: <FavoriteMedia favorites={user?.favorites ?? []} username={username} blurAdult={blurAdult} />,
        favoriteCharacters: <FavoriteCharacters blurAdult={blurAdult} />,
        achievements: <ProfileAchievements username={username} />,
      }
    : {};
  const rows = topRows(user?.profileLayout);
  const cards = sideCards(user?.profileLayout);

  const logEntry = ({ key, logs, isPlaylistGroup }: LogGroup): ActivityEntry => ({
    key,
    date: logs[0].unknownDate ? null : (logs[0].date ?? null),
    node: isPlaylistGroup ? <PlaylistBatchCard logs={logs} user={username} /> : <LogCard log={logs[0]} user={username} isRow />,
  });
  const groupOfLog = new Map(groupedLogs.map((group) => [group.logs[0]._id, group]));

  const allEntries = visibleUnifiedFeed.flatMap((item): ActivityEntry[] => {
    if (item.kind === 'achievement')
      return [{ key: `achievement:${item.data.key}`, date: item.sortDate, node: <AchievementFeedItem achievement={item.data} /> }];
    if (item.kind === 'stem') return [{ key: item.data._id, date: item.sortDate, node: <StemLogCard log={item.data} tree={tree} isRow /> }];
    // A playlist shows once, at the place of its first log.
    const group = groupOfLog.get(item.data._id);
    return group ? [logEntry(group)] : [];
  });
  const logEntries = mixedLogs.items.flatMap((mixed): ActivityEntry[] => {
    if (mixed.side === 'second')
      return [
        {
          key: mixed.item._id,
          date: mixed.item.date,
          node: <SelectableStemLog log={mixed.item} tree={tree} selection={stemSelection} isRow />,
        },
      ];
    if (!mixed.item.isPlaylistGroup && mixed.item.logs[0]._id === pinnedLogId) return [];
    const entry = logEntry(mixed.item);
    return [
      {
        ...entry,
        node: (
          <SelectableLogRow ids={mixed.item.logs.map((log) => log._id)} selectedIds={selectedLogIds} setSelectedIds={setSelectedLogIds}>
            {entry.node}
          </SelectableLogRow>
        ),
      },
    ];
  });
  const achievementEntries = filteredAchievements.map((item): ActivityEntry => ({
    key: item.key,
    date: item.unlockedAt,
    node: <AchievementFeedItem achievement={item} />,
  }));
  const entries = { all: allEntries, logs: logEntries, achievements: achievementEntries }[feedKind];
  const isLoadingLogs = showsLogs && ((filterType !== 'stem' && !logs) || (withStem && stem.query.isLoading));
  const isLoadingMore = isFetchingNextPage || stem.query.isFetchingNextPage;
  const more = {
    all: hasMoreUnifiedActivity ? () => void loadMoreUnifiedActivity() : null,
    logs: hasNextPage || hasMoreStem ? loadMoreLogs : null,
    achievements: null,
  }[feedKind];
  const emptyText = hasFilters || achievementCategory !== 'all' ? 'No activity matches your filters' : 'No activity yet';
  const filterCount = [
    showsLogs && filterType !== 'all',
    showsAchievements && achievementCategory !== 'all',
    dateFilter !== 'all',
    showUnknownDates,
    sortBy !== 'date' || sortDirection !== 'desc',
  ].filter(Boolean).length;

  return (
    <div className="flex flex-col items-center px-4 py-4 sm:px-6 sm:py-6">
      <div className="w-full max-w-7xl space-y-5">
        {rows.length > 0 && (
          <div className="surface divide-y divide-base-300">
            {rows.map((row) => (
              <div key={row[0]} className="flex flex-wrap gap-x-12 gap-y-6 p-4 sm:p-6">
                {row.map((id) => (
                  <div key={id} className={id === 'profileStats' ? 'min-w-0 flex-[1_1_16rem]' : 'min-w-0 flex-[999_1_35rem]'}>
                    {topParts[id]}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-start gap-5">
          <section className="surface min-w-0 flex-[999_1_35rem]" aria-label="Activity">
            <div className="flex flex-col gap-3.5 p-4 sm:px-6 sm:pt-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Activity</h2>
                <Link to="/log-check" className="link-hover text-sm text-base-content/70">
                  Check logs
                </Link>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2.5">
                  <div className="join" role="group" aria-label="Show">
                    {feedKindOptions.map(({ label, value }) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={feedKind === value}
                        className={feedKind === value ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
                        onClick={() => setFeedKind(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="input input-sm flex min-w-40 flex-1 items-center gap-2">
                    <Search className="h-4 w-4 text-base-content/70" aria-hidden="true" />
                    <input
                      type="text"
                      className="grow"
                      aria-label="Search activity"
                      placeholder="Search"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </label>
                  <Button size="sm" appearance="outline" aria-expanded={showFilters} onClick={() => setShowFilters((value) => !value)}>
                    <ListFilter className="h-4 w-4" aria-hidden="true" />
                    Filters
                    {filterCount > 0 && <span className="badge badge-primary badge-xs">{filterCount}</span>}
                  </Button>
                </div>
                {showFilters && (
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
                    {showsLogs && (
                      <div className="dropdown dropdown-end sm:dropdown-start flex-1 sm:flex-none" onKeyDown={dropdownKeys}>
                        <div
                          tabIndex={0}
                          role="button"
                          className="btn btn-outline btn-sm gap-2 w-full sm:w-auto justify-start"
                        >
                          <Funnel className="w-4 h-4" />
                          {filterType === 'all'
                            ? 'All Types'
                            : typeName}
                          <ChevronDown className="w-4 h-4 ml-auto" />
                        </div>
                        <ul
                          tabIndex={0}
                          className="dropdown-content menu surface-raised z-[1] w-full sm:w-52 p-2"
                        >
                          {[
                            { value: 'all', label: 'All Types' },
                            { value: 'stem', label: 'STEM' },
                            ...FILTER_TYPES,
                          ].map((option) => (
                            <li key={option.value}>
                              <button
                                type="button"
                                className={
                                  filterType === option.value ? 'active' : ''
                                }
                                onClick={() => {
                                  const value = option.value;
                                  if (
                                    value === 'all' ||
                                    value === 'stem' ||
                                    isValidLogType(value)
                                  ) {
                                    setFilterType(value as typeof filterType);
                                  }
                                }}
                              >
                                {option.label}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {feedKind === 'achievements' && (
                      <div className="dropdown dropdown-end sm:dropdown-start flex-1 sm:flex-none" onKeyDown={dropdownKeys}>
                        <div
                          tabIndex={0}
                          role="button"
                          className="btn btn-outline btn-sm gap-2 w-full sm:w-auto justify-start"
                        >
                          <Tag className="w-4 h-4" />
                          {achievementCategoryOptions.find(
                              (o) => o.value === achievementCategory
                            )?.label ?? 'All Categories'}
                          <ChevronDown className="w-4 h-4 ml-auto" />
                        </div>
                        <ul
                          tabIndex={0}
                          className="dropdown-content menu surface-raised z-[1] w-full sm:w-52 p-2"
                        >
                          {achievementCategoryOptions.map((option) => (
                            <li key={option.value}>
                              <button
                                type="button"
                                className={
                                  achievementCategory === option.value
                                    ? 'active'
                                    : ''
                                }
                                onClick={() =>
                                  setAchievementCategory(option.value)
                                }
                              >
                                {option.label}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="dropdown dropdown-end sm:dropdown-start flex-1 sm:flex-none" onKeyDown={dropdownKeys}>
                      <div
                        tabIndex={0}
                        role="button"
                        className="btn btn-outline btn-sm gap-2 w-full sm:w-auto justify-start"
                      >
                        <Clock className="w-4 h-4" />
                        {dateFilter === 'all'
                          ? 'All Time'
                          : dateFilter === 'today'
                            ? 'Today'
                            : dateFilter === 'week'
                              ? 'This Week'
                              : dateFilter === 'month'
                                ? 'This Month'
                                : dateFilter === 'year'
                                  ? 'This Year'
                                  : 'Custom Range'}
                        <ChevronDown className="w-4 h-4 ml-auto" />
                      </div>
                      <ul
                        tabIndex={0}
                        className="dropdown-content menu surface-raised z-[1] w-full sm:w-52 p-2"
                      >
                        {[
                          { value: 'all', label: 'All Time' },
                          { value: 'today', label: 'Today' },
                          { value: 'week', label: 'This Week' },
                          { value: 'month', label: 'This Month' },
                          { value: 'year', label: 'This Year' },
                          { value: 'custom', label: 'Custom Range' },
                        ].map((option) => (
                          <li key={option.value}>
                            <button
                              type="button"
                              className={
                                dateFilter === option.value ? 'active' : ''
                              }
                              onClick={() => {
                                const value = option.value as typeof dateFilter;
                                setDateFilter(value);
                                // Reset custom dates when switching away from custom
                                if (value !== 'custom') {
                                  setCustomStartDate(undefined);
                                  setCustomEndDate(undefined);
                                }
                              }}
                            >
                              {option.label}
                            </button>
                          </li>
                        ))}
                        <li className="mt-1">
                          <div className="divider my-1"></div>
                        </li>
                        <li>
                          <label className="flex items-center gap-2 px-2 py-1 cursor-pointer">
                            <input
                              type="checkbox"
                              className="toggle toggle-sm"
                              checked={showUnknownDates}
                              onChange={(e) =>
                                setShowUnknownDates(e.target.checked)
                              }
                            />
                            <span>Include unknown dates</span>
                          </label>
                        </li>
                      </ul>
                    </div>

                    <div className="dropdown dropdown-end flex-1 sm:flex-none" onKeyDown={dropdownKeys}>
                      <div
                        tabIndex={0}
                        role="button"
                        className="btn btn-outline btn-sm gap-2 w-full sm:w-auto justify-start"
                      >
                        <ListFilter className="w-4 h-4" />
                        Sort:{' '}
                        {sortFieldOptions.find((o) => o.value === sortBy)
                          ?.label ?? 'Date'}{' '}
                        {sortDirection === 'desc' ? (
                          <ArrowDown className="w-3 h-3" />
                        ) : (
                          <ArrowUp className="w-3 h-3" />
                        )}
                        <ChevronDown className="w-4 h-4 ml-auto" />
                      </div>
                      <ul
                        tabIndex={0}
                        className="dropdown-content menu surface-raised z-[1] w-full sm:w-60 p-2"
                      >
                        <li className="menu-title">
                          <span>Sort Field</span>
                        </li>
                        {sortFieldOptions.map((option) => (
                          <li key={option.value}>
                            <button
                              type="button"
                              className={
                                sortBy === option.value ? 'active' : ''
                              }
                              onClick={() => {
                                setSortBy(option.value as typeof sortBy);
                              }}
                            >
                              {option.label}
                            </button>
                          </li>
                        ))}
                        <div className="divider my-1"></div>
                        <li className="menu-title">
                          <span>Sort Direction</span>
                        </li>
                        <li>
                          <button
                            type="button"
                            className={sortDirection === 'desc' ? 'active' : ''}
                            onClick={() => setSortDirection('desc')}
                          >
                            <ArrowDown className="w-4 h-4" />
                            {sortBy === 'date'
                              ? 'Newest First'
                              : 'Highest to Lowest'}
                          </button>
                        </li>
                        <li>
                          <button
                            type="button"
                            className={sortDirection === 'asc' ? 'active' : ''}
                            onClick={() => setSortDirection('asc')}
                          >
                            <ArrowUp className="w-4 h-4" />
                            {sortBy === 'date'
                              ? 'Oldest First'
                              : 'Lowest to Highest'}
                          </button>
                        </li>
                      </ul>
                    </div>
                  </div>
                )}

                {showFilters && dateFilter === 'custom' && (
                  <div className="flex flex-col sm:flex-row gap-3 w-full">
                    <div className="dropdown dropdown-bottom flex-1 sm:flex-none">
                      <div
                        tabIndex={0}
                        role="button"
                        className="btn btn-outline btn-sm w-full sm:w-auto"
                      >
                        {customStartDate
                          ? pickedDayText(customStartDate)
                          : 'Start Date'}
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4 ml-1"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                          />
                        </svg>
                      </div>
                      <div
                        tabIndex={0}
                        className="dropdown-content z-[1000] card card-sm w-64 p-2 surface-raised"
                      >
                        <DayPicker
                          className="react-day-picker mx-auto"
                          mode="single"
                          selected={customStartDate}
                          onSelect={(date) => {
                            setCustomStartDate(date);
                            // Close dropdown by removing focus
                            (document.activeElement as HTMLElement)?.blur?.();
                            // Reset end date if it is before the new start date
                            if (customEndDate && date && customEndDate < date) {
                              setCustomEndDate(undefined);
                            }
                          }}
                          disabled={(date) => date > new Date()} // Disable future dates
                        />
                      </div>
                    </div>
                    <span className="hidden sm:flex items-center text-base-content/70 justify-center">
                      to
                    </span>

                    <div className="dropdown dropdown-bottom flex-1 sm:flex-none">
                      <div
                        // This is a div, not a button. The class only blocks pointer events.
                        // Keep tabIndex and ARIA state in sync with the disabled state.
                        tabIndex={customStartDate ? 0 : -1}
                        role="button"
                        aria-disabled={!customStartDate}
                        // eslint-disable-next-line no-restricted-syntax -- not a <button>: the tabIndex and aria-disabled above carry the semantics.
                        className={`btn btn-outline btn-sm w-full sm:w-auto ${!customStartDate ? 'btn-disabled' : ''}`}
                      >
                        {customEndDate
                          ? pickedDayText(customEndDate)
                          : 'End Date'}
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4 ml-1"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                          />
                        </svg>
                      </div>
                      {customStartDate && (
                        <div
                          tabIndex={0}
                          className="dropdown-content z-[1000] card card-sm w-64 p-2 surface-raised"
                        >
                          <DayPicker
                            className="react-day-picker mx-auto"
                            mode="single"
                            selected={customEndDate}
                            onSelect={(date) => {
                              setCustomEndDate(date);
                              // Close dropdown by removing focus
                              (document.activeElement as HTMLElement)?.blur?.();
                            }}
                            disabled={(date) => {
                              const today = new Date();
                              const startDate = customStartDate;
                              return (
                                date > today || (startDate && date < startDate)
                              );
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {(dateFilter !== 'all' ||
                  (showsLogs && filterType !== 'all') ||
                  (showsAchievements && achievementCategory !== 'all') ||
                  searchTerm ||
                  showUnknownDates ||
                  sortBy !== 'date' ||
                  sortDirection !== 'desc') && (
                  <div className="flex flex-wrap gap-2 items-center">
                    <span className="text-xs text-base-content/70">
                      Active filters:
                    </span>

                    {searchTerm && (
                      <div className="badge badge-primary badge-sm gap-1">
                        Search: "{searchTerm}"
                        <button
                          className="ml-1 hover:bg-primary-focus rounded-full"
                          onClick={() => setSearchTerm('')}
                          aria-label="Clear search"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {showsLogs && filterType !== 'all' && (
                      <div className="badge badge-secondary badge-sm gap-1">
                        Type: {typeName}
                        <button
                          className="ml-1 hover:bg-secondary-focus rounded-full"
                          onClick={() => setFilterType('all')}
                          aria-label="Clear type filter"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {showsAchievements && achievementCategory !== 'all' && (
                      <div className="badge badge-secondary badge-sm gap-1">
                        Category:{' '}
                        {achievementCategoryOptions.find(
                            (o) => o.value === achievementCategory
                          )?.label ?? 'All Categories'}
                        <button
                          className="ml-1 hover:bg-secondary-focus rounded-full"
                          onClick={() => setAchievementCategory('all')}
                          aria-label="Clear category filter"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {dateFilter !== 'all' && (
                      <div className="badge badge-accent badge-sm gap-1">
                        {dateFilter === 'custom'
                          ? `${(customStartDate && pickedDayText(customStartDate)) || 'Start'} to ${(customEndDate && pickedDayText(customEndDate)) || 'End'}`
                          : dateFilter === 'today'
                            ? 'Today'
                            : dateFilter === 'week'
                              ? 'This Week'
                              : dateFilter === 'month'
                                ? 'This Month'
                                : 'This Year'}
                        <button
                          className="ml-1 hover:bg-accent-focus rounded-full"
                          onClick={() => {
                            setDateFilter('all');
                            setCustomStartDate(undefined);
                            setCustomEndDate(undefined);
                          }}
                          aria-label="Clear date filter"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {showUnknownDates && (
                      <div className="badge badge-neutral badge-sm gap-1">
                        Include unknown dates
                        <button
                          className="ml-1 hover:bg-neutral-focus rounded-full"
                          onClick={() => setShowUnknownDates(false)}
                          aria-label="Hide unknown dates"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {(sortBy !== 'date' || sortDirection !== 'desc') && (
                      <div className="badge badge-info badge-sm gap-1">
                        Sort:{' '}
                        {sortBy !== 'date'
                          ? sortFieldOptions.find((o) => o.value === sortBy)
                              ?.label
                          : sortDirection === 'asc'
                            ? 'Oldest First'
                            : 'Newest First'}
                        <button
                          className="ml-1 hover:bg-info-focus rounded-full"
                          onClick={() => {
                            setSortBy('date');
                            setSortDirection('desc');
                          }}
                          aria-label="Clear sort filter"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <button
                      className="btn btn-ghost btn-xs text-base-content/70 hover:text-base-content"
                      onClick={() => {
                        setSearchTerm('');
                        setFilterType('all');
                        setAchievementCategory('all');
                        setDateFilter('all');
                        setCustomStartDate(undefined);
                        setCustomEndDate(undefined);
                        setSortBy('date');
                        setSortDirection('desc');
                        setShowUnknownDates(false);
                      }}
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>
            </div>

            {wantsStem && !canMix && (
              <p className="px-4 pb-4 text-sm text-base-content/70 sm:px-6">STEM logs show only with Newest First.</p>
            )}
            {withStem && stem.query.isError && (
              <div className="px-4 pb-4 sm:px-6">
                <QueryError error={stem.query.error} onRetry={() => void stem.query.refetch()} retrying={stem.query.isFetching} />
              </div>
            )}
            {feedKind === 'logs' && (
              <div className="space-y-3 px-4 not-empty:pb-4 sm:px-6">
                {stemSelection.chosen.length > 0 && <StemSelectionBar selection={stemSelection} isMixed />}
                <BulkLogToolbar
                  title="Language logs"
                  shownIds={displayedLogs.map((log) => log._id)}
                  loadAllIds={async () => {
                    const all = await getUserLogsFn(username as string, {
                      limit: 0,
                      page: 1,
                      search: searchTerm,
                      type: filterType !== 'all' && filterType !== 'stem' ? filterType : undefined,
                      start: dateRange?.startDate?.toISOString(),
                      end: dateRange?.endDate?.toISOString(),
                      sortBy: backendSortBy,
                      sortDirection: backendSortDirection,
                      onlyDated: showUnknownDates ? undefined : true,
                    });
                    return all.map((log) => log._id);
                  }}
                  selectedIds={selectedLogIds}
                  setSelectedIds={setSelectedLogIds}
                  scopeKey={JSON.stringify([username, searchTerm, filterType, dateFilter,
                    customStartDate?.toISOString(), customEndDate?.toISOString(),
                    showUnknownDates, backendSortBy, backendSortDirection])}
                />
              </div>
            )}
            {pinnedCard && (
              <section aria-label="Pinned">
                <h3 className="bg-base-200 px-4 py-2 text-sm font-semibold sm:px-6">Pinned</h3>
                <div className="p-2 sm:p-3">{pinnedCard}</div>
              </section>
            )}
            <ActivityDays entries={entries} hasDays={sortBy === 'date'} hasTotals={feedKind !== 'achievements' && !hasFilters} />
            {!entries.length && !pinnedCard && (
              <div className="flex justify-center px-4 py-8 text-base-content/70">{isLoadingLogs ? <Spinner /> : emptyText}</div>
            )}
            {more && (
              <div className="flex justify-center px-4 pt-1 pb-5">
                <Button onClick={more} loading={isLoadingMore}>
                  Load more
                </Button>
              </div>
            )}
          </section>
          {cards.length > 0 && (
            <div className="flex min-w-0 flex-[1_1_21rem] flex-col gap-5">
              {cards.map(([first, second]) =>
                second ? (
                  <SideCard key={first} title="Favorites">
                    <div className="space-y-4">
                    {[first, second].map((id) =>
                      id === 'favorites' ? (
                        <FavoriteMedia key={id} favorites={user?.favorites ?? []} username={username ?? ''} blurAdult={blurAdult} isPart />
                      ) : (
                        <FavoriteCharacters key={id} blurAdult={blurAdult} isPart />
                      )
                    )}
                    </div>
                  </SideCard>
                ) : (
                  <Fragment key={first}>{sideParts[first]}</Fragment>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ProfileScreen;
