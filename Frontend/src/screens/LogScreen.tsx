import FailedSources from '../components/FailedSources';
import Spinner from '../components/ui/Spinner';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation, type Location } from 'react-router-dom';
import Field from '../components/ui/Field';
import { MentionButton } from '../components/mentions/MentionPicker';
import { takeNoteDraftFn } from '../api/notesApi';
import { useNotebook } from '../hooks/useNotebook';
import { notebookOfLog } from '../utils/notebooks';
import DatePickerInput from '../components/ui/DatePickerInput';
import { hasAdultCover } from '../utils/adultCover';
import { formatDateValue, parseDateValue } from '../utils/dateInput';
import {
  ICreateLog,
  ILog,
  ILoginResponse,
  IMediaDocument,
  youtubeChannelInfo,
} from '../types';
import {
  createLogFn,
  createLogOnceFn,
  getMediaFn,
  getUserFn,
  getUserLogsFn,
  searchYouTubePlaylistFn,
  IPlaylistResult,
} from '../api/trackerApi';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import BookSourceSelect from '../components/BookSourceSelect';
import { useReadingPage } from '../hooks/useReadingPage';
import { isLink } from '../utils/readingLink';
import { useBookSource } from '../hooks/useBookSource';
import ImmersionLanguagePicker from '../components/ImmersionLanguagePicker';
import { useLogLanguage } from '../hooks/useLogLanguage';
import { useLeaveLog, useTakeMeasuredTime } from '../hooks/useLogStart';
import VnRoutePicker from '../components/vn/VnRoutePicker';
import {
  NO_VN_ROUTE,
  isVndbMediaId,
  resolveVnRouteChoice,
  type VnRouteChoice,
} from '../utils/vnRoutes';
import { getApiErrorMessage } from '../utils/apiError';
import { bookDetails } from '../utils/bookDetails';
import useSearch from '../hooks/useSearch';
import { useUserDataStore } from '../store/userData';
import { validateLogData } from '../utils/validation';
import { askAboutOddLog, confirmOddLogs, oddReasons, oddText } from '../utils/oddLog';
import { invalidateLogScreenQueries, invalidateProgressQueries } from '../utils/logQueryInvalidation.js';
import MediaStats from '../components/MediaStats';
import TagSelector from '../components/TagSelector';
import {
  CircleCheck,
  CircleX,
  Clapperboard,
  Clock,
  Info,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import OwnTitleModal from '../components/OwnTitleModal';
import Button from '../components/ui/Button';
import PlaylistSelectorModal, {
  PlaylistVideoWithOverride,
} from '../components/PlaylistSelectorModal';
import { LOG_TYPE_OPTIONS } from '../utils/logTypes';
import { textLang, titleLang } from '../utils/mediaTitle';
import { useTimezone } from '../hooks/useTimezone';
import { momentOfLog } from '../utils/logTimes';
import { hasMeasuredTime, readLogStart, type LogStart } from '../utils/logStart';
import UnsavedChangesGuard from '../components/UnsavedChangesGuard';
import { plural } from '../utils/plural';
import {
  getDeckForVolume,
  readLastLoggedVolume,
  writeLastLoggedVolume,
} from '../utils/volumes';
import { passLogsIn } from '../utils/repeats';

interface logDataType {
  type: ILog['type'] | null;
  titleNative: string;
  titleRomaji: string;
  titleEnglish: string;
  description: string;
  mediaDescription: {
    description: string;
    language: 'eng' | 'jpn' | 'spa';
  }[];
  mediaName: string;
  mediaId: string;
  episodes: number;
  duration: number;
  customDuration?: number;
  synonyms: string[];
  isAdult: boolean;
  isAdultImage?: boolean;
  watchedEpisodes: number;
  time: number;
  chars: number;
  readChars: number;
  logVolume: number | undefined;
  pages: number;
  readPages: number;
  chapters: undefined | number;
  volumes: undefined | number;
  pageCount?: number;
  authors?: string[];
  publishedDate?: string;
  hours: number;
  minutes: number;
  showTime: boolean;
  showChars: boolean;
  img: undefined | string;
  cover: undefined | string;
  unknownDate: boolean;
  date: Date | undefined;
  runtime?: number;
  youtubeChannelInfo: youtubeChannelInfo | null;
}

const createInitialLogState = (
  type: ILog['type'] | null = null
): logDataType => ({
  type,
  titleNative: '',
  titleRomaji: '',
  titleEnglish: '',
  description: '',
  mediaDescription: [
    {
      description: '',
      language: 'eng',
    },
  ],
  mediaName: '',
  mediaId: '',
  episodes: 0,
  duration: 0,
  customDuration: undefined,
  synonyms: [],
  isAdult: false,
  isAdultImage: false,
  watchedEpisodes: 0,
  time: 0,
  chars: 0,
  readChars: 0,
  logVolume: undefined,
  pages: 0,
  readPages: 0,
  chapters: undefined,
  volumes: undefined,
  pageCount: undefined,
  authors: undefined,
  publishedDate: undefined,
  hours: 0,
  minutes: 0,
  showTime: false,
  showChars: false,
  img: undefined,
  cover: undefined,
  unknownDate: false,
  date: undefined,
  runtime: undefined,
  youtubeChannelInfo: null,
});

/** The length of an anime episode without a known length, as the server counts it. */
const DEFAULT_EPISODE_MINUTES = 24;

/** The fields that come from the chosen title, and not from the owner. */
const TITLE_FIELDS = [
  'mediaId', 'titleNative', 'titleRomaji', 'titleEnglish', 'mediaDescription', 'episodes', 'duration', 'synonyms',
  'isAdult', 'isAdultImage', 'logVolume', 'chapters', 'volumes', 'pageCount', 'authors', 'publishedDate', 'img', 'cover',
  'runtime', 'youtubeChannelInfo',
] as const;

/** Forgets the chosen title. The name and the amounts stay. */
const withoutTitle = (data: logDataType): logDataType => {
  const blank = createInitialLogState(data.type);
  return { ...data, ...Object.fromEntries(TITLE_FIELDS.map((field) => [field, blank[field]])) };
};

/** Puts the name and the measured amounts of a start in the form. */
const withValues = (data: logDataType, values: LogStart['values']): logDataType => ({
  ...data,
  mediaName: values?.description ?? data.mediaName,
  hours: values?.hours ?? data.hours,
  minutes: values?.minutes ?? data.minutes,
  readChars: values?.chars ?? data.readChars,
  date: parseDateValue(values?.day) ?? data.date,
});

const createStartedLogState = ({ title, values }: LogStart): logDataType => {
  const blank = createInitialLogState(title?.type ?? values?.type);
  if (!title) return withValues(blank, values);
  const { contentId, type } = title;
  const runtime = type === 'movie' ? (title.runtime ?? 0) : 0;
  return withValues(
    {
      ...blank,
      mediaId: contentId,
      mediaName: title.title.contentTitleNative,
      titleNative: title.title.contentTitleNative,
      titleRomaji: title.title.contentTitleRomaji ?? '',
      titleEnglish: title.title.contentTitleEnglish ?? '',
      img: title.contentImage,
      cover: title.coverImage,
      isAdult: title.isAdult,
      isAdultImage: title.isAdultImage ?? false,
      episodes: title.episodes ?? 0,
      duration: title.episodeDuration || (type === 'anime' ? DEFAULT_EPISODE_MINUTES : 0),
      chapters: title.chapters,
      volumes: title.volumes,
      logVolume: type === 'manga' || type === 'light-novel' ? readLastLoggedVolume(type, contentId) : undefined,
      hours: Math.floor(runtime / 60),
      minutes: runtime % 60,
    },
    values
  );
};

// Date, privacy, and tags are shared form settings. They apply to every
// queued video at submit time.
interface QueuedVideo {
  key: number;
  data: logDataType;
}

const getVideoMinutes = (data: logDataType) => data.hours * 60 + data.minutes;

/** A new start on the log page replaces the form, although the path stays. */
const isSameLogForm = (current: Location, next: Location) =>
  current.pathname === next.pathname && !readLogStart(next.state) && !readLogStart(current.state);

/** The log form. A button of a title or of measured time opens it with a start. */
function LogScreen() {
  const location = useLocation();
  const start = readLogStart(location.state);
  // Another start is another form.
  return <LogForm key={start ? location.key : 'empty'} start={start} />;
}

function LogForm({ start }: { start?: LogStart }) {
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  // Keep the route choice with its VN, so a change of media clears it.
  const [vnRouteState, setVnRouteState] = useState<{
    mediaId: string;
    choice: VnRouteChoice;
  }>({ mediaId: '', choice: NO_VN_ROUTE });
  const [startData] = useState(() => (start ? createStartedLogState(start) : createInitialLogState()));
  const [logData, setLogData] = useState<logDataType>(startData);
  const language = useLogLanguage(logData.mediaId || undefined, logData.type, start?.values?.language);
  const isMeasured = Boolean(start && hasMeasuredTime(start));
  const measuredMinutes = (start?.values?.hours ?? 0) * 60 + (start?.values?.minutes ?? 0);
  // A title, an Anki deck, and a quiz have one type.
  const hasFixedType = Boolean(start?.title || ['anki', 'quiz'].includes(start?.measuredBy?.kind ?? ''));
  const leaveLog = useLeaveLog();
  const takeMeasuredTime = useTakeMeasuredTime();
  const formRef = useRef<HTMLFormElement>(null);
  const isSavedRef = useRef(false);
  const isOpenRef = useRef(true);
  useEffect(() => {
    isOpenRef.current = true;
    return () => {
      isOpenRef.current = false;
    };
  }, []);
  const focusAmount = start?.focusAmount;
  useEffect(() => {
    if (focusAmount) formRef.current?.querySelector<HTMLInputElement>('input[type="number"]')?.focus();
  }, [focusAmount]);
  const [dateInput, setDateInput] = useState(start?.values?.day ?? '');
  const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
  const [isAdvancedOptions, setIsAdvancedOptions] = useState<boolean>(Boolean(start?.values?.day));
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [videoQueue, setVideoQueue] = useState<QueuedVideo[]>([]);
  // Position of the form video between the saved videos.
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const videoQueueKeyRef = useRef(0);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  // The note that the owner wrote during the session starts the description.
  const notebook = notebookOfLog(logData.type, logData.mediaId);
  const notebookQuery = useNotebook(notebook);
  const isNoted = notebookQuery.data?.isOn ?? false;
  const titleKey = notebook ? `${logData.type}:${logData.mediaId}` : '';
  // An old answer of the cache could bring back a note that a log has already.
  const readingNote = isNoted && notebookQuery.isFetchedAfterMount ? notebookQuery.data?.draft ?? '' : '';
  const [usedNote, setUsedNote] = useState({ title: '', text: '' });
  useEffect(() => {
    if (usedNote.title === titleKey) return;
    if (usedNote.title) {
      // Another title must not get the note of this one.
      setLogData((prev) => (prev.description === usedNote.text ? { ...prev, description: '' } : prev));
      setUsedNote({ title: '', text: '' });
    } else if (readingNote) {
      setLogData((prev) => (prev.description ? prev : { ...prev, description: readingNote }));
      setUsedNote({ title: titleKey, text: readingNote });
    }
  }, [titleKey, readingNote, usedNote]);
  const hasDraft = Boolean(
    selectedTags.length || videoQueue.length ||
    (start
      ? JSON.stringify(usedNote.text && logData.description === usedNote.text ? { ...logData, description: startData.description } : logData) !==
        JSON.stringify(startData)
      : logData.mediaId || logData.mediaName || logData.hours || logData.minutes ||
        logData.watchedEpisodes || logData.readChars || logData.readPages)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const parsedDateInput = parseDateValue(dateInput);
  const isDateInputInvalid =
    !logData.unknownDate &&
    dateInput !== '' &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput) ||
      !parsedDateInput ||
      parsedDateInput > new Date());

  // ── Playlist state ────────────────────────────────────────────────────────
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [isFetchingPlaylist, setIsFetchingPlaylist] = useState(false);
  const [playlistResult, setPlaylistResult] = useState<IPlaylistResult | null>(
    null
  );
  const playlistBatchIdRef = useRef<string | null>(null);
  const [isBatchLogging, setIsBatchLogging] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  // ─────────────────────────────────────────────────────────────────────────

  const suggestionRef = useRef<HTMLDivElement>(null);
  const pendingVolumeRef = useRef<{
    type: ILog['type'] | null;
    mediaId?: string;
    volume?: number;
  } | null>(null);
  const { user, setUser } = useUserDataStore();
  const zone = useTimezone();

  const resolveNextRememberedVolume = async (
    type: 'manga' | 'light-novel',
    mediaId: string,
    submittedVolume: number
  ): Promise<number> => {
    if (!user?.username) return submittedVolume;

    try {
      const [mediaData, userLogs] = await Promise.all([
        getMediaFn(mediaId, type, user.username),
        getUserLogsFn(user.username, {
          mediaId,
          type,
          limit: 0,
          page: 1,
        }),
      ]);

      const logsArray = passLogsIn(Array.isArray(userLogs) ? userLogs : [], mediaData, language.value);
      const subDecks = mediaData?.jiten?.subDecks;
      const currentDeck = getDeckForVolume(subDecks, submittedVolume);
      const currentVolumeCharCount = currentDeck?.characterCount ?? 0;

      if (currentVolumeCharCount <= 0) return submittedVolume;

      const currentVolumeCharsRead = logsArray
        .filter((log) => log.volume === submittedVolume)
        .reduce((acc, log) => acc + (log.chars ?? 0), 0);

      if (currentVolumeCharsRead < currentVolumeCharCount) {
        return submittedVolume;
      }

      const totalVolumes =
        mediaData?.volumes ?? mediaData?.jiten?.subDecks?.length ?? 0;
      const canAdvance = totalVolumes > 0 && submittedVolume < totalVolumes;
      return canAdvance ? submittedVolume + 1 : submittedVolume;
    } catch {
      return submittedVolume;
    }
  };
  /** After the save of a log that another page started, goes back to that page. */
  const finishStart = async () => {
    if (!start) return;
    if (start.measuredBy) await takeMeasuredTime(start.measuredBy);
    // The user can leave the page before the server answers.
    if (!isOpenRef.current) return;
    isSavedRef.current = true;
    leaveLog(start, true);
  };

  // ── Playlist helpers ────────────────────────────────────────────────────────
  // queryClient is declared here so handlePlaylistConfirm can reference it
  const queryClient = useQueryClient();

  const detectPlaylistUrl = useCallback((value: string): string | null => {
    try {
      const parsed = new URL(
        value.startsWith('http://') || value.startsWith('https://')
          ? value
          : `https://${value}`
      );
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const isYouTubeHost = host.endsWith('youtube.com') || host === 'youtu.be';
      if (!isYouTubeHost) return null;
      const list = parsed.searchParams.get('list');
      if (list && list.length > 2) return value; // return original URL
    } catch {
      /* not a URL */
    }
    return null;
  }, []);

  const handlePlaylistPaste = useCallback(
    async (url: string) => {
      setPlaylistResult(null);
      playlistBatchIdRef.current = null;
      setPlaylistModalOpen(true);
      setIsFetchingPlaylist(true);
      try {
        const result = await searchYouTubePlaylistFn(url);
        setPlaylistResult(result);
      } catch (err) {
        toast.error(
          err instanceof AxiosError
            ? (err.response?.data?.message ?? 'Failed to load playlist')
            : 'Failed to load playlist'
        );
        setPlaylistModalOpen(false);
      } finally {
        setIsFetchingPlaylist(false);
      }
    },
    []
  );

  const handlePlaylistConfirm = async (selected: PlaylistVideoWithOverride[]) => {
    if (!selected.length) return [];
    const reasonsOf = ({ override }: PlaylistVideoWithOverride) =>
      oddReasons({ type: 'video', time: override.durationMinutes });
    const questions = selected.flatMap((row) =>
      reasonsOf(row).map((reason) => `${row.playlistVideo.video.title.contentTitleNative}: ${oddText(reason)}`)
    );
    if (questions.length && !(await confirmOddLogs(questions))) return selected;
    setIsBatchLogging(true);
    setBatchProgress({ current: 0, total: selected.length });
    // Another try of the failed videos belongs to the same playlist entry.
    playlistBatchIdRef.current ??=
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `playlist-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const playlistBatchId = playlistBatchIdRef.current;
    const playlistBatchTitle =
      playlistResult?.playlistTitle ?? 'YouTube playlist';

    const failed: PlaylistVideoWithOverride[] = [];
    for (const row of selected) {
      const { playlistVideo, override } = row;
      const { video, channel } = playlistVideo;
      const totalMinutes = override.durationMinutes;
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;

      try {
        await createLogFn({
          type: 'video',
          description: override.description || '',
          playlistBatchId,
          playlistBatchTitle,
          language: language.chosen,
          mediaId: channel.contentId,
          mediaData: {
            contentId: channel.contentId,
            contentTitleNative: channel.title.contentTitleNative,
            contentTitleEnglish:
              channel.title.contentTitleEnglish ??
              channel.title.contentTitleNative,
            contentImage: channel.contentImage ?? null,
            coverImage: channel.contentImage ?? null,
            description: undefined,
            isAdult: false,
          },
          time: hours * 60 + minutes || undefined,
          checked: reasonsOf(row).length ? ['odd'] : undefined,
          ...(override.unknownDate ? {} : momentOfLog(override.date, zone)),
          unknownDate: override.unknownDate,
          isAdult: false,
        } as ICreateLog);
      } catch (err) {
        console.error(
          'Playlist batch log error for video',
          video.contentId,
          err
        );
        failed.push(row);
      }

      setBatchProgress((prev) =>
        prev ? { ...prev, current: prev.current + 1 } : null
      );
    }

    setIsBatchLogging(false);
    setBatchProgress(null);
    if (!failed.length) {
      setPlaylistModalOpen(false);
      setPlaylistResult(null);
    }
    if (failed.length === selected.length) {
      toast.error('No videos were logged. Try again.');
      return failed;
    }

    void queryClient.invalidateQueries({
      predicate: (q) =>
        ['logs', user?.username, 'user', 'recentLogs', 'dailyGoals'].includes(
          q.queryKey[0] as string
        ),
    });
    invalidateProgressQueries(queryClient);
    invalidateLogScreenQueries(queryClient, 'video', user?.username);

    const message = `Logged ${selected.length - failed.length} of ${selected.length} playlist ${plural(selected.length, 'video', 'videos')}`;
    if (failed.length) toast.warning(`${message}. The others stay in the list.`);
    else {
      toast.success(message);
      await finishStart();
    }
    return failed;
  };

  // ── End playlist helpers ────────────────────────────────────────────────────

  // Refresh the stored user so the rest of the UI (header, profile)
  // reflects the new stats. The celebration overlay itself is driven
  // globally from the createLog response (see LogCelebrationHost).
  const refreshStoredUser = async () => {
    if (!user?.username) return;
    try {
      const updatedUser = await getUserFn(user.username);

      const loginResponse: ILoginResponse = {
        _id: updatedUser._id || user._id,
        username: updatedUser.username || user.username,
        stats: updatedUser.stats || user.stats,
        avatar: updatedUser.avatar ?? user.avatar,
        banner: updatedUser.banner ?? user.banner,
        settings: updatedUser.settings ?? user.settings,
        about: updatedUser.about ?? user.about,
      };
      setUser(loginResponse);
    } catch (e) {
      console.error('Error fetching user data:', e);
    }
  };

  // ── Video queue helpers ─────────────────────────────────────────────────────
  const createVideoEntry = (data: logDataType): QueuedVideo => ({
    key: ++videoQueueKeyRef.current,
    data,
  });

  const isCurrentVideoEmpty =
    !logData.mediaName.trim() && !logData.hours && !logData.minutes;

  // Return the full list in display order, with the video in the form at
  // its position. Return null when the form video is not valid.
  const collectVideoEntries = (): QueuedVideo[] | null => {
    if (isCurrentVideoEmpty) return videoQueue;
    if (!validateCurrentVideo()) return null;
    const entries = [...videoQueue];
    entries.splice(activeVideoIndex, 0, createVideoEntry(logData));
    return entries;
  };

  const loadVideoIntoForm = (data: logDataType) => {
    setLogData((prev) => ({
      ...data,
      unknownDate: prev.unknownDate,
      date: prev.date,
    }));
    setTouched({});
    setErrors({});
  };

  const validateCurrentVideo = () => {
    const videoTouched = { mediaName: true, hours: true, minutes: true };
    setTouched((prev) => ({ ...prev, ...videoTouched }));
    const validation = validateLogData(
      {
        type: logData.type,
        mediaName: logData.mediaName,
        watchedEpisodes: logData.watchedEpisodes,
        hours: logData.hours,
        minutes: logData.minutes,
        readChars: logData.readChars,
        readPages: logData.readPages,
      },
      videoTouched,
      measuredMinutes
    );
    setErrors(validation.errors);
    return validation.isValid && !!logData.mediaName.trim();
  };

  const handleAddVideo = () => {
    if (isCurrentVideoEmpty) {
      mediaInputRef.current?.focus();
      return;
    }
    const entries = collectVideoEntries();
    if (!entries) {
      toast.error('Please fix validation errors');
      return;
    }
    setVideoQueue(entries);
    setActiveVideoIndex(entries.length);
    loadVideoIntoForm(createInitialLogState('video'));
    mediaInputRef.current?.focus();
  };

  const handleEditVideo = (key: number) => {
    const entries = collectVideoEntries();
    if (!entries) {
      toast.error('Please fix validation errors');
      return;
    }
    const index = entries.findIndex((entry) => entry.key === key);
    if (index < 0) return;
    setVideoQueue(entries.filter((entry) => entry.key !== key));
    setActiveVideoIndex(index);
    loadVideoIntoForm(entries[index].data);
    mediaInputRef.current?.focus();
  };

  const removeQueuedVideo = (key: number) => {
    const index = videoQueue.findIndex((entry) => entry.key === key);
    if (index < 0) return;
    setVideoQueue((prev) => prev.filter((entry) => entry.key !== key));
    if (index < activeVideoIndex) setActiveVideoIndex((prev) => prev - 1);
  };

  const clearCurrentVideo = () => {
    loadVideoIntoForm(createInitialLogState('video'));
  };

  const submitVideoQueue = async (entries: QueuedVideo[]) => {
    if (!entries.length) return;
    setIsBatchLogging(true);
    setBatchProgress({ current: 0, total: entries.length });

    const moment = logData.unknownDate ? {} : momentOfLog(logData.date, zone);
    const failed: QueuedVideo[] = [];

    for (const entry of entries) {
      const { data } = entry;
      try {
        await createLogFn({
          type: 'video',
          mediaId: data.mediaId,
          language: language.chosen,
          description:
            data.description || (data.mediaId ? '' : data.mediaName),
          mediaTitle: data.mediaId ? undefined : data.mediaName.trim(),
          episodes: data.watchedEpisodes,
          time: getVideoMinutes(data) || undefined,
          ...moment,
          unknownDate: logData.unknownDate,
          tags: selectedTags.length > 0 ? selectedTags : undefined,
        } as ICreateLog);
      } catch (err) {
        console.error('Video queue log error for', data.mediaName, err);
        failed.push(entry);
      }
      setBatchProgress((prev) =>
        prev ? { ...prev, current: prev.current + 1 } : null
      );
    }

    setIsBatchLogging(false);
    setBatchProgress(null);
    // Keep failed videos in the list so the user can retry them.
    setVideoQueue(failed);
    setActiveVideoIndex(failed.length);

    const loggedCount = entries.length - failed.length;
    if (loggedCount === 0) {
      toast.error('An error occurred');
      return;
    }

    if (failed.length) {
      // The videos that stay in the list keep their shared date and tags.
      loadVideoIntoForm(createInitialLogState('video'));
    } else {
      setLogData(createInitialLogState('video'));
      setDateInput('');
      setSelectedTags([]);
      setTouched({});
      setErrors({});
    }

    void queryClient.invalidateQueries({
      predicate: (query) =>
        ['logs', user?.username, 'user', 'recentLogs'].includes(
          query.queryKey[0] as string
        ),
    });
    invalidateProgressQueries(queryClient);
    invalidateLogScreenQueries(queryClient, 'video', user?.username);

    const message = `Logged ${loggedCount} of ${entries.length} ${plural(entries.length, 'video', 'videos')}`;
    if (failed.length) {
      toast.warning(message);
    } else {
      toast.success(message);
      await finishStart();
    }

    await refreshStoredUser();
  };
  // ── End video queue helpers ─────────────────────────────────────────────────

  const [bookSource, setBookSource] = useBookSource();
  const {
    data: searchResult,
    error: searchError,
    isLoading: isSearching,
  } = useSearch(
    logData.type ?? '', // Always pass the type
    logData.mediaName, // Always pass the search term
    undefined,
    1,
    logData.type === 'book' ? 20 : 5,
    { source: bookSource }
  );
  const reading = useReadingPage(logData.type, logData.mediaName, searchResult, (title) => handleSuggestionClick(title));
  const { mutate: createLog, isPending: isLogCreating } = useMutation({
    mutationFn: (log: ICreateLog) => createLogOnceFn(log, start?.saveKey),
    onSuccess: async () => {
      const pendingVolume = pendingVolumeRef.current;
      if (
        pendingVolume?.mediaId &&
        pendingVolume?.volume &&
        pendingVolume.volume > 0 &&
        (pendingVolume.type === 'manga' || pendingVolume.type === 'light-novel')
      ) {
        const nextRememberedVolume = await resolveNextRememberedVolume(
          pendingVolume.type,
          pendingVolume.mediaId,
          pendingVolume.volume
        );

        writeLastLoggedVolume(
          pendingVolume.type,
          pendingVolume.mediaId,
          nextRememberedVolume
        );
      }
      pendingVolumeRef.current = null;
      if (notebook && usedNote.title === titleKey && logData.description) {
        await takeNoteDraftFn(notebook, usedNote.text).catch((error) => toast.error(getApiErrorMessage(error)));
      }
      void queryClient.invalidateQueries({ queryKey: ['notes'] });

      const currentType = logData.type;
      if (start) {
        await finishStart();
      } else {
        reading.reset();
        setLogData(createInitialLogState(currentType));
        setDateInput('');
        setSelectedTags([]);
        setTouched({});
        setVnRouteState({ mediaId: '', choice: NO_VN_ROUTE });
      }
      void queryClient.invalidateQueries({
        predicate: (query) =>
          ['logs', user?.username, 'user', 'recentLogs'].includes(
            query.queryKey[0] as string
          ),
      });
      invalidateProgressQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['vnRoutes'] });
      invalidateLogScreenQueries(queryClient, currentType, user?.username);

      await refreshStoredUser();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  // Real-time validation with touched state
  useEffect(() => {
    const validation = validateLogData(
      {
        type: logData.type,
        mediaName: logData.mediaName,
        watchedEpisodes: logData.watchedEpisodes,
        hours: logData.hours,
        minutes: logData.minutes,
        readChars: logData.readChars,
        readPages: logData.readPages,
      },
      touched,
      measuredMinutes
    );

    setErrors(validation.errors);
  }, [logData, touched, measuredMinutes]);

  const handleInputChange = (
    field: keyof typeof logData,
    value:
      | string
      | number
      | null
      | Date
      | boolean
      | string[]
      | undefined
      | youtubeChannelInfo
      | IMediaDocument['description']
  ) => {
    setLogData((prev) => ({ ...prev, [field]: value }));
  };

  function preventNegativeValues(e: React.InputEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    if (input.valueAsNumber < 0) input.value = '0';
  }

  // Enhanced field change handler with proper types
  const handleFieldChange = (
    field: keyof logDataType,
    value: string | number | boolean | Date | null | undefined
  ) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    handleInputChange(field, value);
  };

  const handleSuggestionClick = (
    group: IMediaDocument & { __youtubeChannelInfo?: youtubeChannelInfo }
  ) => {
    // Handle YouTube video selection
    if (logData.type === 'video' && group.__youtubeChannelInfo) {
      // Set video title as the media name without filling the optional notes.
      handleInputChange('mediaName', group.title.contentTitleNative);
      handleInputChange('titleNative', group.title.contentTitleNative);
      handleInputChange('titleEnglish', group.title.contentTitleEnglish);

      // Use channel ID as the mediaId (for grouping videos by channel)
      handleInputChange('mediaId', group.__youtubeChannelInfo.channelId);
      handleInputChange('img', group.contentImage);
      handleInputChange('cover', group.__youtubeChannelInfo.channelImage);

      // Store channel info for media creation
      handleInputChange('youtubeChannelInfo', {
        channelId: group.__youtubeChannelInfo.channelId,
        channelTitle: group.__youtubeChannelInfo.channelTitle,
        channelImage: group.__youtubeChannelInfo.channelImage,
        channelDescription: group.__youtubeChannelInfo.channelDescription,
      });

      // Auto-fill duration if available
      if (group.episodeDuration && !isMeasured) {
        const totalMinutes = group.episodeDuration;
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        handleInputChange('hours', hours);
        handleInputChange('minutes', minutes);
      }

      handleInputChange('logVolume', undefined);
    } else {
      // Handle regular AniList content
      handleInputChange('mediaName', group.title.contentTitleNative);
      handleInputChange('titleNative', group.title.contentTitleNative);
      handleInputChange('titleRomaji', group.title.contentTitleRomaji ?? '');
      handleInputChange('titleEnglish', group.title.contentTitleEnglish ?? '');
      handleInputChange('mediaId', group.contentId);
      if (reading.isReading) reading.take(group);
      handleInputChange('img', group.contentImage);
      handleInputChange('cover', group.coverImage);
      handleInputChange('isAdult', group.isAdult);
      handleInputChange('isAdultImage', group.isAdultImage ?? false);
      handleInputChange(
        'mediaDescription',
        group.description
          ? group.description
          : [{ description: '', language: 'eng' }]
      );

      // For anime and series, store additional episode information
      if (logData.type === 'anime' || logData.type === 'tv show') {
        if (group.episodes) {
          handleInputChange('episodes', group.episodes);
        }
        if (group.episodeDuration) {
          handleInputChange('duration', group.episodeDuration ?? undefined);
        }
        // Reset custom duration when selecting new media
        handleInputChange('customDuration', undefined);
      }

      // For manga, store chapter/volume information
      if (logData.type === 'manga' || logData.type === 'light-novel') {
        if (group.chapters) {
          handleInputChange('chapters', group.chapters);
        }
        if (group.volumes) {
          handleInputChange('volumes', group.volumes);
        }

        if (group.contentId) {
          handleInputChange(
            'logVolume',
            readLastLoggedVolume(logData.type, group.contentId)
          );
        }
      } else {
        handleInputChange('logVolume', undefined);
      }

      // For books, store the details of the source (page count, authors, date)
      if (logData.type === 'book') {
        handleInputChange('pageCount', group.pageCount);
        handleInputChange('authors', group.authors);
        handleInputChange('publishedDate', group.publishedDate);
      }

      // For movies, auto-populate time from runtime
      if (logData.type === 'movie' && group.runtime && !isMeasured) {
        const totalMinutes = group.runtime;
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        handleInputChange('hours', hours);
        handleInputChange('minutes', minutes);
      }
    }

    setIsSuggestionsOpen(false);
  };

  const [addingTitle, setAddingTitle] = useState(false);

  const logSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (logData.type === 'video' && videoQueue.length > 0) {
      if (isDateInputInvalid) {
        toast.error('Enter a valid date on or before today (YYYY-MM-DD)');
        return;
      }
      const entries = collectVideoEntries();
      if (!entries) {
        toast.error('Please fix all validation errors before submitting');
        return;
      }
      void submitVideoQueue(entries);
      return;
    }

    // Mark all relevant fields as touched for final validation
    const allTouched = {
      type: true,
      mediaName: true,
      episodes: ['anime', 'tv show'].includes(logData.type ?? ''),
      hours: true,
      minutes: true,
      chars: true,
      pages: true,
    };
    setTouched(allTouched);

    const validation = validateLogData(
      {
        type: logData.type,
        mediaName: logData.mediaName,
        watchedEpisodes: logData.watchedEpisodes,
        hours: logData.hours,
        minutes: logData.minutes,
        readChars: logData.readChars,
        readPages: logData.readPages,
      },
      allTouched,
      measuredMinutes
    );

    setErrors(validation.errors);

    if (!validation.isValid) {
      toast.error('Please fix all validation errors before submitting');
      return;
    }

    if (isDateInputInvalid) {
      toast.error('Enter a valid date on or before today (YYYY-MM-DD)');
      return;
    }

    const totalMinutes = logData.hours * 60 + logData.minutes;
    const marks = await askAboutOddLog(
      {
        type: logData.type,
        episodes: logData.watchedEpisodes,
        chars: logData.readChars,
        pages: logData.readPages,
        time: totalMinutes,
      },
      undefined,
      start?.values?.keptMinutes
    );
    if (!marks) return;

    // Prepare media data based on log type
    let mediaData = undefined;

    // The server knows the title of a start, or asks its source, so a part of its data must not replace it.
    const isStartTitle = Boolean(logData.mediaId) && logData.mediaId === start?.title?.contentId;
    if (!isStartTitle && logData.type !== 'video' && logData.type !== 'audio' && logData.type !== 'anki' && logData.type !== 'quiz') {
      // Regular AniList content
      mediaData = {
        contentId: logData.mediaId,
        contentTitleNative: logData.titleNative,
        contentTitleRomaji: logData.titleRomaji,
        contentTitleEnglish: logData.titleEnglish,
        contentImage: logData.img,
        coverImage: logData.cover,
        description: logData.mediaDescription,
        episodes: logData.episodes,
        episodeDuration: logData.duration,
        chapters: logData.chapters,
        volumes: logData.volumes,
        pageCount: logData.pageCount,
        authors: logData.authors,
        publishedDate: logData.publishedDate,
        isAdult: logData.isAdult,
        synonyms: logData.synonyms,
      };
    }

    pendingVolumeRef.current = {
      type: logData.type,
      mediaId: logData.mediaId,
      volume:
        (logData.type === 'manga' || logData.type === 'light-novel') &&
        typeof logData.logVolume === 'number' &&
        logData.logVolume > 0
          ? logData.logVolume
          : undefined,
    };

    let vnRoute: string | null = null;
    if (logData.type === 'vn' && isVndbMediaId(logData.mediaId)) {
      const choice =
        vnRouteState.mediaId === logData.mediaId ? vnRouteState.choice : NO_VN_ROUTE;
      try {
        vnRoute = await resolveVnRouteChoice(logData.mediaId, choice);
      } catch (error) {
        toast.error(getApiErrorMessage(error));
        return;
      }
    }

    createLog({
      type: logData.type,
      mediaId: logData.mediaId,
      language: language.submitted,
      vnRoute,
      description: logData.description || (logData.mediaId ? '' : logData.mediaName),
      mediaTitle: logData.mediaId ? undefined : logData.mediaName.trim(),
      mediaData,
      ...reading.fields,
      episodes: logData.watchedEpisodes,
      volume:
        (logData.type === 'manga' || logData.type === 'light-novel') &&
        typeof logData.logVolume === 'number' &&
        logData.logVolume > 0
          ? logData.logVolume
          : undefined,
      time: totalMinutes || undefined,
      chars: logData.readChars || undefined,
      pages: logData.readPages || undefined,
      ...(logData.unknownDate ? {} : momentOfLog(logData.date, zone, start?.values)),
      pace: start?.values?.pace,
      lookups: start?.values?.lookups,
      unknownDate: logData.unknownDate,
      tags: selectedTags.length > 0 ? selectedTags : undefined,
      ...marks,
    } as ICreateLog);
  };

  useEffect(() => {
    if (searchError) toast.error(getApiErrorMessage(searchError));
  }, [searchError]);

  const logTypeOptions = LOG_TYPE_OPTIONS.map(({ value, label }) => ({
    value,
    label,
  }));

  const isSeriesType = logData.type === 'anime' || logData.type === 'tv show';
  const isVideoMode = logData.type === 'video';
  const hasVideoQueue = isVideoMode && videoQueue.length > 0;
  const videoTotalCount = videoQueue.length + (isCurrentVideoEmpty ? 0 : 1);
  const videoTotalMinutes =
    videoQueue.reduce((sum, entry) => sum + getVideoMinutes(entry.data), 0) +
    getVideoMinutes(logData);

  const renderSavedVideo = (entry: QueuedVideo, position: number) => {
    const { data } = entry;
    const minutes = getVideoMinutes(data);
    return (
      <li
        key={entry.key}
        className="surface-muted flex items-center gap-3 p-2 pr-3"
      >
        <button
          type="button"
          className="flex flex-1 min-w-0 items-center gap-3 text-left cursor-pointer"
          onClick={() => handleEditVideo(entry.key)}
          disabled={isBatchLogging}
          title="Edit video"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-base-300 text-xs font-semibold">
            {position}
          </span>
          {data.img ? (
            <img
              src={data.img}
              alt={data.mediaName}
              className="hidden sm:block w-20 aspect-video shrink-0 rounded-box object-cover"
            />
          ) : (
            <span className="hidden sm:flex w-20 aspect-video shrink-0 items-center justify-center rounded-box bg-base-300 text-base-content/70">
              <Clapperboard className="w-5 h-5" />
            </span>
          )}
          <span className="flex-1 min-w-0">
            <span className="block truncate text-sm font-semibold">
              {data.mediaName}
            </span>
            <span className="block truncate text-xs text-base-content/70">
              <span className="sm:hidden">
                {`${minutes} min`} ·{' '}
              </span>
              {data.youtubeChannelInfo?.channelTitle ??
                'Custom title'}
            </span>
          </span>
        </button>
        <span className="badge badge-ghost hidden sm:inline-flex gap-1 shrink-0">
          <Clock className="w-3 h-3" />
          {`${minutes} min`}
        </span>
        <div className="flex shrink-0">
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-square"
            aria-label="Edit video"
            title="Edit video"
            onClick={() => handleEditVideo(entry.key)}
            disabled={isBatchLogging}
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-square"
            aria-label="Remove video"
            title="Remove video"
            onClick={() => removeQueuedVideo(entry.key)}
            disabled={isBatchLogging}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </li>
    );
  };

  const showEpisodesInMain = isSeriesType;
  const showTimeInMain = isMeasured || [
    'vn',
    'game',
    'video',
    'light-novel',
    'reading',
    'audio',
    'anki',
    'quiz',
    'manga',
    'movie',
    'book',
  ].includes(logData.type ?? '');
  const showCharsInMain = [
    'vn',
    'game',
    'light-novel',
    'reading',
    'manga',
    'book',
  ].includes(logData.type ?? '');
  const showPagesInMain = ['manga', 'light-novel', 'book'].includes(logData.type ?? '');

  const autoCalculatedTime = (() => {
    // A measured time is the real one.
    if (!isSeriesType || isMeasured) return null;
    const durationPerEpisode =
      logData.customDuration && logData.customDuration > 0
        ? logData.customDuration
        : logData.duration && logData.duration > 0
          ? logData.duration
          : null;
    if (!durationPerEpisode || !logData.watchedEpisodes) return null;
    const totalMinutes = logData.watchedEpisodes * durationPerEpisode;
    return {
      totalMinutes,
      hours: Math.floor(totalMinutes / 60),
      minutes: totalMinutes % 60,
    };
  })();

  const autoMinutes = autoCalculatedTime?.totalMinutes;
  // Only another number of episodes or another length replaces a time that the user typed.
  useEffect(() => {
    if (autoMinutes === undefined) return;
    setLogData((prev) => ({
      ...prev,
      hours: Math.floor(autoMinutes / 60),
      minutes: autoMinutes % 60,
    }));
  }, [autoMinutes]);

  return (
    <>
      <div className="pt-28 pb-16 px-4 flex justify-center items-start bg-base-200 min-h-screen">
        <div className="w-full max-w-6xl">
          <form ref={formRef} onSubmit={logSubmit} className="space-y-8">
            <div className="text-center">
              <h1 className="text-4xl font-bold mb-2">Log Your Immersion</h1>
              <p className="text-base-content/70">Log what you read, watch, play, or hear</p>
            </div>

            {!hasFixedType && (
              <div className="card surface">
                <div className="card-body">
                  <h2 className="card-title">1. What did you immerse in today?</h2>
                  <div
                    className={`grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 md:gap-4 p-2 rounded-lg ${
                      errors.type ? 'border-2 border-error' : ''
                    }`}
                  >
                    {logTypeOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={`btn btn-lg h-auto py-4 flex-col gap-2 transition-all duration-200 ${
                          logData.type === option.value
                            ? 'btn-primary scale-105'
                            : 'btn-outline'
                        }`}
                        onClick={() => {
                          const newType = option.value as ILog['type'];
                          // A measured time stays, because the form logs it.
                          setLogData(withValues(createInitialLogState(newType), start?.values));
                          reading.reset();
                          setDateInput('');
                          setSelectedTags([]);
                          setVideoQueue([]);
                          setActiveVideoIndex(0);
                          setTouched({});
                          setErrors({});
                          setIsSuggestionsOpen(false);
                          setIsAdvancedOptions(false);
                        }}
                      >
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                  {errors.type && (
                    <div className="text-error text-sm mt-2 flex items-center gap-1">
                      <CircleX /> {errors.type}
                    </div>
                  )}
                </div>
              </div>
            )}

            {logData.type && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                <div className="lg:col-span-3 space-y-6">
                  <div className="card surface">
                    <div className="card-body">
                      <h2 className="card-title">{hasFixedType ? 'Details' : '2. Fill in the details'}</h2>
                      {hasVideoQueue && activeVideoIndex > 0 && (
                        <ul className="space-y-2">
                          {videoQueue
                            .slice(0, activeVideoIndex)
                            .map((entry, index) =>
                              renderSavedVideo(entry, index + 1)
                            )}
                        </ul>
                      )}
                      <div
                        className={
                          hasVideoQueue
                            ? 'surface-muted p-4 space-y-4'
                            : 'contents'
                        }
                      >
                      {hasVideoQueue && (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-base-300 text-base-content text-xs font-semibold">
                              {activeVideoIndex + 1}
                            </span>
                            <span className="font-semibold">
                              {`Video ${activeVideoIndex + 1}`}
                            </span>
                            {hasVideoQueue && (
                              <span className="badge badge-primary badge-soft badge-sm">
                                Editing
                              </span>
                            )}
                          </div>
                          {hasVideoQueue && !isCurrentVideoEmpty && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={clearCurrentVideo}
                              disabled={isBatchLogging}
                            >
                              <Trash2 className="w-4 h-4" />
                              Clear
                            </button>
                          )}
                        </div>
                      )}
                      {logData.type === 'book' && (
                        <Field label="Book source">
                          <BookSourceSelect
                            className="w-full"
                            value={bookSource}
                            onChange={(source) => {
                              setBookSource(source);
                              mediaInputRef.current?.focus();
                            }}
                          />
                        </Field>
                      )}
                      <Field
                        label={
                          logData.type === 'video'
                            ? 'YouTube URL or Video Title'
                            : 'Media Name'
                        }
                      >
                        <div className="relative">
                          <input
                            ref={mediaInputRef}
                            type="text"
                            placeholder={
                              logData.type === 'video'
                                ? 'https://youtube.com/watch?v=... or video title'
                                : reading.isReading
                                  ? 'https://... or a title'
                                  : 'Search for media...'
                            }
                            className={`input w-full pr-10 ${
                              errors.mediaName
                                ? 'input-error'
                                : touched.mediaName &&
                                    logData.mediaName &&
                                    !errors.mediaName
                                  ? 'input-success'
                                  : ''
                            }`}
                            onFocus={() => setIsSuggestionsOpen(true)}
                            onBlur={() => {
                              setTimeout(() => {
                                // A choice of the book source can put the focus back.
                                if (document.activeElement !== mediaInputRef.current)
                                  setIsSuggestionsOpen(false);
                              }, 200);
                            }}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (
                                logData.type === 'video' &&
                                detectPlaylistUrl(value)
                              ) {
                                void handlePlaylistPaste(value);
                                // Do not populate the field: keep it clean
                                return;
                              }
                              handleFieldChange('mediaName', value);
                              if (!reading.isReading) {
                                // Another name is another title, so the log must not go to the chosen one.
                                setLogData((prev) => (prev.mediaId ? withoutTitle(prev) : prev));
                                return;
                              }
                              reading.rename(value);
                              handleInputChange('mediaId', '');
                              if (!value.trim() || isLink(value)) handleInputChange('img', undefined);
                            }}
                            value={logData.mediaName}
                            lang={textLang(logData.mediaName, language.value)}
                          />
                          <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-base-content/70">
                            {isSearching ? (
                              <Spinner size="sm" />
                            ) : (
                              <Search className="w-6 h-6" />
                            )}
                          </div>
                        </div>
                        {errors.mediaName && (
                          <label className="label">
                            <span className="text-error flex items-center gap-1">
                              <CircleX /> {errors.mediaName}
                            </span>
                          </label>
                        )}
                        <div ref={suggestionRef} className="relative">
                          {isSuggestionsOpen &&
                            searchResult &&
                            searchResult.length > 0 && (
                              <ul className="menu menu-vertical flex-nowrap surface-raised w-full mt-1 absolute z-50 overflow-y-auto overflow-x-hidden max-h-64">
                                {searchResult.map((group, i) => {
                                  const isYouTubeResult = (
                                    group as IMediaDocument & {
                                      __youtubeChannelInfo: youtubeChannelInfo;
                                    }
                                  ).__youtubeChannelInfo;

                                  return (
                                    <li
                                      key={i}
                                      onClick={() =>
                                        handleSuggestionClick(
                                          group as IMediaDocument & {
                                            __youtubeChannelInfo: youtubeChannelInfo;
                                          }
                                        )
                                      }
                                      className="w-full"
                                    >
                                      <a className="flex flex-nowrap items-center gap-3 w-full min-w-0 whitespace-normal p-3">
                                        {group.contentImage && (
                                          <div className="avatar flex-shrink-0">
                                            <div
                                              className={`${isYouTubeResult ? 'w-16 h-12' : 'w-12 h-12'} rounded-lg`}
                                            >
                                              <img
                                                src={group.contentImage}
                                                alt={
                                                  group.title.contentTitleNative
                                                }
                                                className="object-cover w-full h-full"
                                              />
                                            </div>
                                          </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                          <div className="font-semibold text-sm truncate" lang={titleLang(group, language.value)}>
                                            {group.title.contentTitleNative}
                                          </div>
                                          {isYouTubeResult ? (
                                            <>
                                              <div className="text-xs opacity-70 truncate" lang={textLang(isYouTubeResult.channelTitle, language.value)}>
                                                Channel:{' '}
                                                {
                                                  (
                                                    group as IMediaDocument & {
                                                      __youtubeChannelInfo: youtubeChannelInfo;
                                                    }
                                                  ).__youtubeChannelInfo
                                                    .channelTitle
                                                }
                                              </div>
                                              {group.episodeDuration && (
                                                <div className="text-xs opacity-70">
                                                  Duration:{' '}
                                                  {group.episodeDuration}{' '}
                                                  minutes
                                                </div>
                                              )}
                                            </>
                                          ) : (
                                            <div className="text-xs opacity-70 truncate">
                                              {logData.type === 'book'
                                                ? bookDetails(group)
                                                : group.title.contentTitleRomaji ||
                                                  group.title.contentTitleEnglish}
                                            </div>
                                          )}
                                        </div>
                                        {isYouTubeResult && (
                                          <div className="flex items-center">
                                            <span className="badge badge-primary badge-xs">
                                              YouTube
                                            </span>
                                          </div>
                                        )}
                                      </a>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          {isSuggestionsOpen && !isSearching && <FailedSources search={logData.mediaName} />}
                          {isSuggestionsOpen && isSearching && (
                            <div className="alert mt-1">
                              <Spinner size="sm" />
                              <span>
                                {logData.type === 'video'
                                  ? 'Searching YouTube...'
                                  : 'Searching...'}
                              </span>
                            </div>
                          )}
                          {isSuggestionsOpen &&
                            !isSearching &&
                            searchResult?.length === 0 &&
                            logData.mediaName && (
                              <div className="alert alert-info mt-1">
                                <Info />
                                <span>
                                  {logData.type === 'video'
                                    ? 'No YouTube video found. Make sure you entered a valid YouTube URL.'
                                    : 'No results found. You can still create a log with this name.'}
                                </span>
                                {(logData.type === 'vn' || logData.type === 'book') && (
                                  <button type="button" className="btn btn-sm" onClick={() => setAddingTitle(true)}>
                                    Add the title by hand
                                  </button>
                                )}
                              </div>
                            )}
                        </div>
                      </Field>

                      {reading.isReading && (
                        <Field label="Author (optional)">
                          {(id) => (
                            <input
                              id={id}
                              type="text"
                              className="input w-full"
                              maxLength={300}
                              value={reading.author}
                              lang={textLang(reading.author, language.value)}
                              onChange={(event) => reading.setAuthor(event.target.value)}
                            />
                          )}
                        </Field>
                      )}

                      <Field
                        label={isNoted ? 'Story note' : 'Custom Description (Optional)'}
                        aside={
                          <span className="inline-flex items-center gap-1">
                            Markdown supported
                            <MentionButton
                              className="btn btn-ghost btn-xs btn-square"
                              value={logData.description ?? ''}
                              onChange={(description) =>
                                handleInputChange('description', description)
                              }
                              textareaRef={descriptionRef}
                              notebook={notebook}
                            />
                          </span>
                        }
                      >
                        {(id) => (
                          <textarea
                            id={id}
                            ref={descriptionRef}
                            className="textarea w-full"
                            placeholder="Add your own notes about this log"
                            rows={isNoted ? 8 : 3}
                            onChange={(e) =>
                              handleInputChange('description', e.target.value)
                            }
                            value={logData.description}
                          ></textarea>
                        )}
                      </Field>

                      <div className="space-y-4">
                        {isSeriesType && (
                          <Field
                            label="Episodes Watched"
                            aside={
                              logData.customDuration ? (
                                <span className="text-warning">
                                  {`Episode Duration: ${logData.customDuration} min`}
                                </span>
                              ) : null
                            }
                          >
                            <input
                              type="number"
                              min="1"
                              max="1000"
                              onInput={preventNegativeValues}
                              placeholder="Number of episodes"
                              className={`input w-full ${
                                errors.episodes
                                  ? 'input-error'
                                  : touched.episodes &&
                                      logData.watchedEpisodes > 0 &&
                                      !errors.episodes
                                    ? 'input-success'
                                    : ''
                              }`}
                              onChange={(e) => {
                                const episodes = Number(e.target.value);
                                handleFieldChange('watchedEpisodes', episodes);
                                if (isMeasured) return;
                                const effectiveDuration =
                                  logData.customDuration || logData.duration;
                                if (effectiveDuration && episodes > 0) {
                                  const totalMinutes =
                                    episodes * effectiveDuration;
                                  const hours = Math.floor(totalMinutes / 60);
                                  const minutes = totalMinutes % 60;
                                  handleFieldChange('hours', hours);
                                  handleFieldChange('minutes', minutes);
                                } else if (episodes === 0) {
                                  handleFieldChange('hours', 0);
                                  handleFieldChange('minutes', 0);
                                }
                              }}
                              value={logData.watchedEpisodes || ''}
                            />
                            {errors.episodes && (
                              <label className="label">
                                <span className="text-error flex items-center gap-1">
                                  <CircleX /> {errors.episodes}
                                </span>
                              </label>
                            )}
                            {autoCalculatedTime && autoMinutes === logData.hours * 60 + logData.minutes ? (
                              <div className="alert alert-success mt-2">
                                <CircleCheck />
                                <span>
                                  {`Auto-calculated time: ${autoCalculatedTime.hours}h ${autoCalculatedTime.minutes}m (${logData.watchedEpisodes} × ${logData.customDuration || logData.duration} min)`}
                                </span>
                              </div>
                            ) : null}
                            {logData.episodes > 0 && (
                              <div className="alert alert-info mt-2">
                                <Info />
                                <span>
                                  {`Total episodes: ${logData.episodes}`}
                                </span>
                              </div>
                            )}
                          </Field>
                        )}

                        {logData.type === 'tv show' && !logData.duration && !isMeasured && (
                          <Field
                            label="Episode Duration (minutes)"
                            aside="Needed to calculate time"
                          >
                            <input
                              type="number"
                              min="1"
                              max="300"
                              placeholder="Episode duration in minutes"
                              className="input w-full"
                              onChange={(e) => {
                                const customDuration = Number(e.target.value);
                                handleFieldChange(
                                  'customDuration',
                                  customDuration
                                );
                                if (logData.watchedEpisodes > 0) {
                                  const totalMinutes =
                                    logData.watchedEpisodes * customDuration;
                                  const hours = Math.floor(totalMinutes / 60);
                                  const minutes = totalMinutes % 60;
                                  handleFieldChange('hours', hours);
                                  handleFieldChange('minutes', minutes);
                                }
                              }}
                              value={logData.customDuration || ''}
                            />
                          </Field>
                        )}

                        {showTimeInMain && (
                          <Field
                            label="Time Spent"
                            aside={
                              ['video', 'audio', 'anki', 'quiz', 'movie'].includes(
                                logData.type || ''
                              ) && (
                                <span className="text-warning">
                                  Required
                                </span>
                              )
                            }
                          >
                            <div className="flex gap-2">
                              <div className="w-1/2">
                                <input
                                  type="number"
                                  min="0"
                                  max={Math.max(24, start?.values?.hours ?? 0)}
                                  placeholder="Hours"
                                  className={`input w-full ${
                                    errors.hours || errors.time
                                      ? 'input-error'
                                      : ''
                                  }`}
                                  onChange={(e) =>
                                    handleFieldChange(
                                      'hours',
                                      Number(e.target.value)
                                    )
                                  }
                                  value={logData.hours || ''}
                                  onInput={preventNegativeValues}
                                />
                              </div>
                              <div className="w-1/2">
                                <input
                                  type="number"
                                  min="0"
                                  max="1440"
                                  placeholder="Minutes"
                                  className={`input w-full ${
                                    errors.minutes || errors.time
                                      ? 'input-error'
                                      : ''
                                  }`}
                                  onChange={(e) =>
                                    handleFieldChange(
                                      'minutes',
                                      Number(e.target.value)
                                    )
                                  }
                                  value={logData.minutes || ''}
                                  onInput={preventNegativeValues}
                                />
                              </div>
                            </div>
                            {(errors.time ||
                              errors.hours ||
                              errors.minutes ||
                              errors.activity) && (
                              <label className="label">
                                <span className="text-error flex items-center gap-1">
                                  <CircleX />
                                  {errors.time || errors.hours || errors.minutes || errors.activity}
                                </span>
                              </label>
                            )}
                          </Field>
                        )}

                        {showCharsInMain && (
                          <Field label="Characters Read">
                            <input
                              type="number"
                              min="0"
                              max="1000000"
                              onInput={preventNegativeValues}
                              placeholder="Number of characters"
                              className={`input w-full ${
                                errors.chars
                                  ? 'input-error'
                                  : touched.chars && logData.readChars > 0
                                    ? 'input-success'
                                    : ''
                              }`}
                              onChange={(e) =>
                                handleFieldChange(
                                  'readChars',
                                  Number(e.target.value)
                                )
                              }
                              value={logData.readChars || ''}
                            />
                            {errors.chars && (
                              <label className="label">
                                <span className="text-error flex items-center gap-1">
                                  <CircleX /> {errors.chars}
                                </span>
                              </label>
                            )}
                          </Field>
                        )}

                        {logData.type === 'vn' && isVndbMediaId(logData.mediaId) && (
                          <VnRoutePicker
                            mediaId={logData.mediaId}
                            value={
                              vnRouteState.mediaId === logData.mediaId
                                ? vnRouteState.choice
                                : NO_VN_ROUTE
                            }
                            onChange={(choice) =>
                              setVnRouteState({ mediaId: logData.mediaId, choice })
                            }
                          />
                        )}

                        <ImmersionLanguagePicker
                          value={language.value}
                          onChange={language.setValue}
                        />

                        {(logData.type === 'manga' ||
                          logData.type === 'light-novel') && (
                          <Field label="Volume">
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min="1"
                                max={logData.volumes}
                                placeholder="1"
                                className="input input-sm w-12 px-1 text-center"
                                onInput={preventNegativeValues}
                                onChange={(e) => {
                                  if (e.target.value === '') {
                                    handleFieldChange('logVolume', undefined);
                                    return;
                                  }

                                  const parsed = Number(e.target.value);
                                  handleFieldChange(
                                    'logVolume',
                                    Number.isFinite(parsed) && parsed > 0
                                      ? parsed
                                      : undefined
                                  );
                                }}
                                value={logData.logVolume ?? ''}
                              />
                              <span className="text-base-content/70 font-medium">
                                /{logData.volumes ?? '?'}
                              </span>
                            </div>
                          </Field>
                        )}

                        {showPagesInMain && (
                          <Field label="Pages Read">
                            <input
                              type="number"
                              min="0"
                              max="10000"
                              onInput={preventNegativeValues}
                              placeholder="Number of pages"
                              className={`input w-full ${
                                errors.pages
                                  ? 'input-error'
                                  : touched.pages && logData.readPages > 0
                                    ? 'input-success'
                                    : ''
                              }`}
                              onChange={(e) =>
                                handleFieldChange(
                                  'readPages',
                                  Number(e.target.value)
                                )
                              }
                              value={logData.readPages || ''}
                            />
                            {errors.pages && (
                              <label className="label">
                                <span className="text-error flex items-center gap-1">
                                  <CircleX /> {errors.pages}
                                </span>
                              </label>
                            )}
                          </Field>
                        )}
                      </div>
                      </div>

                      {hasVideoQueue && activeVideoIndex < videoQueue.length && (
                        <ul className="space-y-2">
                          {videoQueue
                            .slice(activeVideoIndex)
                            .map((entry, index) =>
                              renderSavedVideo(
                                entry,
                                activeVideoIndex + index + 2
                              )
                            )}
                        </ul>
                      )}

                      {isVideoMode && (
                        <button
                          type="button"
                          className="btn btn-primary btn-outline btn-block h-auto flex-col gap-1 border-2 border-dashed py-4"
                          onClick={handleAddVideo}
                          disabled={isBatchLogging}
                        >
                          <span className="flex items-center gap-2">
                            <Plus className="w-5 h-5" />
                            Add another video
                          </span>
                          <span className="text-xs font-normal opacity-70">
                            {isCurrentVideoEmpty
                              ? 'Fill in this video first'
                              : `Save video ${activeVideoIndex + 1} and start the next one`}
                          </span>
                        </button>
                      )}

                      {hasVideoQueue && (
                        <div className="flex items-center gap-2 text-sm text-base-content/70">
                          <Info className="w-4 h-4 shrink-0" />
                          <span>Date and tags apply to all videos</span>
                        </div>
                      )}

                      <div className="collapse collapse-arrow surface-muted overflow-visible">
                        <input
                          type="checkbox"
                          aria-label="Advanced Options"
                          checked={isAdvancedOptions}
                          onChange={() =>
                            setIsAdvancedOptions(!isAdvancedOptions)
                          }
                        />
                        <div className="collapse-title font-medium">
                          Advanced Options
                        </div>
                        <div className="collapse-content space-y-4">
                          {isAdvancedOptions && isSeriesType && !isMeasured && (
                            <Field label="Episode Duration (minutes)">
                              <input
                                type="number"
                                min="1"
                                max="300"
                                placeholder={
                                  logData.duration
                                    ? `${logData.duration}`
                                    : 'Episode duration'
                                }
                                className="input"
                                onChange={(e) => {
                                  const customDuration = Number(e.target.value);
                                  handleFieldChange(
                                    'customDuration',
                                    customDuration
                                  );
                                  if (logData.watchedEpisodes > 0) {
                                    const totalMinutes =
                                      logData.watchedEpisodes * customDuration;
                                    const hours = Math.floor(totalMinutes / 60);
                                    const minutes = totalMinutes % 60;
                                    handleFieldChange('hours', hours);
                                    handleFieldChange('minutes', minutes);
                                  }
                                }}
                                value={logData.customDuration || ''}
                              />
                              {logData.duration ? (
                                <p className="label flex flex-col items-start gap-1">
                                  {`Default: ${logData.duration} min`}
                                </p>
                              ) : null}
                            </Field>
                          )}
                          {!showEpisodesInMain && (
                            <Field label="Episodes Watched (optional)">
                              <input
                                type="number"
                                min="0"
                                onInput={preventNegativeValues}
                                className="input"
                                value={logData.watchedEpisodes || ''}
                                onChange={(e) =>
                                  handleFieldChange(
                                    'watchedEpisodes',
                                    Number(e.target.value)
                                  )
                                }
                              />
                            </Field>
                          )}
                          {!showTimeInMain && (
                            <Field label="Time Spent (optional)">
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  className="input w-1/2"
                                  placeholder="Hours"
                                  value={logData.hours || ''}
                                  onInput={preventNegativeValues}
                                  onChange={(e) =>
                                    handleFieldChange(
                                      'hours',
                                      Number(e.target.value)
                                    )
                                  }
                                />
                                <input
                                  type="number"
                                  min="0"
                                  max="59"
                                  className="input w-1/2"
                                  placeholder="Minutes"
                                  value={logData.minutes || ''}
                                  onInput={preventNegativeValues}
                                  onChange={(e) =>
                                    handleFieldChange(
                                      'minutes',
                                      Number(e.target.value)
                                    )
                                  }
                                />
                              </div>
                            </Field>
                          )}
                          {!showCharsInMain && (
                            <Field label="Characters Read (optional)">
                              <input
                                type="number"
                                min="0"
                                className="input"
                                value={logData.readChars || ''}
                                onInput={preventNegativeValues}
                                onChange={(e) =>
                                  handleFieldChange(
                                    'readChars',
                                    Number(e.target.value)
                                  )
                                }
                              />
                            </Field>
                          )}
                          {!showPagesInMain && (
                            <Field label="Pages Read (optional)">
                              <input
                                type="number"
                                min="0"
                                className="input"
                                value={logData.readPages || ''}
                                onInput={preventNegativeValues}
                                onChange={(e) =>
                                  handleFieldChange(
                                    'readPages',
                                    Number(e.target.value)
                                  )
                                }
                              />
                            </Field>
                          )}
                          <div>
                            <label className="label cursor-pointer justify-start gap-3">
                              <input
                                type="checkbox"
                                className="checkbox"
                                checked={logData.unknownDate}
                                onChange={(e) => {
                                  const isUnknownDate = e.target.checked;
                                  handleInputChange(
                                    'unknownDate',
                                    isUnknownDate
                                  );
                                  if (isUnknownDate) {
                                    handleInputChange('date', undefined);
                                    setDateInput('');
                                  }
                                }}
                              />
                              <div className="flex flex-col">
                                <span className="font-medium">
                                  Unknown date
                                </span>
                              </div>
                            </label>
                          </div>
                          {!logData.unknownDate && (
                            <Field label="Date">
                              <DatePickerInput
                                value={dateInput}
                                onChange={(nextValue) => {
                                  setDateInput(nextValue);
                                  const parsedDate = parseDateValue(nextValue);
                                  handleInputChange(
                                    'date',
                                    /^\d{4}-\d{2}-\d{2}$/.test(nextValue) &&
                                      parsedDate &&
                                      parsedDate <= new Date()
                                      ? parsedDate
                                      : undefined
                                  );
                                }}
                                max={formatDateValue(new Date())}
                                placeholder="YYYY-MM-DD (defaults to today)"
                                ariaLabel="Date"
                                className={isDateInputInvalid ? 'input-error' : ''}
                              />
                              {isDateInputInvalid && (
                                <p className="mt-1 text-sm text-error">
                                  Enter a valid date on or before today (YYYY-MM-DD)
                                </p>
                              )}
                            </Field>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <div className="card surface sticky top-[calc(var(--site-header-offset)+1rem)] follow-site-header">
                    <div className="card-body">
                      <h2 className="card-title">Preview</h2>
                      <div className="flex flex-col items-center justify-center min-h-[300px] surface-muted p-4">
                        {logData.img ? (
                          <div className="w-full text-center">
                            <img
                              src={logData.img}
                              alt="Selected Media"
                              className={`max-h-64 mx-auto rounded-lg shadow-lg mb-4 ${
                                hasAdultCover(logData) &&
                                user?.settings?.blurAdultContent
                                  ? 'blur-sm'
                                  : ''
                              }`}
                            />
                            <h3 className="font-bold text-lg">
                              {logData.mediaName}
                            </h3>
                            {logData.titleRomaji && (
                              <p className="text-sm opacity-70">
                                {logData.titleRomaji}
                              </p>
                            )}
                            {logData.mediaId && logData.type && (
                              <div className="mt-4">
                                <MediaStats
                                  mediaId={logData.mediaId}
                                  mediaType={logData.type}
                                  mediaName={logData.mediaName}
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-center text-base-content/70">
                            <Info className="w-12 h-12 mx-auto mb-4" />
                            <p>
                              {logData.type
                                ? 'Search for media to see a preview'
                                : 'Select a log type to get started'}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {logData.type && (
              <div className="card surface">
                <div className="card-body">
                  <TagSelector
                    selectedTags={selectedTags}
                    onChange={setSelectedTags}
                    label="Tags (Optional)"
                  />
                </div>
              </div>
            )}

            {logData.type && (
              <div className="card surface">
                <div className="card-body items-center text-center">
                  <h2 className="card-title">{hasFixedType ? 'Ready to log?' : '3. Ready to log?'}</h2>
                  {hasVideoQueue ? (
                    <div className="flex flex-wrap justify-center gap-2">
                      <span className="badge badge-primary badge-soft badge-lg gap-1">
                        <Clapperboard className="w-4 h-4" />
                        {`${videoTotalCount} ${plural(videoTotalCount, 'video', 'videos')}`}
                      </span>
                      <span className="badge badge-primary badge-soft badge-lg gap-1">
                        <Clock className="w-4 h-4" />
                        {videoTotalMinutes < 60
                          ? `${videoTotalMinutes} min total`
                          : `${Math.floor(videoTotalMinutes / 60)} h ${videoTotalMinutes % 60} min total`}
                      </span>
                    </div>
                  ) : null}
                  <div className="card-actions justify-center mt-4">
                    <button
                      className="btn btn-primary btn-lg w-full"
                      type="submit"
                      disabled={isLogCreating || isBatchLogging}
                    >
                      {isLogCreating || isBatchLogging ? (
                        <Spinner size="md" />
                      ) : (
                        <CircleCheck className="w-6 h-6" />
                      )}
                      {isLogCreating || isBatchLogging
                        ? 'Logging...'
                        : hasVideoQueue
                          ? `Log ${videoTotalCount} ${plural(videoTotalCount, 'video', 'videos')}`
                          : 'Create Log'}
                    </button>
                    {start && (
                      <Button appearance="ghost" onClick={() => leaveLog(start, false)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>

        <UnsavedChangesGuard dirty={hasDraft && !isLogCreating} bypassRef={isSavedRef} isSameForm={isSameLogForm} />

        {addingTitle && (
          <OwnTitleModal
            initialName={logData.mediaName}
            initialType={logData.type ?? undefined}
            onClose={() => setAddingTitle(false)}
            onSaved={handleSuggestionClick}
          />
        )}

        <PlaylistSelectorModal
          isOpen={playlistModalOpen}
          isFetching={isFetchingPlaylist}
          playlistResult={playlistResult}
          language={language.value}
          onClose={() => {
            if (!isBatchLogging) {
              setPlaylistModalOpen(false);
              setPlaylistResult(null);
            }
          }}
          onConfirm={handlePlaylistConfirm}
          isSubmitting={isBatchLogging}
        />

        {isBatchLogging && batchProgress && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] surface-raised border border-base-content/20 px-6 py-4 flex items-center gap-4 min-w-72">
            <Spinner size="sm" className="text-primary" />
            <div className="flex-1">
              <p className="text-sm font-semibold">
                {playlistModalOpen
                  ? 'Logging playlist videos…'
                  : 'Logging videos…'}
              </p>
              <progress
                className="progress progress-primary w-full mt-1"
                value={batchProgress.current}
                max={batchProgress.total}
              />
              <p className="text-xs text-base-content/70 mt-0.5">
                {batchProgress.current} / {batchProgress.total}
              </p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export default LogScreen;
