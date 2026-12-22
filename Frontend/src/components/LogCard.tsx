import Spinner from './ui/Spinner';
import DropdownSelect from './ui/DropdownSelect';
import { isMobileApp } from '../utils/nativeRuntime';
import FeedCard from './social/FeedCard';
import Modal from './ui/Modal';
import Button from './ui/Button';
import { useMutation } from '@tanstack/react-query';
import Field from './ui/Field';
import DatePickerInput from './ui/DatePickerInput';
import { Link } from 'react-router-dom';
import type { ILog, ILogSocial, IUpdateLogRequest } from '../types';
import UserAvatar from './UserAvatar';
import {
  ensureLogActivityFn,
  pinActivityFn,
  unpinActivityFn,
} from '../api/activitiesApi';
import { invalidateSocialQueries } from '../utils/socialQueries';
import { hasEnthusiastAccess } from '../utils/premiumAccess';

import {
  Trash,
  Clock,
  TrendingUp,
  Book,
  BookOpen,
  Play,
  GamepadDirectional,
  Video,
  Volume2,
  Clapperboard,
  MonitorPlay,
  Ellipsis,
  Gauge,
  Calendar,
  Timer,
  Pencil,
  Share2,
  Tag,
  X,
  Pin,
  PinOff,
} from 'lucide-react';

import {
  deleteLogFn,
  updateLogFn,
} from '../api/trackerApi';
import { toast } from 'react-toastify';
import queryClient from '../queryClient';
import { useUserDataStore } from '../store/userData';
import { useRef, useState } from 'react';
import { validateUpdateLogData } from '../utils/validation';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useTimezone } from '../hooks/useTimezone';
import { renderMarkdownWithSpoilers } from '../utils/markdown';
import MarkdownContent from './ui/MarkdownContent';
import { MentionButton } from './mentions/MentionPicker';
import {
  getDayKeyInTimezone,
  getTimeInTimezone,
  zonedDayTimeToUtc,
} from '../utils/timezone';
import TagSelector from './TagSelector';
import { getApiErrorMessage } from '../utils/apiError';
import VnRoutePicker from './vn/VnRoutePicker';
import ImmersionLanguagePicker from './ImmersionLanguagePicker';
import { languageName, logLanguage } from '../utils/immersionLanguages';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import {
  NO_VN_ROUTE,
  isVndbMediaId,
  resolveVnRouteChoice,
  type VnRouteChoice,
} from '../utils/vnRoutes';
import { MEDIA_TYPE_CLASSES } from '../constants/mediaColors';
import { displayNameOf } from '../utils/displayName';
import { invalidateProgressQueries } from '../utils/logQueryInvalidation';
import { OFFLINE_STATUS_LABELS } from '../constants/labels';

/**
 * Module scope, so the label is a key into `common:mediaTypes` rather than
 * text: a literal here would never update on a language change. Colours come
 * from `constants/mediaColors`, which is also what the charts read, so a log
 * card and a chart segment can never disagree about what "anime" looks like.
 */
const logTypeConfig = {
  'light-novel': {
    label: 'Light Novel',
    icon: Book,
    ...MEDIA_TYPE_CLASSES['light-novel'],
  },
  reading: {
    label: 'Reading',
    icon: Book,
    ...MEDIA_TYPE_CLASSES.reading,
  },
  anime: {
    label: 'Anime',
    icon: Play,
    ...MEDIA_TYPE_CLASSES.anime,
  },
  vn: {
    label: 'Visual Novel',
    icon: GamepadDirectional,
    ...MEDIA_TYPE_CLASSES.vn,
  },
  game: {
    label: 'Video Game',
    icon: GamepadDirectional,
    ...MEDIA_TYPE_CLASSES.game,
  },
  video: {
    label: 'Video',
    icon: Video,
    ...MEDIA_TYPE_CLASSES.video,
  },
  manga: {
    label: 'Manga',
    icon: Book,
    ...MEDIA_TYPE_CLASSES.manga,
  },
  audio: {
    label: 'Audio',
    icon: Volume2,
    ...MEDIA_TYPE_CLASSES.audio,
  },
  movie: {
    label: 'Movie',
    icon: Clapperboard,
    ...MEDIA_TYPE_CLASSES.movie,
  },
  'tv show': {
    label: 'TV Show',
    icon: MonitorPlay,
    ...MEDIA_TYPE_CLASSES['tv show'],
  },
  book: {
    label: 'Book',
    icon: BookOpen,
    ...MEDIA_TYPE_CLASSES.book,
  },
  other: {
    label: 'Other',
    icon: Ellipsis,
    ...MEDIA_TYPE_CLASSES.other,
  },
} as const;

type EditLogFormState = {
  description: string;
  mediaTitle: string;
  type: ILog['type'];
  /** Calendar day (YYYY-MM-DD) in the user's configured timezone. */
  date: string;
  /** Wall-clock time (HH:mm) in the user's configured timezone. */
  timeOfDay: string;
  episodes: number;
  volume: number;
  pages: number;
  chars: number;
  hours: number;
  minutes: number;
  tags: string[];
};

/** Null clears an amount that the log had. Undefined keeps the saved amount. */
function amountChange(value: number, saved?: number | null): number | null | undefined {
  if (value) return value;
  return saved ? null : undefined;
}

function extractTagIds(tags?: ILog['tags']): string[] {
  if (!tags) return [];

  return (tags as Array<string | { _id?: string }>)
    .map((tag) => {
      if (typeof tag === 'string') return tag;
      return tag?._id ?? '';
    })
    .filter((id): id is string => Boolean(id));
}

interface LogCardProps {
  log: ILog;
  /** The username of the log owner. */
  user?: string;
  selectionMode?: boolean;
  /** Show the owner above the title, as in the global feed. */
  actor?: { username: string; avatar?: string; deleted?: boolean };
  /** Replace `log.social`, for example with the feed activity of the log. */
  social?: ILogSocial | null;
  pinned?: boolean;
  domId?: string;
  highlighted?: boolean;
  surface?: 'default' | 'muted';
}

