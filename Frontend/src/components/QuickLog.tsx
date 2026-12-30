import FailedSources from './FailedSources';
import { getApiErrorMessage } from '../utils/apiError';
import { bookDetails } from '../utils/bookDetails';
import Spinner from './ui/Spinner';
import DropdownSelect from './ui/DropdownSelect';
import { useRef, useState, useEffect, useMemo } from 'react';
import Field from './ui/Field';
import { ICreateLog, ILog, IMediaDocument, youtubeChannelInfo } from '../types';
import { createLogOnceFn, getMediaFn, getUserLogsFn } from '../api/trackerApi';
import useSearch from '../hooks/useSearch';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { validateQuickLogData } from '../utils/validation';
import { askAboutOddLog } from '../utils/oddLog';
import { LOG_TYPE_OPTIONS } from '../utils/logTypes';
import { textLang, titleLang } from '../utils/mediaTitle';
import { invalidateLogScreenQueries, invalidateProgressQueries } from '../utils/logQueryInvalidation.js';
import { Link } from 'react-router-dom';
import { useUserDataStore } from '../store/userData';
import TagSelector from './TagSelector';
import { MentionButton } from './mentions/MentionPicker';
import Button from './ui/Button';
import { Timer } from 'lucide-react';
import { useStartSession } from '../hooks/useStartSession';
import VnRoutePicker from './vn/VnRoutePicker';
import BookSourceSelect from './BookSourceSelect';
import { useReadingPage } from '../hooks/useReadingPage';
import { isLink } from '../utils/readingLink';
import { useBookSource } from '../hooks/useBookSource';
import ImmersionLanguagePicker from './ImmersionLanguagePicker';
import DatePickerInput from './ui/DatePickerInput';
import { formatDateValue, parseDateValue } from '../utils/dateInput';
import { momentOfLog, type LogTimes } from '../utils/logTimes';
import { useTimezone } from '../hooks/useTimezone';
import { useLogLanguage } from '../hooks/useLogLanguage';
import {
  NO_VN_ROUTE,
  isVndbMediaId,
  resolveVnRouteChoice,
  type VnRouteChoice,
} from '../utils/vnRoutes';
import {
  getDeckForVolume,
  readLastLoggedVolume,
  writeLastLoggedVolume,
} from '../utils/volumes';
import { currentPassLogs } from '../utils/repeats';

interface QuickLogProps {
  open: boolean;
  onClose: () => void;
  media?: IMediaDocument; // Add optional media prop
  onLogged?: () => void | Promise<void>;
  initialValues?: QuickLogInitialValues;
  allowedTypes?: ILog['type'][];
  /** Show the session timer button when a media is preselected in the mobile app. */
  allowTimer?: boolean;
  /** Puts the focus in the first amount, for a form that opens from the keyboard. */
  focusAmount?: boolean;
  /** Names the measured time of the log, so a repeated save makes no second log. */
  saveKey?: string;
}

export interface QuickLogInitialValues extends LogTimes {
  type?: ILog['type'];
  description?: string;
  comment?: string;
  tags?: string[];
  episodes?: number;
  volume?: number;
  chars?: number;
  /** The characters of each 5 minutes. The form does not show them. */
  pace?: number[];
  lookups?: number;
  pages?: number;
  hours?: number;
  minutes?: number;
  /** Preselects the language, such as the one of a program. */
  language?: string;
  /** A long time that the user already confirmed. */
  keptMinutes?: number;
}

// Types that show an amount in the main form. The advanced options show the other amounts.
const TIME_IN_MAIN = new Set<string>([
  'video',
  'audio',
  'anki',
  'manga',
  'light-novel',
  'reading',
  'book',
  'movie',
  'vn',
  'game',
]);
const CHARS_IN_MAIN = new Set<string>([
  'vn',
  'game',
  'manga',
  'light-novel',
  'reading',
  'book',
]);
const PAGES_IN_MAIN = new Set<string>(['manga', 'light-novel', 'book']);

