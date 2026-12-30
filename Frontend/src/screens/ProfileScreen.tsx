import { Link, useOutletContext } from 'react-router-dom';
import LogCard from '../components/LogCard';
import PlaylistBatchCard from '../components/PlaylistBatchCard';
import ActivityCard from '../components/social/ActivityCard';
import { getActivityFeedFn } from '../api/activitiesApi';
import { BulkLogToolbar, SelectableLogRow } from '../components/BulkLogEdit';
import ProfileLevels from '../components/ProfileLevels';
import ProfileStatsBand from '../components/ProfileStatsBand';
import ImmersionGoals from '../components/ImmersionGoals';
import StudyGoals from '../components/StudyGoals';
import StemGoals from '../stem/components/StemGoals';
import ImmersionHeatmap from '../components/ImmersionHeatmap';
import FavoriteCharacters from '../components/FavoriteCharacters';
import FavoriteMedia from '../components/FavoriteMedia';
import CurrentMedia from '../components/CurrentMedia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  getUserLogsFn,
} from '../api/trackerApi';
import { achievementIcon } from '../utils/achievementIcon';
import { achievementDescription, achievementName } from '../utils/achievementText';
import { useAchievements } from '../hooks/useAchievements';
import AchievementFeedItem from '../components/achievements/AchievementFeedItem';
import { AchievementDetailModal } from '../components/achievements/AchievementCard';
import { RARITY_COLOR, rarityTint } from '../components/achievements/rarity';
import {
  OutletProfileContextType,
  UnifiedFeedItem,
  UnifiedFeedFilter,
  IAchievement,
  ISocialActivity,
  AchievementCategory,
  AchievementRarity,
  ProfileWidgetId,
} from '../types';
import {
  resolveProfileLayout,
} from '../utils/profileWidgets';
import { useUserDataStore } from '../store/userData';
import { DayPicker } from 'react-day-picker';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useTitleMatches } from '../hooks/useTitleMatches';
import { renderMarkdownWithSpoilers } from '../utils/markdown';
import MarkdownContent from '../components/ui/MarkdownContent';
import {
  Search,
  Funnel,
  Clock,
  ChevronDown,
  ListFilter,
  ArrowUp,
  ArrowDown,
  LayoutList,
  Trophy,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { buttonClass } from '../components/ui/buttons';
import Spinner from '../components/ui/Spinner';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import QueryError from '../components/ui/QueryError';
import { useStudyScope } from '../store/studyScope';
import StemLogCard from '../stem/components/StemLogCard';
import SelectableStemLog from '../stem/components/SelectableStemLog';
import StemLogBrowser from '../stem/components/StemLogBrowser';
import StemSelectionBar from '../stem/components/StemSelectionBar';
import { useStemLogPages, useStemTopics } from '../stem/queries';
import type { StemLog } from '../stem/types';
import { useStemSelection } from '../stem/useStemSelection';
import { mixLogs } from '../utils/mixLogs';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import AchievementGlyph from '../components/achievements/AchievementGlyph';
import { getLogTypeLabel, typeOptions } from '../utils/logTypes';
import PictureButton from '../components/PictureButton';
import { useShownLanguage } from '../hooks/useShownLanguage';
import { dropdownKeys } from '../utils/menuKeys';

const NO_STEM_LOGS: StemLog[] = [];

/** The shared date formatter adds time and zone unless opted out. */
const DATE_ONLY: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
};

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
  const { getCurrentTime, getDayBounds, formatDateOnly, formatDate } =
    useDateFormatting();
  const [showFullAbout, setShowFullAbout] = useState(false);
  const aboutContentRef = useRef<HTMLDivElement | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const isTitleMatch = useTitleMatches(searchTerm);
  const [filterType, setFilterType] = useState<
    | 'all'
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
  const aboutText = user?.about?.trim() ?? '';
  const aboutHtml = aboutText ? renderMarkdownWithSpoilers(aboutText) : '';
  const [shouldCollapseAbout, setShouldCollapseAbout] = useState(false);
  const showAboutPreview = shouldCollapseAbout && !showFullAbout;
  const aboutPreviewHeight = 224;
  const [feedKind, setFeedKind] = useState<UnifiedFeedFilter>('all');
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const [visibleActivityCount, setVisibleActivityCount] = useState(limit);
  // The activity API needs a session, so anonymous visitors see only logs and achievements.

  const feedKindOptions: Array<{
    label: string;
    value: UnifiedFeedFilter;
    icon: React.ElementType;
  }> = [
    { label: 'All activity', value: 'all', icon: Star },
    { label: 'Logs', value: 'logs', icon: LayoutList },
    { label: 'Achievements', value: 'achievements', icon: Trophy },
  ];
  const showsLogs = feedKind === 'all' || feedKind === 'logs';
  const showsAchievements = feedKind === 'all' || feedKind === 'achievements';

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

  useEffect(() => {
    setShowFullAbout(false);
  }, [username, aboutText]);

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

  useEffect(() => {
    const content = aboutContentRef.current;

    if (!content || !aboutHtml) {
      setShouldCollapseAbout(false);
      return;
    }

    const updateShouldCollapse = () => {
      const contentHeight = content.scrollHeight;
      const nextValue = contentHeight > aboutPreviewHeight + 1;
      setShouldCollapseAbout((current) =>
        current === nextValue ? current : nextValue
      );
    };

    updateShouldCollapse();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => {
      updateShouldCollapse();
    });

    observer.observe(content);

    return () => observer.disconnect();
  }, [aboutHtml]);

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

  // Function to get date range based on filter
  const getDateRange = () => {
    const now = getCurrentTime();
    const today = getDayBounds(now);

    switch (dateFilter) {
      case 'today': {
        return {
          startDate: today.start,
          endDate: today.end,
        };
      }
      case 'week': {
        const weekStart = new Date(today.start);
        weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() - weekStartsOn + 7) % 7));
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);
        return {
          startDate: weekStart,
          endDate: weekEnd,
        };
      }
      case 'month': {
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthEnd = new Date(
          now.getFullYear(),
          now.getMonth() + 1,
          0,
          23,
          59,
          59
        );
        return {
          startDate: monthStart,
          endDate: monthEnd,
        };
      }
      case 'year': {
        const yearStart = new Date(now.getFullYear(), 0, 1);
        const yearEnd = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
        return {
          startDate: yearStart,
          endDate: yearEnd,
        };
      }
      case 'custom': {
        if (customStartDate && customEndDate) {
          const startBounds = getDayBounds(customStartDate);
          const endBounds = getDayBounds(customEndDate);
          return {
            startDate: startBounds.start,
            endDate: endBounds.end,
          };
        }
        return null;
      }
      default:
        return null;
    }
  };

  const dateRange = getDateRange();

  const scope = useStudyScope();
  // STEM logs have no type of media and a request of their own, so they join only the newest logs of all types.
  const canMix = filterType === 'all' && sortBy === 'date' && sortDirection === 'desc';
  const withStem = scope === 'both' && showsLogs && canMix;
  const activityTitle = scope === 'languages' ? 'Immersion Activity' : 'Study Activity';
  const shownLanguage = useShownLanguage();
  const activityDetails = [scope !== 'stem' && shownLanguage, scope !== 'languages' && 'STEM', 'Last 24 weeks'].filter((text) => text !== false);
  const stemFilter = {
    ...(dateRange
      ? { from: dateRange.startDate.toISOString(), to: dateRange.endDate.toISOString() }
      : {}),
    ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
  };
  const stem = useStemLogPages(stemFilter, withStem);
  const { tree } = useStemTopics(scope === 'both');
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
      dateFilter,
      customStartDate?.toISOString(),
      customEndDate?.toISOString(),
      backendSortBy,
      backendSortDirection,
    ],
    queryFn: ({ pageParam }) =>
      getUserLogsFn(username as string, {
        limit,
        page: pageParam as number,
        search: searchTerm,
        type: filterType !== 'all' ? filterType : undefined,
        start: dateRange?.startDate?.toISOString(),
        end: dateRange?.endDate?.toISOString(),
        sortBy: backendSortBy,
        sortDirection: backendSortDirection,
      }),
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage || lastPage.length === 0) return undefined;
      // Backend paginates by groups (playlist batches = 1 group).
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
    enabled: Boolean(username) && scope !== 'stem',
  });

  const displayedLogs = (() => {
    const pages = logs?.pages ?? [];
    const flattened = pages.flatMap((page) =>
      Array.isArray(page) ? page : []
    );
    return showUnknownDates
      ? flattened
      : flattened.filter((log) => !log.unknownDate);
  })();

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

  const {
    data: postPages,
    fetchNextPage: fetchNextPosts,
    hasNextPage: hasNextPosts,
  } = useInfiniteQuery({
    queryKey: ['profilePosts', username],
    queryFn: ({ pageParam }) =>
      getActivityFeedFn({
        scope: 'user',
        username: username as string,
        // Logs and achievements come from their own endpoints.
        excludeTypes: 'immersion_log,notable_immersion_session,achievement_unlocked',
        before: pageParam,
        limit: 20,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(username),
    staleTime: 60_000,
  });

  // Other activities use the same search and date filters as achievements, on the client.
  const { pinnedActivity, filteredPosts } = useMemo(() => {
    if (!postPages) {
      return { pinnedActivity: null, filteredPosts: [] as ISocialActivity[] };
    }
    const term = searchTerm.trim().toLowerCase();
    const matches = (activity: ISocialActivity) => {
      if (term) {
        const texts = [
          'content', 'summary', 'description', 'name', 'mediaTitle',
        ].map((key) => activity.metadata?.[key]);
        const { log } = activity;
        if (log) texts.push(log.description, log.mediaTitle);
        const found =
          Boolean(log?.mediaId && isTitleMatch(log.type, log.mediaId)) ||
          texts.some(
            (text) => typeof text === 'string' && text.toLowerCase().includes(term)
          );
        if (!found) return false;
      }
      if (!dateRange) return true;
      const occurredAt = new Date(activity.occurredAt);
      return occurredAt >= dateRange.startDate && occurredAt <= dateRange.endDate;
    };
    const kindMatches = (activity: ISocialActivity) => {
      if (feedKind === 'all') return true;
      if (feedKind === 'logs') {
        return Boolean(
          activity.log && (filterType === 'all' || activity.log.type === filterType)
        );
      }
      return false;
    };
    const pinned = postPages.pages[0]?.pinned ?? null;
    return {
      pinnedActivity: pinned && kindMatches(pinned) && matches(pinned) ? pinned : null,
      filteredPosts: postPages.pages
        .flatMap((page) => page.activities)
        .filter(matches)
        .sort((a, b) => {
          const diff =
            new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
          return sortDirection === 'asc' ? -diff : diff;
        }),
    };
  }, [postPages, searchTerm, isTitleMatch, dateRange, sortDirection, feedKind, filterType]);
  // A pinned log shows above the feed, so it is not repeated in its place.
  const pinnedLogId = pinnedActivity?.log?._id ?? null;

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
    const achievementItems: UnifiedFeedItem[] = filteredAchievements.map(
      (a) => ({
        kind: 'achievement',
        sortDate: new Date(a.unlockedAt),
        data: a,
      })
    );
    const postItems: UnifiedFeedItem[] = filteredPosts.map((post) => ({
      kind: 'post',
      sortDate: new Date(post.occurredAt),
      data: post,
    }));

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

      if (item.kind === 'post' || item.kind === 'stem') return null;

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

    return [...logItems, ...achievementItems, ...postItems, ...stemItems].sort((a, b) => {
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
  }, [displayedLogs, filteredAchievements, filteredPosts, sortBy, sortDirection, pinnedLogId, stemLogs]);

  const visibleUnifiedFeed = unifiedFeed.slice(0, visibleActivityCount);
  const hasMoreUnifiedActivity =
    Boolean(hasNextPage) ||
    Boolean(hasNextPosts) ||
    hasMoreStem ||
    visibleUnifiedFeed.length < unifiedFeed.length;

  const loadMoreUnifiedActivity = async () => {
    await Promise.all([
      hasNextPage ? fetchNextPage() : null,
      hasNextPosts ? fetchNextPosts() : null,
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

  const profileLayout = resolveProfileLayout(user?.profileLayout);

  // Left-column widgets keyed by id: rendered in the order/visibility the
  // owner configured in Settings → Profile (see resolveProfileLayout).
  const widgetNodes: Partial<Record<ProfileWidgetId, React.ReactNode>> = {
    profileStats:
      username ? (
        <ProfileStatsBand username={username} />
      ) : null,
    about: (
      <div className="card w-full surface">
        <div className="card-body w-full p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h2 className="card-title">About</h2>
            <Link
              to="/settings"
              className="btn btn-ghost btn-xs text-primary"
            >
              Edit profile
            </Link>
          </div>
          {aboutHtml ? (
            <div className="space-y-3">
              <div className="relative">
                <MarkdownContent
                  ref={aboutContentRef}
                  className={`prose prose-sm max-w-none text-base-content/90 ${
                    showAboutPreview ? 'max-h-56 overflow-hidden' : ''
                  }`}
                  html={aboutHtml}
                />
                {showAboutPreview && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-base-100 via-base-100/90 to-transparent" />
                )}
              </div>
              {shouldCollapseAbout && (
                <div className="flex justify-center">
                  <span
                    role="button"
                    tabIndex={0}
                    className="link link-hover link-primary text-sm"
                    onClick={() => setShowFullAbout((value) => !value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setShowFullAbout((value) => !value);
                      }
                    }}
                    aria-expanded={showFullAbout}
                  >
                    {showFullAbout ? 'Show less' : 'Read more'}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <p className="text-base-content/70 text-sm">
              Add a short introduction from Settings → Profile Information.
            </p>
          )}
        </div>
      </div>
    ),
    favorites: username ? (
      <FavoriteMedia
        favorites={user?.favorites ?? []}
        username={username}
        blurAdult={loggedUser?.settings?.blurAdultContent ?? false}
      />
    ) : null,
    favoriteCharacters: <FavoriteCharacters blurAdult={loggedUser?.settings?.blurAdultContent ?? false} />,
    currentMedia: username ? (
      <CurrentMedia
        username={username}
        blurAdult={loggedUser?.settings?.blurAdultContent ?? false}
      />
    ) : null,
    progressStats: (
      <div className="card w-full surface">
        <div className="card-body w-full p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="card-title">Progress Stats</h2>
            {scope !== 'stem' && <StatsLanguageSwitcher />}
          </div>
          <ProfileLevels />
        </div>
      </div>
    ),
    immersionActivity: (
      <div className="card w-full surface overflow-visible">
        <div className="card-body w-full p-4 sm:p-6 overflow-visible">
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2 className="card-title">{activityTitle}</h2>
            <PictureButton title={activityTitle} details={activityDetails} />
          </div>
          {username && (
            <ImmersionHeatmap
              accent={user?.customization}
            />
          )}
        </div>
      </div>
    ),
    immersionGoals: username ? (
      <div className="space-y-5">
        {scope === 'both' && <StudyGoals />}
        {scope !== 'stem' && <ImmersionGoals username={username} />}
        {scope !== 'languages' && <StemGoals title="STEM goals" />}
      </div>
    ) : null,
    achievements: username ? (
      <AchievementShowcaseWidget username={username} />
    ) : null,
  };

  // Left-column widgets actually rendered (visible, owner rules, node exists).
  // When none remain, collapse to a single centered column of just the activity.
  const leftWidgets = profileLayout.filter(({ id, visible }) => {
    if (!visible) return false;
    return Boolean(widgetNodes[id]);
  });
  const hasLeftColumn = leftWidgets.length > 0;

  return (
    <div className="flex flex-col items-center py-4 sm:py-8 px-4 sm:px-6">
      <div className="w-full max-w-7xl">
        <StudyScopeSwitch className="mb-4" />
        <div
          className={
            hasLeftColumn
              ? 'grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-10'
              : 'flex justify-center'
          }
        >
          {hasLeftColumn && (
            <div className="flex flex-col shrink gap-4 md:gap-5">
              {leftWidgets.map(({ id }) => (
                <div key={id} className="contents">
                  {widgetNodes[id]}
                </div>
              ))}
            </div>
          )}

          <div
            className={`flex flex-col gap-4 md:gap-5 ${
              hasLeftColumn ? '' : 'w-full max-w-3xl'
            }`}
          >
            {scope === 'stem' ? (
              <>
                <h2 className="card-title">STEM logs</h2>
                <StemLogBrowser />
              </>
            ) : (
            <>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-2">
                  <h2 className="card-title">{username}'s Activity</h2>
                  <Link to="/log-check" className={buttonClass({ appearance: 'ghost', size: 'sm' })}>
                    Check logs
                  </Link>
                </div>
                <div className="dropdown dropdown-end" onKeyDown={dropdownKeys}>
                  <div
                    tabIndex={0}
                    role="button"
                    className="btn btn-outline gap-2 justify-start"
                  >
                    {(() => {
                      const Icon = feedKindOptions.find(
                        (o) => o.value === feedKind
                      )?.icon;
                      return Icon ? <Icon className="w-4 h-4" /> : null;
                    })()}
                    {feedKindOptions.find((o) => o.value === feedKind)?.label}
                    <ChevronDown className="w-4 h-4 ml-auto" />
                  </div>
                  <ul
                    tabIndex={0}
                    className="dropdown-content menu surface-raised z-[1] w-48 p-2"
                  >
                    {feedKindOptions.map((option) => {
                      const Icon = option.icon;
                      return (
                        <li key={option.value}>
                          <button
                            type="button"
                            className={
                              feedKind === option.value ? 'active' : ''
                            }
                            onClick={() => setFeedKind(option.value)}
                          >
                            <Icon className="w-4 h-4" />
                            {option.label}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex flex-col lg:flex-row lg:flex-wrap gap-4">
                  <div className="flex-1 min-w-[180px] lg:max-w-md">
                    <label className="input flex items-center gap-2">
                      <Search className="w-5 h-5 opacity-70" />
                      <input
                        type="text"
                        className="grow"
                        placeholder="Search logs..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
                    {/* Type Filter Dropdown (logs only) */}
                    {showsLogs && (
                      <div className="dropdown dropdown-end sm:dropdown-start flex-1 sm:flex-none" onKeyDown={dropdownKeys}>
                        <div
                          tabIndex={0}
                          role="button"
                          className="btn btn-outline gap-2 w-full sm:w-auto justify-start"
                        >
                          <Funnel className="w-4 h-4" />
                          {filterType === 'all'
                            ? 'All Types'
                            : getLogTypeLabel(filterType)}
                          <ChevronDown className="w-4 h-4 ml-auto" />
                        </div>
                        <ul
                          tabIndex={0}
                          className="dropdown-content menu surface-raised z-[1] w-full sm:w-52 p-2"
                        >
                          {[
                            { value: 'all', label: 'All Types' },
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

                    {/* Category Filter Dropdown (achievements only) */}
                    {showsAchievements && (
                      <div className="dropdown dropdown-end sm:dropdown-start flex-1 sm:flex-none" onKeyDown={dropdownKeys}>
                        <div
                          tabIndex={0}
                          role="button"
                          className="btn btn-outline gap-2 w-full sm:w-auto justify-start"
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
                        className="btn btn-outline gap-2 w-full sm:w-auto justify-start"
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
                        className="btn btn-outline gap-2 w-full sm:w-auto justify-start"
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
                </div>

                {/* Custom Date Range (when selected) - Now below the main filter row */}
                {dateFilter === 'custom' && (
                  <div className="flex flex-col sm:flex-row gap-3 w-full">
                    <div className="dropdown dropdown-bottom flex-1 sm:flex-none">
                      <div
                        tabIndex={0}
                        role="button"
                        className="btn btn-outline w-full sm:w-auto"
                      >
                        {customStartDate
                          ? formatDateOnly(customStartDate)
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
                        className={`btn btn-outline w-full sm:w-auto ${!customStartDate ? 'btn-disabled' : ''}`}
                      >
                        {customEndDate
                          ? formatDateOnly(customEndDate)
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
                        Type: {filterType}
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
                          ? `${(customStartDate && formatDate(customStartDate, DATE_ONLY)) || 'Start'} to ${(customEndDate && formatDate(customEndDate, DATE_ONLY)) || 'End'}`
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

            {scope === 'both' && showsLogs && !canMix && (
              <p className="text-sm text-base-content/70">
                STEM logs show only with All Types and Newest First.
              </p>
            )}
            {withStem && stem.query.isError && (
              <QueryError
                error={stem.query.error}
                onRetry={() => void stem.query.refetch()}
                retrying={stem.query.isFetching}
              />
            )}
            {/* Unified feed: achievements + log cards mixed chronologically */}
            {feedKind === 'achievements' ? (
              // Show ONLY achievements
              filteredAchievements.length === 0 ? (
                <div className="card w-full surface p-4">
                  <p className="text-center text-base-content/70">
                    {unlocked.length === 0
                      ? 'No achievements yet'
                      : 'No achievements match your filters'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {filteredAchievements.map((item) => (
                    <AchievementFeedItem key={item.key} achievement={item} />
                  ))}
                </div>
              )
            ) : feedKind === 'logs' ? (
              // Show ONLY logs (original log card rendering)
              <>
                {stemSelection.chosen.length > 0 && <StemSelectionBar selection={stemSelection} isMixed />}
                <BulkLogToolbar
                  title={scope === 'both' ? 'Language logs' : undefined}
                  shownIds={displayedLogs.map((log) => log._id)}
                  loadAllIds={async () => {
                    const all = await getUserLogsFn(username as string, {
                      limit: 0,
                      page: 1,
                      search: searchTerm,
                      type: filterType !== 'all' ? filterType : undefined,
                      start: dateRange?.startDate?.toISOString(),
                      end: dateRange?.endDate?.toISOString(),
                      sortBy: backendSortBy,
                      sortDirection: backendSortDirection,
                    });
                    return all.filter((log) => showUnknownDates || !log.unknownDate)
                      .map((log) => log._id);
                  }}
                  selectedIds={selectedLogIds}
                  setSelectedIds={setSelectedLogIds}
                  scopeKey={JSON.stringify([username, searchTerm, filterType, dateFilter,
                    customStartDate?.toISOString(), customEndDate?.toISOString(),
                    showUnknownDates, backendSortBy, backendSortDirection])}
                />
                {pinnedActivity && (
                  <ActivityCard activity={pinnedActivity} surface="default" pinned />
                )}
                {logs?.pages ? (
                  mixedLogs.items.map((mixed) => {
                    if (mixed.side === 'second') {
                      return (
                        <SelectableStemLog
                          key={mixed.item._id}
                          log={mixed.item}
                          tree={tree}
                          selection={stemSelection}
                        />
                      );
                    }
                    const entry = mixed.item;
                    if (!entry.isPlaylistGroup && entry.logs[0]._id === pinnedLogId) {
                      return null;
                    }
                    const card = entry.isPlaylistGroup ? (
                      <PlaylistBatchCard
                        key={entry.key}
                        logs={entry.logs}
                        user={username}
                      />
                    ) : (
                      <LogCard
                        key={entry.logs[0]._id}
                        log={entry.logs[0]}
                        user={username}
                       
                      />
                    );
                    return (
                      <SelectableLogRow
                        key={entry.key}
                        ids={entry.logs.map((log) => log._id)}
                        selectedIds={selectedLogIds}
                        setSelectedIds={setSelectedLogIds}
                      >
                        {card}
                      </SelectableLogRow>
                    );
                  })
                ) : (
                  <div className="card w-full surface p-4">
                    <p className="text-center">No logs available</p>
                  </div>
                )}
                {logs?.pages && displayedLogs.length === 0 && stemLogs.length === 0 ? (
                  <div className="card w-full surface p-4">
                    <div className="alert alert-info">
                      <span>No logs match your search criteria</span>
                    </div>
                  </div>
                ) : null}
                <button
                  className="btn btn-primary w-full sm:btn-wide mt-2 self-center"
                  onClick={loadMoreLogs}
                  disabled={!(hasNextPage || hasMoreStem) || isFetchingNextPage || stem.query.isFetchingNextPage}
                >
                  {isFetchingNextPage || stem.query.isFetchingNextPage ? (
                    <Spinner size="sm" />
                  ) : hasNextPage || hasMoreStem ? (
                    'Load More'
                  ) : (
                    'Nothing more to load'
                  )}
                </button>
              </>
            ) : (
              // Show ALL: unified chronological mix
              <>
                {pinnedActivity && (
                  <ActivityCard activity={pinnedActivity} surface="default" pinned />
                )}
                {unifiedFeed.length === 0 && !pinnedActivity ? (
                  <div className="card w-full surface p-4">
                    <p className="text-center text-base-content/70">
                      No activity yet
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {visibleUnifiedFeed.map((item) => {
                      if (item.kind === 'achievement') {
                        return (
                          <AchievementFeedItem key={`ach-${item.data.key}`} achievement={item.data} />
                        );
                      }
                      if (item.kind === 'post') {
                        return (
                          <ActivityCard
                            key={`activity-${item.data._id}`}
                            activity={item.data}
                            surface="default"
                          />
                        );
                      }
                      if (item.kind === 'stem') {
                        return <StemLogCard key={item.data._id} log={item.data} tree={tree} />;
                      }
                      // Log: find group
                      const log = item.data;
                      const groupKey =
                        log.playlistBatchId?.trim() || `single:${log._id}`;
                      const entry = groupedLogs.find((g) => g.key === groupKey);
                      if (!entry) return null;
                      // Skip non-representative logs in a group
                      if (entry.logs[0]._id !== log._id) return null;
                      return entry.isPlaylistGroup ? (
                        <PlaylistBatchCard
                          key={entry.key}
                          logs={entry.logs}
                          user={username}
                        />
                      ) : (
                        <LogCard
                          key={entry.logs[0]._id}
                          log={entry.logs[0]}
                          user={username}
                        />
                      );
                    })}
                  </div>
                )}
                {logs?.pages &&
                displayedLogs.length === 0 &&
                filteredAchievements.length === 0 &&
                stemLogs.length === 0 &&
                filteredPosts.length === 0 ? (
                  <div className="card w-full surface p-4">
                    <div className="alert alert-info">
                      <span>No activity matches your search criteria</span>
                    </div>
                  </div>
                ) : null}
                {hasMoreUnifiedActivity && (
                  <button
                    className="btn btn-primary w-full sm:btn-wide mt-2 self-center"
                    onClick={() => void loadMoreUnifiedActivity()}
                    disabled={isFetchingNextPage}
                  >
                    {isFetchingNextPage ? (
                      <Spinner size="sm" />
                    ) : (
                      'Load More'
                    )}
                  </button>
                )}
              </>
            )}
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Achievement Showcase Widget ─────────────────────────────────────────────

function AchievementShowcaseWidget({ username }: { username: string }) {
  const { data: achievements, isLoading } = useAchievements();

  const [selected, setSelected] = useState<IAchievement | null>(null);

  const earned = achievements?.filter((a) => a.isEarned) ?? [];
  const topAchievements = [...earned]
    .sort((a, b) => {
      const rarityOrder = {
        secret: 0,
        legendary: 1,
        epic: 2,
        rare: 3,
        uncommon: 4,
        common: 5,
      };
      return (rarityOrder[a.rarity] ?? 6) - (rarityOrder[b.rarity] ?? 6);
    })
    .slice(0, 6);

  if (!isLoading && earned.length === 0) return null;

  return (
    <div className="card w-full surface">
      <div className="card-body w-full p-4 sm:p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="card-title text-base">Achievements</h2>
          <Link
            to={`/user/${username}/achievements`}
            className="btn btn-ghost btn-xs opacity-60 hover:opacity-100"
          >
            View all
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="skeleton aspect-square w-full rounded-xl"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {topAchievements.map((a) => {
              const color = RARITY_COLOR[a.rarity] ?? RARITY_COLOR.common;
              return (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => setSelected(a)}
                  title={achievementName(a.key)}
                  className="group flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-base-300 bg-base-200/40 p-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-base-200 hover:shadow-lg"
                >
                  <div
                    className="flex items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105"
                    style={{
                      width: 52,
                      height: 52,
                      background: rarityTint(a.rarity, '14'),
                      borderColor: rarityTint(a.rarity, '40'),
                    }}
                  >
                    <AchievementGlyph slug={achievementIcon(a.key)} pixels={32} color={color} />
                  </div>
                  <span className="line-clamp-2 w-full text-center text-xs font-semibold leading-tight text-base-content/90">
                    {achievementName(a.key)}
                  </span>
                  <span
                    className="text-xs font-medium capitalize leading-none"
                    style={{ color }}
                  >
                    {a.rarity}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {earned.length > 0 && (
          <p className="text-xs opacity-40 mt-3">
            {earned.length} achievement{earned.length !== 1 ? 's' : ''} earned
          </p>
        )}
      </div>

      {selected && (
        <AchievementDetailModal
          achievement={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

export default ProfileScreen;