function LogCard({
  log,
  user: logUser,
  selectionMode = false,
  actor,
  social: socialOverride,
  pinned = false,
  domId,
  highlighted = false,
  surface = 'default',
}: LogCardProps) {
  const {
    description,
    xp,
    xpBreakdown,
    date,
    type,
    episodes,
    volume,
    pages,
    time,
    chars,
    media,
    mediaTitle,
    manabeId,
    unknownDate,
  } = log;
  const customTitle = !log.mediaId ? mediaTitle?.trim() || '' : '';
  const { user } = useUserDataStore();
  const { formatRelativeDate, formatDateTime, formatNumber } =
    useDateFormatting();
  const { timezone } = useTimezone();
  const mediaTitles =
    media && typeof media === 'object' && media.title
      ? [
          media.title.contentTitleNative,
          media.title.contentTitleRomaji,
          media.title.contentTitleEnglish,
        ]
      : [];
  // Imports and older logs store the media title in the description.
  // Titles can contain markdown characters, such as tildes, so show them as text.
  const descriptionIsTitle =
    !!description &&
    mediaTitles.some((title) => title?.trim() === description.trim());
  const renderedDescription =
    description && !descriptionIsTitle
      ? renderMarkdownWithSpoilers(description)
      : '';

  const formatDuration = (minutes: number) =>
    minutes >= 60
      ? `${Math.floor(minutes / 60)}h ${minutes % 60}m`
      : `${minutes}m`;
  const deleteModalRef = useRef<HTMLDialogElement>(null);
  const editModalRef = useRef<HTMLDialogElement>(null);
  const [nativeEditDirty, setNativeEditDirty] = useState(false);
  const [createdActivityId, setCreatedActivityId] = useState<string | null>(null);
  const [discardEditOpen, setDiscardEditOpen] = useState(false);
  const requestEditClose = () => {
    if (isMobileApp() && nativeEditDirty) setDiscardEditOpen(true);
    else editModalRef.current?.close();
  };
  const detailsModalRef = useRef<HTMLDialogElement>(null);
  const isOwner = logUser === user?.username;

  const buildEditState = (): EditLogFormState => ({
    // Logs without a comment store the custom title as the description.
    description: customTitle && description === customTitle ? '' : description || '',
    mediaTitle: customTitle,
    type,
    // Convert the saved date to the user's timezone. This matches streak and heatmap dates.
    // The edit form then preserves the displayed date and original time.
    date: date ? getDayKeyInTimezone(date, timezone) : '',
    timeOfDay: date ? getTimeInTimezone(date, timezone) : '',
    episodes: episodes || 0,
    volume: volume || 0,
    pages: pages || 0,
    chars: chars || 0,
    hours: time ? Math.floor(time / 60) : 0,
    minutes: time ? time % 60 : 0,
    tags: extractTagIds(log.tags),
  });

  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [editRoute, setEditRoute] = useState<VnRouteChoice>(() =>
    log.vnRoute ? { kind: 'route', routeId: log.vnRoute } : NO_VN_ROUTE
  );
  const [editData, setEditData] = useState<EditLogFormState>(() =>
    buildEditState()
  );
  const [editLanguage, setEditLanguage] = useState(() => logLanguage(log));
  const [editErrors, setEditErrors] = useState<Record<string, string>>(
    {}
  );

  const typeConfig = logTypeConfig[type];
  const TypeIcon = typeConfig.icon;
  const typeLabel = typeConfig.label;

  const relativeDate = unknownDate
    ? 'Unknown'
    : date
      ? formatRelativeDate(date)
      : '';
  const fullDate = unknownDate
    ? 'Unknown date'
    : date
      ? formatDateTime(date)
      : '';

  const logTitle =
    media && typeof media === 'object' && media.title?.contentTitleNative
      ? media.title.contentTitleNative
      : customTitle || description || 'Untitled Log';

  const displayTitle =
    !isMobileApp() && logTitle.length > 35 ? `${logTitle.slice(0, 35)}...` : logTitle;

  const { mutate: deleteLog, isPending: loadingDeleteLog } = useMutation({
    mutationFn: (id: string) =>
      deleteLogFn(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          if (!Array.isArray(key)) return false;
          return key.some((k) => k === 'logs' || k === 'user');
        },
      });
      invalidateProgressQueries(queryClient);
      void invalidateSocialQueries(queryClient);
      toast.success('Log deleted successfully!');
      deleteModalRef.current?.close();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error));
    },
  });

  const { mutate: updateLog, isPending: loadingUpdateLog } = useMutation({
    mutationFn: (data: IUpdateLogRequest) =>
      updateLogFn(log._id, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          if (!Array.isArray(key)) return false;
          return key.some((k) => k === 'logs' || k === 'user');
        },
      });
      invalidateProgressQueries(queryClient);
      void invalidateSocialQueries(queryClient);
      toast.success('Log updated successfully!');
      setNativeEditDirty(false);
      editModalRef.current?.close();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error));
    },
  });

  function openEditModal() {
    setNativeEditDirty(false);
    setEditErrors({});
    setEditData(buildEditState());
    setEditRoute(log.vnRoute ? { kind: 'route', routeId: log.vnRoute } : NO_VN_ROUTE);
    setEditLanguage(logLanguage(log));
    editModalRef.current?.showModal();
  }

  function openDetailsModal() {
    detailsModalRef.current?.showModal();
  }

  async function handleEditSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    const editedTitle = editData.mediaTitle.trim();
    const editedDescription = editData.description.trim() ? editData.description : editedTitle;

    const validation = validateUpdateLogData({
      description: editedDescription,
      type: editData.type,
      hours: editData.hours,
      minutes: editData.minutes,
      episodes: editData.episodes,
      volume: editData.volume,
      chars: editData.chars,
      pages: editData.pages,
    });

    setEditErrors(validation.errors);

    if (!validation.isValid) {
      toast.error('Please fix validation errors');
      return;
    }

    const totalMinutes = editData.hours * 60 + editData.minutes;

    // Compare in the user's timezone, the same frame the form was filled from.
    const originalDay = date ? getDayKeyInTimezone(date, timezone) : '';
    const originalTime = date ? getTimeInTimezone(date, timezone) : '';
    const hasDateChanged =
      editData.date !== originalDay || editData.timeOfDay !== originalTime;

    const updateData: IUpdateLogRequest = {
      description: editedDescription,
      mediaTitle: !log.mediaId ? editedTitle : undefined,
      type: editData.type,
      // Only send the date when the day or the time of day actually moved. The
      // instant is rebuilt from the user's timezone so the log lands on the day
      // they picked once streaks and the heatmap re-derive it.
      date:
        hasDateChanged && editData.date
          ? zonedDayTimeToUtc(
              editData.date,
              editData.timeOfDay || '00:00',
              timezone
            )
          : undefined,
      time: amountChange(totalMinutes, log.time),
      episodes: amountChange(editData.episodes, log.episodes),
      volume: amountChange(editData.volume, log.volume),
      pages: amountChange(editData.pages, log.pages),
      chars: amountChange(editData.chars, log.chars),
      tags: editData.tags,
      language: editLanguage !== logLanguage(log) ? editLanguage : undefined,
    };

    if (editData.type === 'vn' && isVndbMediaId(log.mediaId)) {
      try {
        const routeId = await resolveVnRouteChoice(log.mediaId, editRoute);
        if (routeId !== (log.vnRoute ?? null)) updateData.vnRoute = routeId;
      } catch (error) {
        toast.error(getApiErrorMessage(error));
        return;
      }
    }

    // Remove undefined values
    Object.keys(updateData).forEach((key) => {
      if (updateData[key as keyof IUpdateLogRequest] === undefined) {
        delete updateData[key as keyof IUpdateLogRequest];
      }
    });

    updateLog(updateData);
  }

  function preventNegativeValues(e: React.InputEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    if (input.valueAsNumber < 0) {
      input.value = '0';
    }
  }

  function getQuantityInfo() {
    const info: {
      label: string;
      value: string | number;
      icon?: React.ElementType;
      tooltip?: string;
    }[] = [];

    if ((type === 'anime' || type === 'tv show') && episodes) {
      info.push({
        label: 'Episodes',
        value: episodes,
        icon: Play,
        tooltip: time
          ? `${episodes} episodes • ${time} minutes total`
          : `${episodes} episodes watched`,
      });
    } else if (type === 'manga' || type === 'book') {
      if (pages) {
        info.push({
          label: 'Pages',
          value: pages,
          icon: Book,
          tooltip: chars
            ? `${pages} pages • ${formatNumber(chars)} characters`
            : `${pages} pages read`,
        });
      }
      if (chars) {
        const readingSpeed =
          time && chars ? Math.round((chars / time) * 60) : null;
        info.push({
          label: 'Characters',
          value: formatNumber(chars),
          icon: Book,
          tooltip: readingSpeed
            ? `${formatNumber(chars)} characters • ${time ?? ''} min • ${readingSpeed} chars/hour`
            : `${formatNumber(chars)} characters read`,
        });

        if (readingSpeed && time) {
          info.push({
            label: 'Speed',
            value: `${readingSpeed}/hr`,
            icon: Gauge,
            tooltip: `Reading speed: ${readingSpeed} characters per hour`,
          });
        }

        if (time) {
          const timeStr = formatDuration(time);
          info.push({
            label: 'Time',
            value: timeStr,
            icon: Timer,
            tooltip: `${time} minutes spent reading manga`,
          });
        }
      } else if (time && !chars) {
        const timeStr = formatDuration(time);
        info.push({
          label: 'Time',
          value: timeStr,
          icon: Clock,
          tooltip: `${time} minutes spent reading`,
        });
      }
    } else if (
      type === 'vn' ||
      type === 'game' ||
      type === 'reading' ||
      type === 'light-novel'
    ) {
      if (chars) {
        const readingSpeed =
          time && chars ? Math.round((chars / time) * 60) : null;
        info.push({
          label: 'Characters',
          value: formatNumber(chars),
          icon: Book,
          tooltip: readingSpeed
            ? `${formatNumber(chars)} characters • ${time ?? ''} min • ${readingSpeed} chars/hour`
            : `${formatNumber(chars)} characters read`,
        });

        if (readingSpeed && time) {
          info.push({
            label: 'Speed',
            value: `${readingSpeed}/hr`,
            icon: Gauge,
            tooltip: `Reading speed: ${readingSpeed} characters per hour`,
          });
        }

        if (time) {
          const timeStr = formatDuration(time);
          info.push({
            label: 'Time',
            value: timeStr,
            icon: Timer,
            tooltip: `${time} minutes spent reading`,
          });
        }
      } else if (time && !chars) {
        const timeStr = formatDuration(time);
        info.push({
          label: 'Time',
          value: timeStr,
          icon: Clock,
          tooltip: `${time} minutes spent reading`,
        });
      }
    } else if (
      (type === 'video' || type === 'audio' || type === 'movie') &&
      time
    ) {
      const timeStr = formatDuration(time);
      info.push({
        label: 'Time',
        value: timeStr,
        icon: Clock,
        tooltip: `${time} minutes of ${typeLabel.toLowerCase()} content`,
      });
    }

    return info;
  }

  function getReadingSpeed() {
    if (
      (type === 'reading' ||
        type === 'light-novel' ||
        type === 'vn' ||
        type === 'game' ||
        type === 'book') &&
      chars &&
      time &&
      time > 0
    ) {
      return Math.round((chars / time) * 60);
    }
    return null;
  }

  const quantityInfo = getQuantityInfo();
  const readingSpeed = getReadingSpeed();

  // Difficulty bonus: XP earned above the time-based base because the content
  // was hard relative to the user's comfort. Only present (and only worth
  // surfacing) when the multiplier actually pushed XP above baseXp.
  const difficultyBonus =
    xpBreakdown && xpBreakdown.baseXp > 0 && xp > xpBreakdown.baseXp
      ? xp - xpBreakdown.baseXp
      : 0;
  const bonusMultiplier = difficultyBonus
    ? `x${xpBreakdown!.multiplier.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}`
    : '';
  const xpTooltip =
    difficultyBonus > 0
      ? `Experience gained: ${xp} points (${xpBreakdown!.baseXp} base + ${difficultyBonus} difficulty bonus, ${bonusMultiplier})`
      : `Experience gained: ${xp} points`;

  function handleShare() {
    const shareUrl = `${window.location.origin}/shared-log/${log._id}`;

    if (navigator.share) {
      // Use native sharing if available
      navigator
        .share({
          title: `Check out this ${typeLabel} log: ${logTitle}`,
          text: `I logged "${logTitle}" and thought you might want to create a similar log!`,
          url: shareUrl,
        })
        .catch(() => {
          // Fallback to clipboard
          copyToClipboard(shareUrl);
        });
    } else {
      // Fallback to clipboard
      copyToClipboard(shareUrl);
    }
  }

  function copyToClipboard(text: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        toast.success('Share link copied to clipboard!');
      })
      .catch(() => {
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        toast.success('Share link copied to clipboard!');
      });
  }

  // One learned language needs no label, unless the log has another one.
  const languages = useImmersionLanguages();
  const shownLanguage = logLanguage(log);
  const languageBadge = (languages.length > 1 || shownLanguage !== languages[0]) && (
    <span className="badge badge-ghost badge-sm shrink-0">
      {languageName(shownLanguage)}
    </span>
  );

  const typeBadge = (
    <span className={`native-log-type badge badge-soft badge-sm gap-1 shrink-0 ${typeConfig.bgColor} ${typeConfig.color}`}>
      <TypeIcon className="w-3 h-3 shrink-0" />
      {typeLabel}
    </span>
  );

  const social = socialOverride !== undefined ? socialOverride : log.social;
  const activityId = social?.activityId ?? createdActivityId;

  // Older logs and imports get their feed activity on the first pin.
  async function ensureActivityId() {
    if (activityId) return activityId;
    const result = await ensureLogActivityFn(log._id);
    setCreatedActivityId(result.activityId);
    return result.activityId;
  }

  const canPin = isOwner && Boolean(social) && (pinned || hasEnthusiastAccess(user));
  const pinLocked = isOwner && Boolean(social) && !pinned && !hasEnthusiastAccess(user);
  const { mutate: togglePin, isPending: pinPending } = useMutation({
    mutationFn: async () => {
      if (pinned) return unpinActivityFn();
      return pinActivityFn(await ensureActivityId());
    },
    onSuccess: () => {
      toast.success(pinned ? 'Unpinned from your profile' : 'Pinned to your profile');
      void invalidateSocialQueries(queryClient);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const mediaHref =
    media && typeof media === 'object' && media.contentId && media.type
      ? `/${encodeURIComponent(media.type)}/${media.contentId}${logUser ? `/${encodeURIComponent(logUser)}` : ''}`
      : null;
  const blurCover =
    Boolean(user?.settings?.blurAdultContent ?? true) &&
    (media?.type === 'vn' ? Boolean(media?.isAdultImage) : Boolean(media?.isAdult));
  const cover =
    mediaHref && media?.contentImage
      ? { src: media.contentImage, href: mediaHref, alt: logTitle, blur: blurCover }
      : null;

  return (
    <>
      <div className="space-y-3">
      <FeedCard
        id={domId}
        surface={surface}
        highlighted={highlighted}
        className="native-log-card group"
        ariaLabel={`Log entry: ${logTitle}`}
        cover={cover}
      >
          <header className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              {actor?.deleted && (
                <span className="mb-1 block truncate text-sm font-semibold text-base-content/70">
                  {displayNameOf(actor)}
                </span>
              )}
              {actor && !actor.deleted && (
                <Link
                  to={`/user/${encodeURIComponent(actor.username)}`}
                  className="mb-1 flex min-w-0 items-center gap-2 no-underline"
                >
                  {!cover && (
                    <UserAvatar
                      username={actor.username}
                      avatar={actor.avatar}
                      containerClassName="h-6 w-6 shrink-0 overflow-hidden rounded-full"
                      imageClassName="h-full w-full object-cover"
                      fallbackClassName="flex h-full w-full items-center justify-center bg-base-300"
                      textClassName="text-xs font-semibold"
                    />
                  )}
                  <span className="link-hover truncate text-sm font-semibold text-primary">
                    {displayNameOf(actor)}
                  </span>
                </Link>
              )}
              {log.offlineStatus && (
                <span className="badge badge-warning badge-sm mb-1">{OFFLINE_STATUS_LABELS[log.offlineStatus]}</span>
              )}
              {mediaHref ? (
                <Link
                  to={mediaHref}
                  className="block break-words font-semibold text-base leading-tight text-base-content group-hover:text-primary transition-colors duration-200 no-underline hover:no-underline"
                  title={logTitle}
                >
                  {displayTitle}
                </Link>
              ) : (
                <h2
                  className="break-words font-semibold text-base leading-tight text-base-content"
                  title={logTitle}
                >
                  {displayTitle}
                </h2>
              )}

              {media &&
                typeof media === 'object' &&
                media.title?.contentTitleEnglish &&
                media.title.contentTitleEnglish.trim() !== logTitle.trim() && (
                  <p className="text-sm text-base-content/70 mt-1 leading-tight">
                    {media.title.contentTitleEnglish.length > 45
                      ? `${media.title.contentTitleEnglish.slice(0, 45)}...`
                      : media.title.contentTitleEnglish}
                  </p>
                )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <div className="tooltip tooltip-left" data-tip={fullDate}>
                <time
                  className="cursor-help text-xs text-base-content/70"
                  dateTime={
                    !unknownDate && date
                      ? typeof date === 'string'
                        ? date
                        : date.toISOString()
                      : undefined
                  }
                >
                  {relativeDate}
                </time>
              </div>
              {isOwner && !selectionMode && !log.offlineStatus && (
                <div className="dropdown dropdown-end">
                  <button
                    tabIndex={0}
                    className="btn btn-ghost btn-sm btn-square"
                    aria-label="Log options"
                  >
                    <Ellipsis className="w-4 h-4" />
                  </button>
                  <ul className="dropdown-content menu p-2 surface-raised w-48 z-50">
                    <li>
                      <button
                        onClick={handleShare}
                        className="text-success hover:bg-success/10 gap-2"
                      >
                        <Share2 className="w-4 h-4" />
                        Share
                      </button>
                    </li>
                    {canPin && (
                      <li>
                        <button
                          onClick={() => togglePin()}
                          disabled={pinPending}
                          className="text-primary hover:bg-primary/10 gap-2"
                        >
                          {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                          {pinned ? 'Unpin from profile' : 'Pin to profile'}
                        </button>
                      </li>
                    )}
                    {pinLocked && (
                      <li className="menu-disabled" title="Pinning to your profile is available for Enthusiast and Consumer supporters">
                        <span className="gap-2">
                          <Pin className="w-4 h-4" />
                          Pin to profile
                        </span>
                      </li>
                    )}
                    <li>
                      <button
                        onClick={openDetailsModal}
                        className="text-info hover:bg-info/10 gap-2"
                      >
                        <Book className="w-4 h-4" />
                        Details
                      </button>
                    </li>
                    <li>
                      <button
                        onClick={openEditModal}
                        className="text-warning hover:bg-warning/10 gap-2"
                      >
                        <Pencil className="w-4 h-4" />
                        Edit
                      </button>
                    </li>
                    <li>
                      <button
                        onClick={() => deleteModalRef.current?.showModal()}
                        className="text-error hover:bg-error/10 gap-2"
                      >
                        <Trash className="w-4 h-4" />
                        Delete
                      </button>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </header>

          {description &&
            description.trim() !== '' &&
            description !== logTitle &&
            (!(
              media &&
              typeof media === 'object' &&
              media.title?.contentTitleEnglish
            ) ||
              description !== media.title.contentTitleEnglish) && (
              descriptionIsTitle ? (
                <p className="text-sm text-base-content/80 mt-2 leading-snug line-clamp-3">
                  {description}
                </p>
              ) : (
                <MarkdownContent
                  inlineOnly
                  className="prose prose-sm max-w-none text-base-content/80 mt-2 leading-snug line-clamp-3 [&>*]:my-0 [&_p]:my-0"
                  html={renderedDescription}
                />
              )
            )}

          {(quantityInfo.length > 0 || (log.tags && log.tags.length > 0)) && (
            <div className="mt-2 flex flex-wrap gap-2">
              {quantityInfo.map((info, index) => (
                <div
                  key={index}
                  className={`tooltip ${info.tooltip ? 'tooltip-left md:tooltip-bottom' : ''}`}
                  data-tip={info.tooltip}
                >
                  <div
                    className={`badge badge-soft badge-sm gap-1 ${typeConfig.bgColor} ${typeConfig.color}`}
                  >
                    {info.icon && <info.icon className="w-3 h-3" />}
                    <span className="text-xs">
                      {info.label}:{' '}
                      <span className="font-semibold">{info.value}</span>
                    </span>
                  </div>
                </div>
              ))}
              {log.tags?.map((tag) => {
                const tagData = typeof tag === 'object' ? tag : null;
                if (!tagData) return null;

                return (
                  <span
                    key={tagData._id}
                    className="badge badge-sm"
                    style={{
                      backgroundColor: `${tagData.color}20`,
                      border: `2px solid ${tagData.color}`,
                      color: tagData.color,
                    }}
                  >
                    {tagData.name}
                  </span>
                );
              })}
            </div>
          )}

          <footer className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 pt-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {typeBadge}
              {languageBadge}
              <div
                className="tooltip tooltip-right md:tooltip-top"
                data-tip={xpTooltip}
              >
                <span className={`badge badge-outline badge-sm gap-1 ${typeConfig.color}`}>
                  <TrendingUp className="w-3 h-3" />
                  <span className="font-bold">{log.offlineStatus ? 'Pending' : `${xp} XP`}</span>
                  {difficultyBonus > 0 && (
                    <span className="text-[0.65rem] font-semibold opacity-70">
                      {bonusMultiplier}
                    </span>
                  )}
                </span>
              </div>
              {pinned && (
                <span className="badge badge-soft badge-primary badge-sm gap-1">
                  <Pin className="h-3 w-3" />
                  Pinned
                </span>
              )}
            </div>
          </footer>
      </FeedCard>
      </div>

      <dialog
        ref={detailsModalRef}
        className="modal modal-bottom sm:modal-middle"
        aria-labelledby="details-modal-title"
      >
        <div className="modal-box max-w-2xl">
          <div className="flex justify-between items-start mb-6">
            <div className="flex items-center gap-3">
              <div className={`p-3 ${typeConfig.bgColor} rounded-lg`}>
                <TypeIcon className={`w-6 h-6 ${typeConfig.color}`} />
              </div>
              <div>
                <h3 id="details-modal-title" className="font-bold text-xl">
                  Log Details
                </h3>
                <div className={`badge ${typeConfig.color} gap-1 mt-1`}>
                  <TypeIcon className="w-3 h-3" />
                  {typeLabel}
                </div>
              </div>
            </div>
            <form method="dialog">
              <button className="btn btn-ghost btn-sm btn-circle">✕</button>
            </form>
          </div>

          <div className="space-y-6">
            <div className="card surface-muted">
              <div className="card-body p-4">
                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                  <Book className="w-5 h-5" />
                  Content Information
                </h4>

                <div className="space-y-3">
                  <div>
                    <span className="font-medium">
                      Title:
                    </span>
                    <p className="text-base-content mt-1">{logTitle}</p>
                  </div>

                  {media &&
                    typeof media === 'object' &&
                    media.title?.contentTitleEnglish && (
                      <div>
                        <span className="font-medium">
                          English Title:
                        </span>
                        <p className="text-base-content mt-1">
                          {media.title.contentTitleEnglish}
                        </p>
                      </div>
                    )}

                  {media &&
                    typeof media === 'object' &&
                    media.title?.contentTitleRomaji && (
                      <div>
                        <span className="font-medium">
                          Romaji Title:
                        </span>
                        <p className="text-base-content mt-1">
                          {media.title.contentTitleRomaji}
                        </p>
                      </div>
                    )}

                  {description && description !== logTitle && (
                    <div>
                      <span className="font-medium">
                        Description:
                      </span>
                      {descriptionIsTitle ? (
                        <p className="text-base-content mt-1">{description}</p>
                      ) : (
                        <MarkdownContent
                          className="prose prose-sm max-w-none text-base-content mt-1"
                          html={renderedDescription}
                        />
                      )}
                    </div>
                  )}

                  {media && typeof media === 'object' && media.type && (
                    <div>
                      <span className="font-medium">
                        Media Type:
                      </span>
                      <span className="badge badge-outline ml-2 capitalize">
                        {media.type === 'vn'
                          ? 'Visual Novel'
                          : media.type === 'game'
                            ? 'Video Game'
                            : media.type === 'light-novel'
                              ? 'Light Novel'
                              : media.type}
                      </span>
                    </div>
                  )}

                  {media && typeof media === 'object' && media.contentId && (
                    <div>
                      <span className="font-medium">
                        Content ID:
                      </span>
                      <span className="font-mono text-xs bg-base-300 px-2 py-1 rounded ml-2">
                        {media.contentId}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="card surface-muted">
              <div className="card-body p-4">
                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Activity Statistics
                </h4>

                <div className="grid grid-cols-2 gap-4">
                  <div className="stat surface p-3">
                    <div className="stat-title text-xs">
                      Experience Gained
                    </div>
                    <div className={`stat-value text-2xl ${typeConfig.color}`}>
                      {xp}
                    </div>
                    <div className="stat-desc">XP Points</div>
                  </div>

                  {time && time > 0 ? (
                    <div className="stat surface p-3">
                      <div className="stat-title text-xs">
                        Time Spent
                      </div>
                      <div className="stat-value text-2xl text-info">
                        {formatDuration(time)}
                      </div>
                      <div className="stat-desc">{time} minutes</div>
                    </div>
                  ) : null}

                  {episodes ? (
                    <div className="stat surface p-3">
                      <div className="stat-title text-xs">
                        Episodes
                      </div>
                      <div className="stat-value text-2xl text-secondary">
                        {episodes}
                      </div>
                      <div className="stat-desc">Watched</div>
                    </div>
                  ) : null}

                  {pages && pages > 0 ? (
                    <div className="stat surface p-3">
                      <div className="stat-title text-xs">
                        Pages
                      </div>
                      <div className="stat-value text-2xl text-warning">
                        {pages}
                      </div>
                      <div className="stat-desc">Read</div>
                    </div>
                  ) : null}

                  {chars ? (
                    <div className="stat surface p-3">
                      <div className="stat-title text-xs">
                        Characters
                      </div>
                      <div className="stat-value text-lg text-accent">
                        {formatNumber(chars)}
                      </div>
                      <div className="stat-desc">Read</div>
                    </div>
                  ) : null}

                  {readingSpeed && (
                    <div className="stat surface p-3">
                      <div className="stat-title text-xs">
                        Reading Speed
                      </div>
                      <div className="stat-value text-xl text-success">
                        {readingSpeed}
                      </div>
                      <div className="stat-desc">
                        chars/hour
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {log.tags && log.tags.length > 0 && (
              <div className="card surface-muted">
                <div className="card-body p-4">
                  <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
                      />
                    </svg>
                    Tags
                  </h4>

                  <div className="flex flex-wrap gap-2">
                    {log.tags.map((tag) => {
                      const tagData = typeof tag === 'object' ? tag : null;
                      if (!tagData) return null;

                      return (
                        <span
                          key={tagData._id}
                          className="badge badge-lg"
                          style={{
                            backgroundColor: `${tagData.color}20`,
                            border: `2px solid ${tagData.color}`,
                            color: tagData.color,
                          }}
                        >
                          {tagData.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="card surface-muted">
              <div className="card-body p-4">
                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                  <Calendar className="w-5 h-5" />
                  Date & Time
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="font-medium">Created:</span>
                    <p className="text-base-content mt-1">{fullDate}</p>
                    {!unknownDate ? (
                      <p className="text-sm text-base-content/70">
                        {relativeDate}
                      </p>
                    ) : null}
                  </div>

                  {time ? (
                    <div>
                      <span className="font-medium">
                        Duration:
                      </span>
                      <p className="text-base-content mt-1">
                        {time >= 60
                          ? `${Math.floor(time / 60)} hour${Math.floor(time / 60) !== 1 ? 's' : ''} and ${time % 60} minute${time % 60 !== 1 ? 's' : ''}`
                          : `${time} minute${time !== 1 ? 's' : ''}`}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Media Details (if available) */}
            {media && typeof media === 'object' && (
              <div className="card surface-muted">
                <div className="card-body p-4">
                  <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                    <Video className="w-5 h-5" />
                    Media Details
                  </h4>

                  <div className="space-y-3">
                    <div>
                      <span className="font-medium">
                        Content ID:
                      </span>
                      <span className="font-mono text-xs bg-base-300 px-2 py-1 rounded ml-2">
                        {media.contentId}
                      </span>
                    </div>

                    <div>
                      <span className="font-medium">
                        Media Type:
                      </span>
                      <span className="badge badge-outline ml-2 capitalize">
                        {media.type === 'vn'
                          ? 'Visual Novel'
                          : media.type === 'game'
                            ? 'Video Game'
                            : media.type === 'light-novel'
                              ? 'Light Novel'
                              : media.type}
                      </span>
                    </div>

                    <div>
                      <span className="font-medium">
                        Available Titles:
                      </span>
                      <div className="mt-1 space-y-1">
                        {media.title?.contentTitleNative && (
                          <div className="text-sm">
                            <span className="font-medium">
                              Native:
                            </span>{' '}
                            {media.title.contentTitleNative}
                          </div>
                        )}
                        {media.title?.contentTitleEnglish && (
                          <div className="text-sm">
                            <span className="font-medium">
                              English:
                            </span>{' '}
                            {media.title.contentTitleEnglish}
                          </div>
                        )}
                        {media.title?.contentTitleRomaji && (
                          <div className="text-sm">
                            <span className="font-medium">
                              Romaji:
                            </span>{' '}
                            {media.title.contentTitleRomaji}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="card surface-muted">
              <div className="card-body p-4">
                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                  <Gauge className="w-5 h-5" />
                  Technical Details
                </h4>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="font-medium">Log ID:</span>
                    <span className="font-mono text-xs bg-base-300 px-2 py-1 rounded">
                      {log._id}
                    </span>
                  </div>

                  {logUser ? (
                    <div className="flex justify-between">
                      <span className="font-medium">User:</span>
                      <span>{logUser}</span>
                    </div>
                  ) : null}

                  {manabeId ? (
                    <div className="flex justify-between">
                      <span className="font-medium">
                        Manabe id:
                      </span>
                      <span>{manabeId}</span>
                    </div>
                  ) : null}

                  <div className="flex justify-between">
                    <span className="font-medium">
                      Content Type:
                    </span>
                    <span className="capitalize">
                      {type === 'vn'
                        ? 'visual novel'
                        : type === 'game'
                          ? 'video game'
                          : type === 'light-novel'
                            ? 'light novel'
                            : type}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="modal-action mt-6">
            <form method="dialog" className="w-full">
              <button className="btn btn-outline w-full">
                Close
              </button>
            </form>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button aria-label="Close modal">close</button>
        </form>
      </dialog>

      <dialog
        ref={deleteModalRef}
        className="modal modal-bottom sm:modal-middle"
        aria-labelledby="delete-modal-title"
        aria-describedby="delete-modal-description"
      >
        <div className="modal-box border border-error/20">
          <div className="flex gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-error/10 flex items-center justify-center">
              <Trash className="text-error" />
            </div>
            <div>
              <h3
                id="delete-modal-title"
                className="font-bold text-lg text-error"
              >
                Delete Log Entry
              </h3>
              <p className="text-sm text-base-content/70">
                This action cannot be undone
              </p>
            </div>
          </div>

          <div className="divider my-4"></div>

          <div id="delete-modal-description" className="space-y-3">
            <p className="text-base-content">Are you sure you want to delete this log entry?</p>
            <div className="alert alert-warning">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="stroke-current shrink-0 w-6"
                fill="none"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <div>
                <h4 className="font-semibold">"{displayTitle}"</h4>
                <div className="text-sm opacity-80">
                  {xp} XP • {typeLabel} • {relativeDate}
                  {readingSpeed && ` • ${readingSpeed} chars/hour`}
                </div>
              </div>
            </div>
          </div>

          <div className="modal-action flex-col sm:flex-row gap-3 mt-6">
            <button
              onClick={() => deleteLog(log._id)}
              disabled={loadingDeleteLog}
              className="btn btn-error w-full sm:w-auto order-2 sm:order-1"
            >
              {loadingDeleteLog ? (
                <>
                  <Spinner size="sm" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash className="w-4 h-4" />
                  Delete Log
                </>
              )}
            </button>
            <form
              method="dialog"
              className="w-full sm:w-auto order-1 sm:order-2"
            >
              <button className="btn btn-outline w-full" type="submit">
                Cancel
              </button>
            </form>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button aria-label="Close modal">close</button>
        </form>
      </dialog>

      <dialog ref={editModalRef} className="modal modal-bottom sm:modal-middle" onCancel={(event) => { event.preventDefault(); requestEditClose(); }}>
        <div className="modal-box max-w-2xl">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-3">
              <div className={`p-3 ${typeConfig.bgColor} rounded-lg`}>
                <Pencil className={`w-6 h-6 ${typeConfig.color}`} />
              </div>
              <div>
                <h3 id="edit-modal-title" className="font-bold text-xl">
                  Edit Log Entry
                </h3>
              </div>
            </div>
            <form method="dialog" onSubmit={(event) => { if (isMobileApp()) { event.preventDefault(); requestEditClose(); } }}><button className="btn btn-ghost btn-sm btn-circle" aria-label="Close modal"><X className="w-4 h-4" /></button></form>
          </div>

          <form onSubmit={handleEditSubmit} className="space-y-6" onChangeCapture={() => setNativeEditDirty(true)}>
            {Object.keys(editErrors).length > 0 && (
              <div className="alert alert-error">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="stroke-current shrink-0 w-6 h-6"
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
                <div>
                  <h4 className="font-bold">Please fix the following errors:</h4>
                  <ul className="list-disc list-inside text-sm mt-1">
                    {Object.entries(editErrors).map(([field, error]) => (
                      <li key={field}>{error}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="card surface-muted">
              <div className="card-body p-4">
                <h4 className="font-semibold text-lg mb-4">
                  Basic Information
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {!log.mediaId && (
                    <Field label="Edit Log Entry" className="md:col-span-2">
                      <input
                        type="text"
                        className="input w-full focus:input-primary"
                        value={editData.mediaTitle}
                        onChange={(e) =>
                          setEditData((prev) => ({
                            ...prev,
                            mediaTitle: e.target.value,
                          }))
                        }
                        placeholder="Title of the work"
                      />
                    </Field>
                  )}
                  <Field
                    label="Description"
                    aside={
                      <span className="inline-flex items-center gap-1">
                        Markdown supported
                        <MentionButton
                          className="btn btn-ghost btn-xs btn-square"
                          value={editData.description}
                          onChange={(description) =>
                            setEditData((prev) => ({ ...prev, description }))
                          }
                          textareaRef={descriptionRef}
                        />
                      </span>
                    }
                    required={!editData.mediaTitle.trim()}
                    className="md:col-span-2"
                  >
                    <textarea
                      ref={descriptionRef}
                      className="textarea w-full"
                      rows={3}
                      value={editData.description}
                      onChange={(e) =>
                        setEditData({
                          ...editData,
                          description: e.target.value,
                        })
                      }
                      placeholder="Enter description"
                      required={!editData.mediaTitle.trim()}
                    ></textarea>
                  </Field>

                  <Field label="Type">
                    <DropdownSelect
                      className="select w-full"
                      value={editData.type === 'other' ? '' : editData.type}
                      onChange={(e) => {
                        const nextType = e.target.value as ILog['type'];
                        setEditData((prev) => ({
                          ...prev,
                          type: nextType,
                          episodes: nextType === 'anime' ? prev.episodes : 0,
                          chars: [
                            'light-novel',
                            'reading',
                            'vn',
                            'game',
                            'manga',
                            'book',
                          ].includes(nextType)
                            ? prev.chars
                            : 0,
                          volume: ['manga', 'light-novel'].includes(nextType)
                            ? prev.volume
                            : 0,
                          pages: ['manga', 'book'].includes(nextType)
                            ? prev.pages
                            : 0,
                        }));
                      }}
                    >
                      {editData.type === 'other' && (
                        <option value="" disabled>
                          Select the log type
                        </option>
                      )}
                      <option value="light-novel">
                        Light Novel
                      </option>
                      <option value="reading">
                        Reading
                      </option>
                      <option value="anime">
                        Anime
                      </option>
                      <option value="vn">Visual Novel</option>
                      <option value="game">
                        Video Game
                      </option>
                      <option value="video">
                        Video
                      </option>
                      <option value="manga">
                        Manga
                      </option>
                      <option value="book">
                        Book
                      </option>
                      <option value="audio">
                        Audio
                      </option>
                      <option value="movie">
                        Movie
                      </option>
                      <option value="tv show">
                        TV Show
                      </option>
                    </DropdownSelect>
                  </Field>

                  <Field label="Date">
                    <DatePickerInput
                      value={editData.date}
                      onChange={(date) => {
                        setNativeEditDirty(true);
                        setEditData({ ...editData, date });
                      }}
                    />
                  </Field>

                  <Field label="Time">
                    <input
                      type="time"
                      className="input w-full"
                      value={editData.timeOfDay}
                      onChange={(e) =>
                        setEditData({ ...editData, timeOfDay: e.target.value })
                      }
                    />
                    <span className="label">
                      {`Shown in your timezone (${timezone})`}
                    </span>
                  </Field>
                </div>
              </div>
            </div>

            <div className="card surface-muted">
              <div className="card-body p-4">
                <h4 className="font-semibold text-lg mb-4">
                  Activity Details
                </h4>

                <div className="space-y-4">
                  <Field label="Time Spent">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <input
                          type="number"
                          min="0"
                          className="input w-full"
                          value={editData.hours || ''}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              hours: Number(e.target.value),
                            })
                          }
                          onInput={preventNegativeValues}
                          placeholder="Hours"
                        />
                        <div className="label">
                          <span>Hours</span>
                        </div>
                      </div>
                      <div>
                        <input
                          type="number"
                          min="0"
                          max="59"
                          className="input w-full"
                          value={editData.minutes || ''}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              minutes: Number(e.target.value),
                            })
                          }
                          onInput={preventNegativeValues}
                          placeholder="Minutes"
                        />
                        <div className="label">
                          <span>Minutes</span>
                        </div>
                      </div>
                    </div>
                  </Field>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {editData.type === 'anime' && (
                      <Field label="Episodes">
                        <input
                          type="number"
                          min="0"
                          className="input w-full"
                          value={editData.episodes || ''}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              episodes: Number(e.target.value),
                            })
                          }
                          onInput={preventNegativeValues}
                          placeholder="Number of episodes"
                        />
                      </Field>
                    )}

                    {(editData.type === 'reading' ||
                      editData.type === 'light-novel' ||
                      editData.type === 'vn' ||
                      editData.type === 'game' ||
                      editData.type === 'manga' ||
                      editData.type === 'book') && (
                      <Field label="Characters">
                        <input
                          type="number"
                          min="0"
                          className="input w-full"
                          value={editData.chars || ''}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              chars: Number(e.target.value),
                            })
                          }
                          onInput={preventNegativeValues}
                          placeholder="Number of characters"
                        />
                      </Field>
                    )}

                    {editData.type === 'vn' && isVndbMediaId(log.mediaId) && (
                      <VnRoutePicker
                        mediaId={log.mediaId}
                        value={editRoute}
                        onChange={setEditRoute}
                        preselectLast={false}
                      />
                    )}

                    <ImmersionLanguagePicker value={editLanguage} onChange={setEditLanguage} />

                    {(editData.type === 'manga' ||
                      editData.type === 'light-novel') && (
                      <Field label="Volume">
                        <input
                          type="number"
                          min="0"
                          className="input w-full"
                          value={editData.volume || ''}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              volume: Number(e.target.value),
                            })
                          }
                          onInput={preventNegativeValues}
                          placeholder="Volume number"
                        />
                      </Field>
                    )}

                    {(editData.type === 'manga' ||
                      editData.type === 'book') && (
                      <Field label="Pages">
                        <input
                          type="number"
                          min="0"
                          className="input w-full"
                          value={editData.pages || ''}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              pages: Number(e.target.value),
                            })
                          }
                          onInput={preventNegativeValues}
                          placeholder="Number of pages"
                        />
                      </Field>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="card surface-muted">
              <div className="card-body p-4">
                <h4 className="font-semibold text-lg mb-4 flex items-center gap-2">
                  <Tag className="w-5 h-5" />
                  Tags
                </h4>
                <TagSelector
                  selectedTags={editData.tags}
                  onChange={(tags) => {
                    setNativeEditDirty(true);
                    setEditData((prev) => ({
                      ...prev,
                      tags,
                    }));
                  }}
                  label="Tags (optional)"
                />
              </div>
            </div>

            <div className="modal-action flex-col sm:flex-row gap-3 pt-4">
              <button
                type="submit"
                className="btn btn-primary w-full sm:w-auto order-2 sm:order-1"
                disabled={
                  loadingUpdateLog ||
                  editData.type === 'other' ||
                  Object.keys(editErrors).length > 0
                }
              >
                {loadingUpdateLog ? (
                  <>
                    <Spinner size="sm" />
                    Updating...
                  </>
                ) : (
                  <>
                    <Pencil className="w-4 h-4" />
                    Update Log
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn btn-outline w-full sm:w-auto order-1 sm:order-2"
                onClick={requestEditClose}
                disabled={loadingUpdateLog}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
        <form method="dialog" className="modal-backdrop">
          <button type="button" onClick={requestEditClose} aria-label="Close modal">close</button>
        </form>
      </dialog>
      <Modal open={discardEditOpen} onClose={() => setDiscardEditOpen(false)} title="Unsaved changes" actions={<><Button appearance="ghost" onClick={() => setDiscardEditOpen(false)}>Keep editing</Button><Button variant="error" onClick={() => { setNativeEditDirty(false); setDiscardEditOpen(false); editModalRef.current?.close(); }}>Discard</Button></>}><p>Leaving now will discard the changes in this form.</p></Modal>
    </>
  );
}

export default LogCard;