function QuickLog({
  open,
  onClose,
  media,
  onLogged,
  saveKey,
  initialValues,
  allowedTypes,
  allowTimer = true,
  focusAmount = false,
}: QuickLogProps) {
  const { user } = useUserDataStore();
  // `allowedTypes` narrows the list for callers that log into a fixed context
  // (a playlist). It keeps the canonical display order.
  const logTypeOptions = useMemo(
    () =>
      allowedTypes
        ? LOG_TYPE_OPTIONS.filter(({ value }) => allowedTypes.includes(value))
        : LOG_TYPE_OPTIONS,
    [allowedTypes]
  );
  const [logType, setLogType] = useState<ILog['type'] | null>(null);
  const [logDescription, setLogDescription] = useState<string>('');
  const [logComment, setLogComment] = useState<string>('');
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [episodes, setEpisodes] = useState<number>(0);
  const [loggedVolume, setLoggedVolume] = useState<number | undefined>(
    undefined
  );
  const [seriesVolumes, setSeriesVolumes] = useState<number | undefined>(
    undefined
  );
  const [chars, setChars] = useState<number>(0);
  const [pages, setPages] = useState<number>(0);
  const [hours, setHours] = useState<number>(0);
  const [minutes, setMinutes] = useState<number>(0);
  const [contentId, setContentId] = useState<string | undefined>(undefined);
  const language = useLogLanguage(contentId, logType, initialValues?.language);
  const [showTime, setShowTime] = useState<boolean>(false);
  const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
  const [coverImage, setCoverImage] = useState<string | undefined>(undefined);
  const [isAdultMedia, setIsAdultMedia] = useState<boolean>(false);
  const [isAdultImageMedia, setIsAdultImageMedia] = useState<boolean>(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [defaultDuration, setDefaultDuration] = useState<number>(0);
  const [customDuration, setCustomDuration] = useState<number | undefined>(
    undefined
  );
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [unknownDate, setUnknownDate] = useState(false);
  const [dateInput, setDateInput] = useState('');
  // Episodes fill the time only until the user types a time.
  const [timeEditedByHand, setTimeEditedByHand] = useState(false);
  // The dialog stays mounted while it is closed.
  // Clear the date, so that the next log starts from today.
  useEffect(() => {
    if (open) return;
    setDateInput('');
    setUnknownDate(false);
    setIsAdvancedOpen(false);
  }, [open]);
  const zone = useTimezone();
  // A seeded time (for example from the session timer) wins over type resets and episode math.
  const [seededTimeType, setSeededTimeType] = useState<ILog['type'] | null>(null);
  const timeSeeded = seededTimeType !== null && seededTimeType === logType;
  const timerSession = useStartSession();
  const suggestionRef = useRef<HTMLDivElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const lastSeedRef = useRef<string | null>(null);
  const resetTypeRef = useRef<ILog['type'] | null>(null);
  const pendingVolumeRef = useRef<{
    type: ILog['type'] | null;
    mediaId?: string;
    volume?: number;
  } | null>(null);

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

      const logsArray = currentPassLogs(Array.isArray(userLogs) ? userLogs : [], mediaData?.pass);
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

  const queryClient = useQueryClient();
  const totalMinutes = hours * 60 + minutes;
  const hasActivity =
    totalMinutes > 0 || episodes > 0 || chars > 0 || pages > 0;

  useEffect(() => {
    if (!open) return;

    // When media data is provided, auto-populate the form fields
    if (media) {
      setLogType(media.type);
      setLogDescription(media.title.contentTitleNative);
      setContentId(media.contentId);
      setCoverImage(media.contentImage);
      setIsAdultMedia(media.isAdult);
      setIsAdultImageMedia(media.isAdultImage ?? false);
      setSeriesVolumes(media.volumes);

      if (
        (media.type === 'manga' || media.type === 'light-novel') &&
        media.contentId
      ) {
        setLoggedVolume(readLastLoggedVolume(media.type, media.contentId));
      } else {
        setLoggedVolume(undefined);
      }

      // If it is anime, set episode duration (from API or default to 24 minutes)
      if (media.type === 'anime') {
        setDefaultDuration(media.episodeDuration || 24);
      }

      // For tv show, use episodeDuration if available, otherwise show custom duration field
      if (media.type === 'tv show') {
        if (media.episodeDuration) {
          setDefaultDuration(media.episodeDuration);
        } else {
          setShowTime(true);
        }
      }

      // For movies, auto-fill duration if available
      if (media.type === 'movie' && media.runtime) {
        const totalMinutes = media.runtime;
        const newHours = Math.floor(totalMinutes / 60);
        const newMinutes = totalMinutes % 60;
        setHours(newHours);
        setMinutes(newMinutes);
      }
    }
  }, [media, open]); // Re-run when media changes or modal reopens

  // Reset custom duration when log type changes
  useEffect(() => {
    if (logType === 'anime') {
      // Set default to 24 minutes for anime if not already set
      if (defaultDuration === 0) {
        setDefaultDuration(24);
      }
    } else if (logType) {
      // A form that mounts open has no type yet, and must keep the duration of its title.
      setCustomDuration(undefined);
      setDefaultDuration(0);
    }

    // Reset the type-specific fields only when the type changes.
    // The advanced options can set any amount, so a later run must keep it.
    if (resetTypeRef.current === logType) return;
    resetTypeRef.current = logType;
    if (logType !== 'anime' && logType !== 'movie' && logType !== 'tv show') {
      setEpisodes(0);
    }
    if (!CHARS_IN_MAIN.has(logType ?? '')) {
      setChars(0);
    }
    if (!PAGES_IN_MAIN.has(logType ?? '')) {
      setPages(0);
    }
    // Volumes are a series concept: books are standalone
    if (logType !== 'manga' && logType !== 'light-novel') {
      setLoggedVolume(undefined);
      setSeriesVolumes(undefined);
    }
    if (seededTimeType !== null && seededTimeType === logType) {
      // Keep the seeded time.
    } else if ((logType === 'anime' || logType === 'tv show') && episodes > 0) {
      // Do not reset time for anime as it is auto-calculated
    } else if (!TIME_IN_MAIN.has(logType ?? '')) {
      // Reset manual time for types that do not typically use it
      setHours(0);
      setMinutes(0);
      setTimeEditedByHand(false);
    }
  }, [logType, defaultDuration, episodes, seededTimeType]);

  const formRef = useRef<HTMLFormElement>(null);
  // The amounts show only after the form knows the type.
  useEffect(() => {
    if (!open || !focusAmount || !logType) return;
    formRef.current?.querySelector<HTMLInputElement>('input[type="number"]')?.focus();
  }, [open, focusAmount, logType]);

  const [bookSource, setBookSource] = useBookSource();
  const { data: searchResult, error: searchError, isLoading: isSearching } = useSearch(
    logType ?? '',
    logDescription,
    undefined,
    1,
    10,
    {
      enabled: open,
      source: bookSource,
    }
  );

  const reading = useReadingPage(logType, logDescription, searchResult, (title) => handleSuggestionClick(title));

  useEffect(() => {
    if (!open) {
      lastSeedRef.current = null;
      return;
    }

    if (!initialValues) return;

    const serialized = JSON.stringify(initialValues);
    if (lastSeedRef.current === serialized) return;
    lastSeedRef.current = serialized;

    if (Object.prototype.hasOwnProperty.call(initialValues, 'type')) {
      setLogType(initialValues.type ?? null);
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'description')) {
      setLogDescription(initialValues.description ?? '');
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'comment')) {
      setLogComment(initialValues.comment ?? '');
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'tags')) {
      setSelectedTags(initialValues.tags ?? []);
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'episodes')) {
      setEpisodes(initialValues.episodes ?? 0);
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'volume')) {
      setLoggedVolume(initialValues.volume);
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'chars')) {
      setChars(initialValues.chars ?? 0);
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'pages')) {
      setPages(initialValues.pages ?? 0);
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'hours')) {
      setHours(initialValues.hours ?? 0);
    }
    if (Object.prototype.hasOwnProperty.call(initialValues, 'minutes')) {
      setMinutes(initialValues.minutes ?? 0);
    }
    const seedsTime =
      (initialValues.hours ?? 0) > 0 || (initialValues.minutes ?? 0) > 0;
    if (seedsTime) setTimeEditedByHand(false);
    setSeededTimeType(seedsTime ? initialValues.type ?? media?.type ?? null : null);
  }, [open, initialValues, media?.type]);

  // Keep the route choice with its VN, so a change of media clears it.
  const [vnRouteState, setVnRouteState] = useState<{
    mediaId: string;
    choice: VnRouteChoice;
  }>({ mediaId: '', choice: NO_VN_ROUTE });

  const { mutate, isPending } = useMutation({
    mutationFn: (log: ICreateLog) => createLogOnceFn(log, saveKey),
    onSuccess: async () => {
      const loggedType = logType;
      setVnRouteState({ mediaId: '', choice: NO_VN_ROUTE });
      void queryClient.invalidateQueries({ queryKey: ['vnRoutes'] });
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

      resetForm();
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey;
          return (
            key.includes('logs') ||
            key[0] === 'logs' ||
            (Array.isArray(key) && key.some((k) => k === 'logs')) ||
            key.includes('recentLogs')
          );
        },
      });

      invalidateProgressQueries(queryClient);
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryKey.includes('comparison'),
      });
      void queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey) &&
          query.queryKey.includes('recentLogs'),
      });
      void queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey) && query.queryKey[0] === 'globalFeed',
      });
      invalidateLogScreenQueries(queryClient, loggedType, user?.username);
      toast.success('Log created successfully!');
      if (onLogged) {
        void onLogged();
      }
    },
    onError: (error) => {
      if (error instanceof AxiosError) {
        toast.error(getApiErrorMessage(error));
      } else {
        toast.error(error.message ? error.message : 'An error occurred');
      }
    },
  });

  const isSubmitDisabled = isPending || !hasActivity;
  const parsedDateInput = parseDateValue(dateInput);
  const pickedDate =
    /^\d{4}-\d{2}-\d{2}$/.test(dateInput) &&
    parsedDateInput &&
    parsedDateInput <= new Date()
      ? parsedDateInput
      : undefined;
  const isDateInputInvalid = !unknownDate && dateInput !== '' && !pickedDate;
  const typeKey = logType ?? '';
  const showEpisodesInMain = logType === 'anime' || logType === 'tv show';
  const showTimeInMain =
    timeSeeded ||
    (TIME_IN_MAIN.has(typeKey) && (logType !== 'movie' || !episodes));
  const showCharsInMain = CHARS_IN_MAIN.has(typeKey);
  const showPagesInMain = PAGES_IN_MAIN.has(typeKey);

  function resetForm() {
    setLogType(null);
    setLogDescription('');
    setLogComment('');
    setSelectedTags([]);
    setEpisodes(0);
    setLoggedVolume(undefined);
    setSeriesVolumes(undefined);
    setChars(0);
    setPages(0);
    setHours(0);
    setMinutes(0);
    setContentId(undefined);
    setCoverImage(undefined);
    setIsAdultMedia(false);
    setIsAdultImageMedia(false);
    setDefaultDuration(0);
    setCustomDuration(undefined);
    setShowTime(false);
    setIsAdvancedOpen(false);
    setUnknownDate(false);
    setDateInput('');
    setTimeEditedByHand(false);
    setSeededTimeType(null);
    reading.reset();
    lastSeedRef.current = null;
    onClose();
  }

  function preventNegativeValues(e: React.InputEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    if (input.valueAsNumber < 0) {
      input.value = '0';
    }
  }

  /** Forgets the chosen title. The name and the amounts stay. */
  function forgetTitle() {
    setContentId(undefined);
    setCoverImage(undefined);
    setIsAdultMedia(false);
    setIsAdultImageMedia(false);
    setSeriesVolumes(undefined);
    setLoggedVolume(undefined);
    setDefaultDuration(logType === 'anime' ? 24 : 0);
  }

  function handleTypeChange(type: ILog['type']) {
    if (type === logType) return;
    // An ID belongs to one type.
    if (contentId) forgetTitle();
    reading.reset();
    setLogType(type);
  }

  function handleSearch(e: React.ChangeEvent<HTMLInputElement>) {
    e.preventDefault();
    const name = e.target.value;
    setLogDescription(name);
    if (!reading.isReading) {
      // Another name is another title, so the log must not go to the chosen one.
      if (contentId) forgetTitle();
      return;
    }
    reading.rename(name);
    setContentId(undefined);
    if (!name.trim() || isLink(name)) setCoverImage(undefined);
  }

  // Validate form before submission
  const isFormValid = () => {
    const description = logComment.trim() || logDescription;
    const validation = validateQuickLogData({
      type: logType,
      description,
      episodes,
      chars,
      pages,
      hours,
      minutes,
    });

    setErrors(validation.errors);
    if (isDateInputInvalid) setIsAdvancedOpen(true);
    return validation.isValid && !isDateInputInvalid;
  };

  async function logSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!isFormValid()) {
      toast.error('Please fix validation errors');
      return;
    }
    const marks = await askAboutOddLog(
      { type: logType, episodes, chars, pages, time: totalMinutes },
      undefined,
      initialValues?.keptMinutes
    );
    if (!marks) return;

    pendingVolumeRef.current = {
      type: logType,
      mediaId: contentId,
      volume:
        (logType === 'manga' || logType === 'light-novel') &&
        typeof loggedVolume === 'number' &&
        loggedVolume > 0
          ? loggedVolume
          : undefined,
    };

    let vnRoute: string | null = null;
    if (logType === 'vn' && isVndbMediaId(contentId)) {
      const choice = vnRouteState.mediaId === contentId ? vnRouteState.choice : NO_VN_ROUTE;
      try {
        vnRoute = await resolveVnRouteChoice(contentId, choice);
      } catch (error) {
        toast.error(getApiErrorMessage(error));
        return;
      }
    }

    mutate({
      type: logType,
      vnRoute,
      description: logComment.trim() || (contentId ? '' : logDescription),
      mediaTitle: contentId ? undefined : logDescription.trim(),
      episodes,
      volume:
        (logType === 'manga' || logType === 'light-novel') &&
        typeof loggedVolume === 'number' &&
        loggedVolume > 0
          ? loggedVolume
          : undefined,
      time: totalMinutes || undefined,
      mediaId: contentId,
      ...reading.fields,
      chars,
      pace: initialValues?.pace,
      lookups: initialValues?.lookups,
      pages,
      ...(unknownDate ? {} : momentOfLog(pickedDate, zone, initialValues)),
      unknownDate,
      isAdult: false,
      tags: selectedTags.length > 0 ? selectedTags : undefined,
      language: language.submitted,
      ...marks,
    } as ICreateLog);
  }

  function handleDescriptionInputBlur() {
    setTimeout(() => {
      if (
        suggestionRef.current &&
        // A choice of the book source can put the focus back.
        document.activeElement !== descriptionRef.current &&
        !suggestionRef.current.contains(document.activeElement)
      ) {
        setIsSuggestionsOpen(false);
      }
    }, 200);
  }

  function handleSuggestionClick(
    group: IMediaDocument & { __youtubeChannelInfo?: youtubeChannelInfo }
  ) {
    if (logType === 'video' && group.__youtubeChannelInfo) {
      // Handle YouTube video selection
      setLogDescription(group.title.contentTitleNative);
      setContentId(group.__youtubeChannelInfo.channelId); // Use channel ID as contentId
      setCoverImage(
        group.contentImage || group.__youtubeChannelInfo.channelImage
      );
      setIsAdultMedia(group.isAdult);
      setIsAdultImageMedia(group.isAdultImage ?? false);

      // Auto-fill duration if available
      if (group.episodeDuration) {
        const totalMinutes = group.episodeDuration;
        const newHours = Math.floor(totalMinutes / 60);
        const newMinutes = totalMinutes % 60;
        setHours(newHours);
        setMinutes(newMinutes);
      }
      setSeriesVolumes(undefined);
      setLoggedVolume(undefined);
    } else {
      // Handle regular media
      setLogDescription(group.title.contentTitleNative);
      setContentId(group.contentId || undefined);
      if (reading.isReading) reading.take(group);
      setCoverImage(group.coverImage || group.contentImage);
      setIsAdultMedia(group.isAdult);
      setIsAdultImageMedia(group.isAdultImage ?? false);
      setSeriesVolumes(group.volumes);

      if ((logType === 'manga' || logType === 'light-novel') && group.contentId) {
        setLoggedVolume(readLastLoggedVolume(logType, group.contentId));
      } else {
        setLoggedVolume(undefined);
      }

      // For anime and tv show, store episode duration
      if (
        (logType === 'anime' || logType === 'tv show') &&
        group.episodeDuration
      ) {
        setDefaultDuration(group.episodeDuration);
        setCustomDuration(undefined);
      } else if (logType === 'anime') {
        // Set default to 24 minutes if no duration from API
        setDefaultDuration(24);
        setCustomDuration(undefined);
      } else if (logType === 'tv show') {
        // No episodeDuration available: show the custom duration field
        setShowTime(true);
      }

      // For movies, auto-fill duration if available
      if (logType === 'movie' && group.runtime) {
        const totalMinutes = group.runtime;
        const newHours = Math.floor(totalMinutes / 60);
        const newMinutes = totalMinutes % 60;
        setHours(newHours);
        setMinutes(newMinutes);
      }
    }
    setIsSuggestionsOpen(false);
  }

  return (
    <>
      {open && (
        <dialog className="modal modal-bottom sm:modal-middle modal-open" onCancel={(event) => { event.preventDefault(); onClose(); }}>
          <div className="modal-box w-full max-w-lg max-h-[90vh] overflow-x-hidden overflow-y-auto p-0">
            <div className="card-body">
              <div className="flex justify-between items-center">
                <h2 className="card-title">Quick Log</h2>
                <button
                  className="btn btn-ghost btn-sm btn-circle"
                  onClick={onClose}
                >
                  ✕
                </button>
              </div>

              <form ref={formRef} onSubmit={logSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col lg:flex-row gap-4">
                  <div className="flex flex-col gap-4 flex-grow min-w-0">
                    <Field label="Select the log type">
                      <DropdownSelect
                        className="select w-full"
                        onChange={(e) =>
                          handleTypeChange(e.target.value as ILog['type'])
                        }
                        value={logType ?? ''}
                      >
                        <option disabled value="">
                          Log type
                        </option>
                        {logTypeOptions.map(({ value, label }) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </DropdownSelect>
                    </Field>

                    {logType && (
                      <>
                        {logType === 'book' && (
                          <Field label="Book source">
                            <BookSourceSelect
                              className="w-full"
                              value={bookSource}
                              onChange={(source) => {
                                setBookSource(source);
                                descriptionRef.current?.focus();
                              }}
                            />
                          </Field>
                        )}
                        <Field label="Title or description">
                          <input
                            ref={descriptionRef}
                            type="text"
                            placeholder="Description"
                            className="input w-full"
                            onFocus={() => setIsSuggestionsOpen(true)}
                            onBlur={handleDescriptionInputBlur}
                            onChange={handleSearch}
                            value={logDescription}
                            lang={textLang(logDescription, language.value)}
                          />
                          <div
                            ref={suggestionRef}
                            className={`dropdown dropdown-open ${
                              isSuggestionsOpen && (searchResult || searchError)
                                ? 'block'
                                : 'hidden'
                            }`}
                          >
                            <ul className="dropdown-content menu surface-raised w-full mt-2 z-10">
                              {isSearching ? (
                                <li>
                                  <a>Loading...</a>
                                </li>
                              ) : searchError ? (
                                <li className="p-2 text-error" role="alert">
                                  {getApiErrorMessage(searchError)}
                                </li>
                              ) : searchResult?.length === 0 ? (
                                <li>
                                  <a>No results found</a>
                                </li>
                              ) : null}
                              {!isSearching && <FailedSources search={logDescription} />}
                              {searchResult?.map((group, i) => (
                                <li
                                  key={i}
                                  onClick={() => handleSuggestionClick(group)}
                                >
                                  <a>
                                    <span className="min-w-0">
                                      <span className="block" lang={titleLang(group, language.value)}>{group.title.contentTitleNative}</span>
                                      {logType === 'book' && (
                                        <span className="block text-xs text-base-content/70">{bookDetails(group)}</span>
                                      )}
                                    </span>
                                  </a>
                                </li>
                              ))}
                            </ul>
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
                          label="Comment (optional)"
                          aside={
                            <span className="inline-flex items-center gap-1">
                              Markdown supported
                              <MentionButton
                                className="btn btn-ghost btn-xs btn-square"
                                value={logComment}
                                onChange={setLogComment}
                                textareaRef={commentRef}
                              />
                            </span>
                          }
                        >
                          <textarea
                            ref={commentRef}
                            className="textarea w-full"
                            rows={3}
                            placeholder="Add a comment about this activity"
                            value={logComment}
                            onChange={(e) => setLogComment(e.target.value)}
                          ></textarea>
                        </Field>

                        {showEpisodesInMain && (
                          <Field label="Episodes Watched">
                            <input
                              type="number"
                              min="0"
                              onInput={preventNegativeValues}
                              placeholder={`Number of episodes`}
                              className="input w-full mb-3"
                              onChange={(e) => {
                                const count = Number(e.target.value);
                                setEpisodes(count);

                                // Auto-calculate time based on duration for anime
                                if (timeSeeded || timeEditedByHand) {
                                  // Keep the measured or typed time.
                                } else if (count <= 0) {
                                  // The time came from the episodes, so it goes with them.
                                  setHours(0);
                                  setMinutes(0);
                                } else if (logType === 'anime') {
                                  const effectiveDuration =
                                    customDuration || defaultDuration || 24;
                                  if (count > 0) {
                                    const totalMinutes =
                                      count * effectiveDuration;
                                    const newHours = Math.floor(
                                      totalMinutes / 60
                                    );
                                    const newMinutes = totalMinutes % 60;
                                    setHours(newHours);
                                    setMinutes(newMinutes);
                                  }
                                } else if (logType === 'tv show') {
                                  const effectiveDuration =
                                    customDuration || defaultDuration || 0;
                                  if (count > 0) {
                                    const totalMinutes =
                                      count * effectiveDuration;
                                    const newHours = Math.floor(
                                      totalMinutes / 60
                                    );
                                    const newMinutes = totalMinutes % 60;
                                    setHours(newHours);
                                    setMinutes(newMinutes);
                                  }
                                }
                              }}
                              value={episodes || ''}
                            />

                            {/* Custom Episode/Movie Duration for anime and movies */}
                            {(logType === 'anime' || logType === 'tv show') && !timeSeeded ? (
                              <>
                                <div>
                                  <label className="label cursor-pointer">
                                    <span>
                                      Custom episode duration
                                    </span>
                                    <input
                                      type="checkbox"
                                      checked={showTime}
                                      onChange={() => setShowTime(!showTime)}
                                      className="checkbox"
                                    />
                                  </label>
                                </div>

                                {showTime && (
                                  <Field
                                    label="Episode Duration (minutes)"
                                    aside={
                                      defaultDuration > 0 && (
                                        <span className="text-info">
                                          Default: {defaultDuration} min
                                        </span>
                                      )
                                    }
                                    className="mt-2"
                                  >
                                    <input
                                      type="number"
                                      min="1"
                                      max="300"
                                      placeholder={
                                        defaultDuration > 0
                                          ? `${defaultDuration}`
                                          : logType === 'anime'
                                            ? '24'
                                            : 'Duration in minutes'
                                      }
                                      className="input input-sm"
                                      onChange={(e) => {
                                        const duration = Number(e.target.value);
                                        setCustomDuration(duration);

                                        // Recalculate time if episodes are set
                                        if (episodes > 0) {
                                          const totalMinutes =
                                            episodes * duration;
                                          const newHours = Math.floor(
                                            totalMinutes / 60
                                          );
                                          const newMinutes = totalMinutes % 60;
                                          setHours(newHours);
                                          setMinutes(newMinutes);
                                          setTimeEditedByHand(false);
                                        }
                                      }}
                                      value={customDuration || ''}
                                    />
                                  </Field>
                                )}

                                {episodes > 0 && (
                                  <div className="alert alert-success mt-2">
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      className="stroke-current shrink-0 h-4 w-4"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="2"
                                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                                      />
                                    </svg>
                                    <span className="text-sm">
                                      Total time:{' '}
                                      {Math.floor(
                                        (episodes *
                                          (customDuration ||
                                            defaultDuration ||
                                            (logType === 'anime' ? 24 : 0))) /
                                          60
                                      )}
                                      h{' '}
                                      {(episodes *
                                        (customDuration ||
                                          defaultDuration ||
                                          (logType === 'anime' ? 24 : 0))) %
                                        60}
                                      m
                                    </span>
                                  </div>
                                )}
                              </>
                            ) : null}
                          </Field>
                        )}

                        {(logType === 'manga' || logType === 'light-novel') && (
                          <Field label="Volume">
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min="1"
                                max={seriesVolumes}
                                onInput={preventNegativeValues}
                                placeholder="1"
                                className="input input-sm w-12 px-1 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                onChange={(e) => {
                                  if (e.target.value === '') {
                                    setLoggedVolume(undefined);
                                    return;
                                  }
                                  const value = Number(e.target.value);
                                  setLoggedVolume(
                                    Number.isFinite(value) && value > 0
                                      ? value
                                      : undefined
                                  );
                                }}
                                value={loggedVolume ?? ''}
                              />
                              <span className="text-base-content/70 font-medium">
                                /{seriesVolumes ?? '?'}
                              </span>
                            </div>
                          </Field>
                        )}

                        {showCharsInMain && (
                          <Field label="Characters Read">
                            <input
                              type="number"
                              min="0"
                              onInput={preventNegativeValues}
                              placeholder="Number of characters"
                              className="input w-full"
                              onChange={(e) => setChars(Number(e.target.value))}
                              value={chars || ''}
                            />
                          </Field>
                        )}

                        {logType === 'vn' && isVndbMediaId(contentId) && (
                          <VnRoutePicker
                            mediaId={contentId}
                            value={
                              vnRouteState.mediaId === contentId
                                ? vnRouteState.choice
                                : NO_VN_ROUTE
                            }
                            onChange={(choice) =>
                              setVnRouteState({ mediaId: contentId, choice })
                            }
                          />
                        )}

                        <ImmersionLanguagePicker
                          value={language.value}
                          onChange={language.setValue}
                        />

                        {showPagesInMain && (
                          <Field label="Pages Read">
                            <input
                              type="number"
                              min="0"
                              onInput={preventNegativeValues}
                              placeholder="Number of pages"
                              className="input w-full"
                              onChange={(e) => setPages(Number(e.target.value))}
                              value={pages || ''}
                            />
                          </Field>
                        )}

                        {showTimeInMain && (
                          <Field label="Time Spent">
                            <div className="flex gap-2">
                              <div className="flex-1">
                                <input
                                  type="number"
                                  min="0"
                                  max={Math.max(24, initialValues?.hours ?? 0)}
                                  onInput={preventNegativeValues}
                                  placeholder="Hours"
                                  className="input w-full"
                                  onChange={(e) => {
                                    setTimeEditedByHand(true);
                                    setHours(Number(e.target.value));
                                  }}
                                  value={hours || ''}
                                />
                                <label className="label">
                                  <span>Hours</span>
                                </label>
                              </div>
                              <div className="flex-1">
                                <input
                                  type="number"
                                  min="0"
                                  max="59"
                                  onInput={preventNegativeValues}
                                  placeholder="Minutes"
                                  className="input w-full"
                                  onChange={(e) => {
                                    setTimeEditedByHand(true);
                                    setMinutes(Number(e.target.value));
                                  }}
                                  value={minutes || ''}
                                />
                                <label className="label">
                                  <span>Minutes</span>
                                </label>
                              </div>
                            </div>
                          </Field>
                        )}
                      </>
                    )}
                  </div>

                  {coverImage && (
                    <div className="flex-shrink-0 self-start lg:self-auto">
                      <Link
                        to={
                          logType && contentId
                            ? `/${logType}/${contentId}`
                            : '#'
                        }
                        className="block rounded-lg w-20 h-28 lg:w-24 lg:h-32 overflow-hidden mx-auto lg:mx-0"
                      >
                        <img
                          src={coverImage}
                          alt="Cover"
                          className={`w-full h-full object-cover ${
                            (
                              logType === 'vn'
                                ? isAdultImageMedia
                                : isAdultMedia
                            )
                              ? 'blur-sm scale-110'
                              : ''
                          }`}
                        />
                      </Link>
                    </div>
                  )}
                </div>

                {Object.keys(errors).length > 0 && (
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
                      <ul className="list-disc list-inside text-sm">
                        {Object.entries(errors).map(([field, error]) => (
                          <li key={field}>{error}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {logType && (
                  <TagSelector
                    selectedTags={selectedTags}
                    onChange={(tags) => { setSelectedTags(tags); }}
                    label="Tags (optional)"
                  />
                )}

                {logType && (
                  <div className="collapse collapse-arrow surface-muted overflow-visible">
                    <input
                      type="checkbox"
                      aria-label="Advanced Options"
                      checked={isAdvancedOpen}
                      onChange={() => setIsAdvancedOpen(!isAdvancedOpen)}
                    />
                    <div className="collapse-title font-medium">
                      Advanced Options
                    </div>
                    <div className="collapse-content space-y-4">
                      {!showEpisodesInMain && (
                        <Field label="Episodes Watched (optional)">
                          <input
                            type="number"
                            min="0"
                            onInput={preventNegativeValues}
                            className="input w-full"
                            value={episodes || ''}
                            onChange={(e) => setEpisodes(Number(e.target.value))}
                          />
                        </Field>
                      )}
                      {!showTimeInMain && (
                        <Field label="Time Spent (optional)">
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min="0"
                              onInput={preventNegativeValues}
                              aria-label="Hours"
                              placeholder="Hours"
                              className="input w-1/2"
                              value={hours || ''}
                              onChange={(e) => {
                                setTimeEditedByHand(true);
                                setHours(Number(e.target.value));
                              }}
                            />
                            <input
                              type="number"
                              min="0"
                              max="59"
                              onInput={preventNegativeValues}
                              aria-label="Minutes"
                              placeholder="Minutes"
                              className="input w-1/2"
                              value={minutes || ''}
                              onChange={(e) => {
                                setTimeEditedByHand(true);
                                setMinutes(Number(e.target.value));
                              }}
                            />
                          </div>
                        </Field>
                      )}
                      {!showCharsInMain && (
                        <Field label="Characters Read (optional)">
                          <input
                            type="number"
                            min="0"
                            onInput={preventNegativeValues}
                            className="input w-full"
                            value={chars || ''}
                            onChange={(e) => setChars(Number(e.target.value))}
                          />
                        </Field>
                      )}
                      {!showPagesInMain && (
                        <Field label="Pages Read (optional)">
                          <input
                            type="number"
                            min="0"
                            onInput={preventNegativeValues}
                            className="input w-full"
                            value={pages || ''}
                            onChange={(e) => setPages(Number(e.target.value))}
                          />
                        </Field>
                      )}
                      <label className="label cursor-pointer justify-start gap-3">
                        <input
                          type="checkbox"
                          className="checkbox"
                          checked={unknownDate}
                          onChange={(e) => {
                            setUnknownDate(e.target.checked);
                            if (e.target.checked) setDateInput('');
                          }}
                        />
                        <span className="font-medium">
                          Unknown date
                        </span>
                      </label>
                      {!unknownDate && (
                        <Field label="Date">
                          <DatePickerInput
                            value={dateInput}
                            onChange={(nextValue) => {
                              setDateInput(nextValue);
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
                )}

                {logType && (
                  <div className="card-actions justify-end mt-4">
                    {allowTimer && media && (
                      <Button
                        appearance="outline"
                        className="mr-auto md:hidden"
                        onClick={() => timerSession.start(media, onClose)}
                      >
                        <Timer className="h-4 w-4" />
                        Start timer
                      </Button>
                    )}
                    <button
                      className="btn btn-outline"
                      type="button"
                      onClick={onClose}
                    >
                      Cancel
                    </button>
                    <button
                      className="btn btn-primary"
                      type="submit"
                      disabled={isSubmitDisabled}
                    >
                      {isPending ? (
                        <Spinner size="md" />
                      ) : (
                        'Log'
                      )}
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
          <form method="dialog" className="modal-backdrop">
            <button type="button" onClick={onClose}>close</button>
          </form>
        </dialog>
      )}
      {timerSession.dialog}
    </>
  );
}

export default QuickLog;
