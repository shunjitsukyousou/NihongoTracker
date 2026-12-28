import type { LanguageColor } from './utils/languageColors';

export type ProfileWidgetId =
  | 'profileStats'
  | 'about'
  | 'favorites'
  | 'favoriteCharacters'
  | 'currentMedia'
  | 'progressStats'
  | 'immersionActivity'
  | 'immersionGoals'
  | 'achievements';

export interface ProfileWidgetLayout {
  id: ProfileWidgetId;
  visible: boolean;
}

export type HomeBlockId = 'today' | 'waiting' | 'continue' | 'activity' | 'challenges' | 'month' | 'onThisDay' | 'levelPicks';

export interface IUser {
  _id: string;
  /** Free text shown instead of the username. It is not unique. */
  displayName?: string | null;
  avatar?: string;
  banner?: string;
  about?: string;
  username: string;
  email?: string;
  verified?: boolean;
  discordId?: string;

  stats: IStats;
  titles: string[];
  roles: userRoles;
  createdAt?: Date;
  updatedAt?: Date;
  settings?: {
    blurAdultContent: boolean;
    hideAdultFromSearch?: boolean;
    timezone?: string;
    weekStartsOn?: 0 | 1;
    dayStartHour?: number;
    /** The languages that the user learns. The first one is the default of new logs. */
    immersionLanguages?: string[];
    /** The colors that the user chose, by the code of the language. */
    languageColors?: Partial<Record<string, LanguageColor>>;
    /** The parts of the week in percent, by the code of a language or `stem`. Empty without a split. */
    weekSplit?: Record<string, number>;
    profileLayout?: ProfileWidgetLayout[];
    homeLayout?: { id: HomeBlockId; visible: boolean }[];
    notificationsLastViewedAt?: string | Date | null;
  };
  profileLayout?: ProfileWidgetLayout[];
  favorites?: IFavoriteEntry[];
  customization?: IUserCustomization;
  /** Resolved server-side from `customization.signatureStat` (profile reads). */
  signature?: { stat: SignatureStat; value: number } | null;
}

/** The current Desktop Companion or extension session, from `GET /users/:username/immersion-presence`. */
export type IImmersionPresence =
  | { active: false }
  | {
      active: true;
      source: 'desktop' | 'extension';
      /** Null when the client hid the title (adult, unlinked, or private work). */
      mediaTitle: string | null;
      originalLanguage?: string | null;
      mediaType: string;
      mediaId: string | null;
      startedAt: string;
      elapsedSeconds: number;
      updatedAt: string;
    };

export type ActivityType =
  | 'immersion_log'
  | 'notable_immersion_session'
  | 'media_started'
  | 'media_completed'
  | 'journal_entry'
  | 'level_milestone'
  | 'streak_milestone'
  | 'achievement_unlocked'
  | 'personal_record'
  | 'goal_completed'
  | 'post';

export interface ISocialActivity {
  _id: string;
  /** `deleted` is true when the author no longer exists. */
  actor: {
    _id: string;
    username: string;
    displayName?: string | null;
    avatar?: string;
    deleted?: boolean;
  };
  type: ActivityType;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
  importance: 'normal' | 'important';
  /** Log activities only: the current log, so the feed shows the same card as the profile. */
  log?: ILog | null;
  occurredAt: string;
}

/** The values of `Server/src/customization.rs`. */
export type AvatarFrame =
  | 'none'
  | 'petals'
  | 'starlight'
  | 'fireflies'
  | 'constellations';
export type ProfileAccent =
  | 'default'
  | 'sakura'
  | 'ocean'
  | 'forest'
  | 'retro'
  | 'mono'
  | 'custom';
export type SignatureStat =
  | 'none'
  | 'hours'
  | 'chars'
  | 'streak'
  | 'level'
  | 'xp'
  | 'logs';
export type BannerEffect = 'none' | 'sakura' | 'snow' | 'stars' | 'fireflies';

export interface IUserCustomization {
  avatarFrame?: AvatarFrame;
  /** The color of the stars in `constellations`. */
  frameColor1?: string;
  profileAccent?: ProfileAccent;
  /** Hex color backing `profileAccent: 'custom'`. */
  accentColor?: string;
  signatureStat?: SignatureStat;
  equippedTitle?: string;
  bannerEffect?: BannerEffect;
}

export interface ICustomizationOptionsResponse {
  customization: IUserCustomization;
  /** Real values per stat, so the settings preview matches the live profile. */
  signatureValues: Record<Exclude<SignatureStat, 'none'>, number>;
  options: {
    avatarFrames: AvatarFrame[];
    profileAccents: ProfileAccent[];
    signatureStats: SignatureStat[];
    bannerEffects: BannerEffect[];
    titles: { key: string; rarity: string; unlockedAt: string }[];
  };
}

enum userRoles {
  admin = 'admin',
  user = 'user',
  mod = 'mod'
}

export type OutletProfileContextType = {
  user: IUser | undefined;
  username: string;
};

/** A title as its own page gets it. */
export type IMediaPage = IMediaDocument & { jiten?: IJitenResponse };

export type OutletMediaContextType = {
  mediaDocument?: IMediaPage;
  mediaType?: string;
  username?: string;
};

export interface IStats {
  userLevel: number;
  userXp: number;
  userXpToNextLevel: number;
  userXpToCurrentLevel: number;
  readingXp: number;
  readingLevel: number;
  readingXpToNextLevel: number;
  readingXpToCurrentLevel: number;
  listeningXp: number;
  listeningLevel: number;
  listeningXpToNextLevel: number;
  listeningXpToCurrentLevel: number;
  // Add hours fields
  userHours?: number;
  readingHours?: number;
  listeningHours?: number;
  userChars?: number;
  currentStreak: number;
  longestStreak: number;
  lastStreakDate: Date | null;
}

export type ILoginResponse = Pick<
  IUser,
  | '_id'
  | 'username'
  | 'displayName'
  | 'email'
  | 'verified'
  | 'about'
  | 'stats'
  | 'avatar'
  | 'banner'
  | 'titles'
  | 'roles'
  | 'discordId'
  | 'settings'
  | 'customization'
>;

export type sortTypes = 'asc' | 'desc';

export type filterTypes =
  | 'userLevel'
  | 'userXp'
  | 'currentStreak'
  | 'userChars'
  | 'readingXp'
  | 'readingLevel'
  | 'listeningXp'
  | 'listeningLevel'
  | 'charCountVn'
  | 'charCountLn'
  | 'readingTimeVn'
  | 'charCountReading'
  | 'pageCountLn'
  | 'readingTimeLn'
  | 'pageCountManga'
  | 'charCountManga'
  | 'readingTimeManga'
  | 'mangaPages'
  | 'listeningTime'
  | 'readingTime'
  | 'animeEpisodes'
  | 'animeWatchingTime'
  | 'videoWatchingTime'
  | 'userHours'
  | 'readingHours'
  | 'listeningHours';

export interface IRankingParams {
  page?: number;
  limit?: number;
  sort?: sortTypes;
  filter?: filterTypes;
  timeFilter?: string; // Add time filter parameter
  timezone?: string; // Add timezone parameter
  start?: string; // YYYY-MM-DD
  end?: string; // YYYY-MM-DD
}

export interface ILogsParams extends Pick<IRankingParams, 'page' | 'limit'> {
  mediaId?: string;
  search?: string;
  mediaTitle?: string;
  start?: string;
  end?: string;
  type?: ILog['type'] | ILog['type'][];
  sortBy?:
    | 'date'
    | 'xp'
    | 'episodes'
    | 'chars'
    | 'pages'
    | 'time'
    | 'readingSpeed';
  sortDirection?: 'asc' | 'desc';
  tags?: string[] | string;
  tagsMode?: 'any' | 'all';
  volume?: number;
  volumeMin?: number;
  volumeMax?: number;
  episodes?: number;
  episodesMin?: number;
  episodesMax?: number;
  pages?: number;
  pagesMin?: number;
  pagesMax?: number;
  chars?: number;
  charsMin?: number;
  charsMax?: number;
  time?: number;
  timeMin?: number;
  timeMax?: number;
}

export interface IUpdateLogRequest {
  description?: string;
  mediaTitle?: string;
  /** Null clears the amount. Undefined keeps it. */
  time?: number | null;
  date?: Date;
  /** Belongs to `date`: the user chose only the day. */
  dayOnly?: boolean;
  type?: ILog['type'];
  contentId?: number;
  episodes?: number | null;
  volume?: number | null;
  pages?: number | null;
  chars?: number | null;
  mediaId?: string;
  tags?: string[];
  /** VN only: the route of the log, or null to clear it. */
  vnRoute?: string | null;
  language?: string | null;
  /** Replaces the marks of the log. */
  checked?: LogMark[];
}

/** A list of the page /log-check that the owner took a log out of. */
export type LogMark = 'odd' | 'gaps';

export interface IContentMedia {
  contentId: string;
  type:
    | 'anime'
    | 'manga'
    | 'light-novel'
    | 'vn'
    | 'video'
    | 'movie'
    | 'game'
    | 'book';
  contentImage: string | null;
  coverImage: string | null;
  contentTitleNative: string;
  contentTitleRomaji?: string;
  contentTitleEnglish: string;
  description?: string;
  episodes?: number;
  episodeDuration?: number;
  chapters?: number;
  volumes?: number;
  pageCount?: number;
  authors?: string[];
  publishedDate?: string;
  synonyms?: string[] | null;
  isAdult: boolean;
  isAdultImage?: boolean;
  date?: Date | null;
  // YouTube specific fields
  channelId?: string;
  channelTitle?: string;
  channelImage?: string;
  channelDescription?: string;
}

export interface ICreateLog
  extends Omit<ILog, '_id' | 'user' | 'createdAt' | 'updatedAt' | 'xp'> {
  /** The page of a log of free reading. The server takes the title and the cover from it. */
  mediaLink?: string;
  /** The author of a title of free reading. Without it, the domain of the link is the author. */
  mediaAuthor?: string;
  mediaData?: IContentMedia & {
    // YouTube specific fields
    channelId?: string;
    channelTitle?: string;
    channelImage?: string;
    channelDescription?: string;
  };
}

export interface ITag {
  _id: string;
  user: string;
  name: string;
  color: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface IXpBreakdown {
  baseXp: number;
  timeCreditedMin: number;
  difficulty: number | null;
  categoryLevelAt: number;
  comfortAt?: number | null;
  targetDifficulty?: number | null;
  multiplier: number;
  version: number;
}

/** The feed activity of a log, so the log card can pin it. */
export interface ILogSocial {
  /** Null when the log has no feed activity yet. The first pin creates it. */
  activityId: string | null;
}

export interface ILog {
  _id: string;
  /** Present in profile log lists. Null when the log has no visible feed activity. */
  social?: ILogSocial | null;
  user: {
    _id: string;
    username: string;
    avatar?: string;
  };
  userId?: {
    _id: string;
    username: string;
    avatar?: string;
  };
  type:
    | 'anime'
    | 'manga'
    | 'light-novel'
    | 'reading'
    | 'vn'
    | 'game'
    | 'video'
    | 'movie'
    | 'tv show'
    | 'audio'
    | 'anki'
    | 'other'
    | 'book';
  description: string;
  mediaTitle?: string;
  playlistBatchId?: string;
  playlistBatchTitle?: string;
  episodes?: number;
  volume?: number;
  pages?: number;
  chars?: number;
  time?: number;
  unknownDate?: boolean;
  date: Date | string;
  /** The real moments of the activity, from a timer or a tracked program. Most logs have none. */
  startedAt?: string;
  endedAt?: string;
  /** The characters of each 5 minutes in a tracked program. No screen changes them. */
  pace?: number[];
  /** The words that the user looked up, counted by chibipop. A log without it has no count. */
  lookups?: number;
  /** The user chose only the day, so the time of `date` is not real. */
  dayOnly?: boolean;
  xp: number;
  xpBreakdown?: IXpBreakdown | null;
  mediaId?: string;
  /** The language of the immersion, such as `zh`. A missing value means Japanese. */
  language?: string;
  /** VN only: the route read in this log. */
  vnRoute?: string | null;
  /** The watch or read of the title. A missing value means the first one. */
  pass?: number;
  /** Only in the recent logs: the episodes of the current watch, when this log belongs to it. */
  episodesDone?: number;
  checked?: LogMark[];
  media?: Pick<
    IContentMedia,
    | 'contentId'
    | 'contentImage'
    | 'coverImage'
    | 'type'
    | 'isAdult'
    | 'isAdultImage'
  > & {
    title: {
      contentTitleNative: string;
      contentTitleRomaji?: string;
      contentTitleEnglish: string;
    };
    originalLanguage?: string | null;
  };
  tags?: ITag[] | string[];
  isAdult: boolean;
}

export interface IMediaTitle {
  contentTitleNative: string;
  contentTitleRomaji?: string;
  contentTitleEnglish?: string;
}

/** A recently logged work that the user has not finished, from `GET /users/:username/current-media`. */
export interface ICurrentMediaItem {
  mediaId: string;
  type:
    | 'anime'
    | 'manga'
    | 'light-novel'
    | 'vn'
    | 'game'
    | 'movie'
    | 'tv show'
    | 'book';
  title: IMediaTitle;
  originalLanguage?: string | null;
  contentImage?: string;
  coverImage?: string;
  isAdult: boolean;
  isAdultImage: boolean;
  lastLogDate: string;
  progress: {
    unit: 'episodes' | 'chars' | 'pages' | 'minutes';
    current: number;
    total: number;
  } | null;
}

export interface IWrappedMedia {
  mediaId: string;
  type: string;
  title: IMediaTitle;
  originalLanguage?: string | null;
  contentImage?: string;
  isAdult: boolean;
  isAdultImage: boolean;
  time: number;
  xp: number;
}

/** What a card needs to show a title. */
export type TitleCard = Omit<IWrappedMedia, 'time' | 'xp'>;

export type TimedTitle = TitleCard & { time: number };

/** A studio or a person. One with several names has the name with the most time. */
export interface IMaker {
  id: number;
  name: string;
  original: string | null;
  minutes: number;
  titleCount: number;
  /** The titles with the most time. */
  titles: TimedTitle[];
}

/** The answer of `GET /users/:username/makers`. The makers with the most time come first. */
export interface IMakerReport {
  studios: IMaker[];
  writers: IMaker[];
  directors: IMaker[];
  voices: IMaker[];
  /** The titles whose makers the app did not read yet. */
  waiting: number;
}

interface YearSums {
  minutes: number;
  chars: number;
  /** The characters per hour. Null without a reading log with characters and a time. */
  speed: number | null;
  finished: number;
}

/** The answer of `GET /users/:username/years`. Keep the fields equal to Server/src/years.rs. */
export interface IYearReport {
  today: string;
  firstDay: string | null;
  /** The newest first. */
  years: (YearSums & { year: number; longestStreak: number })[];
  /** The logs and the finished titles without a date. */
  undated: YearSums | null;
}

/** The answer of `GET /users/:username/genres`. Times are in minutes. */
export interface IGenreReport {
  /** The longest time first. A title counts in full for each of its genres. */
  genres: {
    name: string;
    minutes: number;
    titleCount: number;
    /** The titles with the most time. */
    top: TimedTitle[];
    days: { day: string; minutes: number }[];
  }[];
  /** The time of the titles with a genre, each one time. */
  minutes: number;
  minutesWithout: number;
  /** The visual novels whose genres the app did not read yet. */
  waiting: number;
}

/** A big moment from `GET /users/:username/story`. `day` is a local day of the owner. */
export type StoryMoment = { day: string } & (
  | { kind: 'firstLog'; type: ILog['type']; description: string | null; media: TitleCard | null }
  | { kind: 'firstFinished'; type: ILog['type']; media: TitleCard }
  /** The highest new level of the day. */
  | { kind: 'level'; level: number }
);

/** Summary of a year or a month from `GET /users/:username/wrapped`. Times are in minutes. */
export interface IWrappedStats {
  year: number;
  timezone: string;
  availableYears: number[];
  /** From 1 to 12. Null for a whole year. */
  month: number | null;
  daysInPeriod: number;
  totals: {
    logs: number;
    xp: number;
    time: number;
    readingTime: number;
    listeningTime: number;
    chars: number;
    episodes: number;
    pages: number;
  };
  previous: { xp: number; time: number } | null;
  daysActive: number;
  longestStreak: number;
  mostActiveDay: { date: string; time: number; xp: number } | null;
  peakHour: number | null;
  /** 0 is Sunday. */
  peakWeekday: number | null;
  /** `types` maps each log type to its minutes in the month. */
  monthly: {
    month: number;
    time: number;
    xp: number;
    types: Record<string, number>;
  }[];
  /** The minutes of each log type on each day of the month. Empty for a whole year. */
  daily: Record<string, number>[];
  monthsActive: number;
  byType: {
    type: string;
    time: number;
    xp: number;
    logs: number;
    chars: number;
    pages: number;
    episodes: number;
  }[];
  level: { start: number; end: number };
  topWatched: IWrappedMedia[];
  topRead: IWrappedMedia[];
  firstMedia: IWrappedMedia | null;
  lastMedia: IWrappedMedia | null;
  genres: { genre: string; time: number }[];
  completed: { total: number; byType: Record<string, number> };
  /** The titles that the owner finished, in this order. A title is in the list once. */
  finished: TitleCard[];
  achievementsUnlocked: number;
}

export interface IImmersionList {
  anime: IMediaDocument[];
  manga: IMediaDocument[];
  'light-novel': IMediaDocument[];
  vn: IMediaDocument[];
  game: IMediaDocument[];
  video: IMediaDocument[];
  movie: IMediaDocument[];
  'tv show': IMediaDocument[];
  book: IMediaDocument[];
  reading: IMediaDocument[];
}

interface IMediaDescription {
  description: string;
  language: 'eng' | 'jpn' | 'spa';
}

interface IMediaDescription {
  description: string;
  language: 'eng' | 'jpn' | 'spa';
}

export type VnRouteType = 'common' | 'main' | 'true' | 'side' | 'bonus' | 'other';

export type VnCharacterRole = 'main' | 'primary' | 'side' | 'appears';

export interface IVnCharacter {
  characterId: string;
  name: string;
  original: string | null;
  image: string | null;
  isAdultImage: boolean;
  role: VnCharacterRole;
  /** VNDB spoiler level: 0 none, 1 minor, 2 major. */
  spoiler: number;
  /** Plain text that can contain `[spoiler]` tags. */
  description: string | null;
  /** AniList also has ages such as `17-18`. */
  age: number | string | null;
  height: number | null;
  birthMonth: number | null;
  birthDay: number | null;
  bloodType: string | null;
}

/** Another character of a voice actor, in the titles that the owner logged. */
export interface IHeardCharacter extends Pick<IVnCharacter, 'characterId' | 'name' | 'original' | 'image' | 'isAdultImage'> {
  /** `spoiler` is the spoiler level of the character in this title. */
  titles: (TitleCard & { spoiler: number })[];
}

export interface ICharacterVoice {
  id: string;
  name: string;
  original: string | null;
  others: IHeardCharacter[];
}

export interface IVnRoute {
  _id: string;
  name: string;
  characterId: string | null;
  type: VnRouteType;
  spoiler: number;
  completedByMe: boolean;
  createdAt: string;
  /** The IDs of the routes that must be finished before this one opens. */
  after: string[];
  /** Totals of the logs that name the route. Null when no log names it. */
  stats: { chars: number; time: number; logs: number } | null;
}

export interface IVnRoutesResponse {
  characters: IVnCharacter[];
  /** In the order to play them. */
  routes: IVnRoute[];
  /** Route of the viewer's most recent log of this VN. */
  myLastRouteId: string | null;
  /** The first route in the order to play that is not finished. */
  nextRouteId: string | null;
}

export type VnEndingKind = 'main' | 'good' | 'true' | 'normal' | 'bad' | 'harem' | 'other';

export interface IVnEnding {
  _id: string;
  name: string;
  kind: VnEndingKind;
  order: number;
  /** 0 none, 1 minor, 2 major. Ending names are usually spoilers. */
  spoiler: number;
  route: string | null;
}

export interface IVnEndingGroup {
  /** Null for the endings of the whole VN. */
  characterId: string | null;
  counts: Record<VnEndingKind, number>;
  endings: IVnEnding[];
}

export interface IVnEndingsResponse {
  groups: IVnEndingGroup[];
  total: number;
}

export interface ICreateVnEndingPayload {
  name: string;
  kind: VnEndingKind;
  characterId: string | null;
  spoiler: number;
}

export interface IVnRouteCreateResponse extends IVnRoutesResponse {
  routeId: string;
}

export interface ICreateVnRoutePayload {
  /** Optional for the common route, which gets a default name. */
  name?: string;
  /** Link to the existing route with the same name instead of failing. */
  reuseExisting?: boolean;
  characterId?: string | null;
  type: VnRouteType;
  spoiler: number;
}

export interface IMediaScreenshot {
  url: string;
  thumbnailUrl: string;
  width: number | null;
  height: number | null;
  isAdult: boolean;
}

export interface IMediaDocument {
  _id?: string;
  contentId: string;
  title: IMediaTitle;
  /** The code of the original language, such as `zh`. Null when nothing gives it. */
  originalLanguage?: string | null;
  contentImage?: string;
  coverImage?: string;
  description?: Array<IMediaDescription>;
  type:
    | 'anime'
    | 'manga'
    | 'light-novel'
    | 'vn'
    | 'game'
    | 'video'
    | 'movie'
    | 'tv show'
    | 'book'
    | 'reading';
  episodes?: number;
  episodeDuration?: number;
  /** Anime airing window supplied by AniList. */
  airingStartDate?: string | Date | null;
  airingEndDate?: string | Date | null;
  runtime?: number;
  seasons?: number;
  chapters?: number;
  volumes?: number;
  characters?: number;
  pageCount?: number;
  /** The page of a title of free reading. */
  link?: string;
  authors?: string[];
  publishedDate?: string;
  /** The year of a manga, a light novel, or a game. */
  releaseYear?: number | null;
  genres?: string[];
  platforms?: string[];
  synonyms?: string[] | null;
  /** Names of the owner for the search. The page of a title has them. */
  nicknames?: string[];
  isAdult: boolean;
  isAdultImage?: boolean;
  /** The values of the source, while the title shows a cover of the owner. Only the page of a title has them. */
  sourceCover?: { contentImage?: string | null; isAdult?: boolean; isAdultImage?: boolean } | null;
  /** VN only: screenshots on the VNDB CDN. */
  screenshots?: IMediaScreenshot[];
  jitenDifficulty?: number | null;
  jitenDeckId?: number | null;
  /** The page of a game on IGDB. */
  igdbUrl?: string;
  lastLogDate?: string;
  /** Date of the first log of the requesting user for this media (immersion list only). */
  firstLogDate?: string;
  /** Number of the requesting user's logs for this media (immersion list only). */
  logCount?: number;
  /** The language of the newest log (immersion list only). */
  logLanguage?: string | null;
  /** Total XP earned from those logs (immersion list only). */
  totalXp?: number;
  /** Characters, episodes, and minutes of the current watch or read (immersion list only). */
  totalChars?: number;
  totalEpisodes?: number;
  totalTime?: number;
  /** Characters and minutes of all passes. Episodes without a time count their usual length (immersion list only). */
  allChars?: number;
  allMinutes?: number;
  /** Reading speed in the logs with characters and a time (immersion list only). */
  charsPerHour?: number | null;
  /** Since when nothing happened with a title in progress (immersion list only). */
  quietSince?: string | null;
  /** The score of the owner, from 1 to 10. */
  score?: number | null;
  /** The estimated percentage of the words that the owner knows, from the Anki cards. */
  knownWords?: number | null;
  isCompleted?: boolean;
  completedAt?: string | Date | null;
  autoCompleteSuppressed?: boolean;
  mediaStatus?:
    | 'completed'
    | 'dropped'
    | 'paused'
    | 'planning'
    | 'in_progress'
    | null;
  /** 1 for the first watch or read, and 2 for the first repeat. */
  pass?: number;
  /** Finished repeats, with the ones from before the app. */
  repeatCount?: number;
  /** Finished repeats that the app saw. The count cannot be lower. */
  trackedRepeats?: number;
  /** All dates on which the user finished the title, oldest first. */
  finishDates?: string[];
}

/** Entry in the dashboard's manage-hidden-media modal. */
export interface IHiddenRecentMediaItem {
  contentId: string;
  type: IMediaDocument['type'];
  title: IMediaTitle | null;
  originalLanguage?: string | null;
  contentImage: string | null;
  coverImage: string | null;
  isAdult: boolean;
  isAdultImage: boolean;
}

export interface IAverageColor {
  rgb: string;
  rgba: string;
  hex: string;
  hexa: string;
  value: [number, number, number, number];
  isDark: boolean;
  isLight: boolean;
  error?: Error;
}

interface IUserStatsTopMedia {
  mediaId: string;
  type: string;
  title?: IMediaTitle;
  originalLanguage?: string | null;
  image?: string;
  isAdultImage: boolean;
  hours: number;
  chars: number;
  episodes: number;
}

interface IUserStats {
  totals: {
    totalLogs: number;
    totalXp: number;
    totalTimeHours: number;
    readingHours: number;
    listeningHours: number;
    untrackedCount: number;
    totalChars: number;
    dailyAverageHours: number;
    dailyAverageChars: number;
    dayCount: number;
  };
  streaks: {
    currentStreak: number;
    longestStreak: number;
  };
  topMedia?: IUserStatsTopMedia[];
  statsByType: Array<{
    type: string;
    count: number;
    totalXp: number;
    totalTimeMinutes: number;
    totalTimeHours: number;
    totalChars: number;
    totalPages: number;
    totalEpisodes: number;
    untrackedCount: number;
    dates: Array<{
      date: Date;
      unknownDate?: boolean;
      xp: number;
      time?: number;
      episodes?: number;
      /** The time in minutes, also the one that the server counts for episodes. */
      minutes: number;
      chars: number;
      localDate?: {
        iso: string;
        year: number;
        month: number;
        day: number;
        hour: number;
        minute: number;
        second: number;
        dayKey: string;
        monthKey: string;
        utcMillis: number;
      };
    }>;
  }>;
  readingSpeedData?: Array<{
    date: Date;
    type: string;
    time: number;
    chars?: number;
    pages?: number;
    charsPerHour?: number | null;
    language?: string;
    /** The hours of the day with their part of the log. Empty when the log has no real time. */
    hours?: [hour: number, part: number][];
    localDate?: {
      iso: string;
      year: number;
      month: number;
      day: number;
      hour: number;
      minute: number;
      second: number;
      dayKey: string;
      monthKey: string;
      utcMillis: number;
    };
  }>;
  readingSpeedByDifficultyData?: Array<{
    date: Date;
    type: string;
    mediaId: string;
    mediaTitle: string;
    difficulty: number;
    charsPerHour: number;
  }>;
  timeRange: 'today' | 'week' | 'month' | 'year' | 'total' | 'custom';
  selectedType: string;
  timezone: string;
}

export interface youtubeChannelInfo {
  channelId: string;
  channelTitle: string;
  channelImage?: string;
  channelDescription: string;
}

/** What a goal counts. `titles` are finished titles. */
export type GoalType = 'time' | 'chars' | 'episodes' | 'pages' | 'titles';

export interface IDailyGoal {
  _id?: string;
  type: GoalType;
  mediaType?: GoalMediaType | null;
  /** The language that the goal counts. Null counts all languages. */
  language?: string | null;
  cadence?: 'daily' | 'weekly';
  target: number;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IDailyGoalProgress {
  date: string;
  time: number;
  chars: number;
  episodes: number;
  pages: number;
  completed: {
    time: boolean;
    chars: boolean;
    episodes: boolean;
    pages: boolean;
  };
}

export interface IDailyGoalsResponse {
  goals: IDailyGoal[];
  todayProgress: IDailyGoalProgress;
  weeklyProgress: IDailyGoalProgress;
  goalProgress: Record<string, number>;
}

export type GoalMediaType =
  | 'light-novel'
  | 'reading'
  | 'anime'
  | 'vn'
  | 'video'
  | 'manga'
  | 'audio'
  | 'movie'
  | 'tv show'
  | 'anki'
  | 'other'
  | 'game'
  | 'book';

export interface ILongTermGoal {
  _id?: string;
  type: GoalType;
  mediaType?: GoalMediaType | null;
  /** The language that the goal counts. Null counts all languages. */
  language?: string | null;
  totalTarget: number; // Total amount to achieve by target date
  targetDate: Date | string; // Deadline for achieving the goal
  displayTimeframe: 'daily' | 'weekly' | 'monthly'; // How to display progress
  startDate: Date | string; // When the goal period started
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
  progress?: ILongTermGoalProgress; // Calculated progress data
}

export interface ILongTermGoalProgress {
  goalId: string;
  totalProgress: number; // Current total progress
  requiredPerTimeframe: number; // Required progress per display timeframe to meet goal, below 1 only for titles
  remainingDays: number;
  remainingTarget: number;
  isOnTrack: boolean; // Whether current pace will meet the goal
  timeframeName: string; // "today", "this week", "this month"
  progressToday?: number; // Progress made today (for context)
  progressThisWeek?: number; // Progress made this week
  progressThisMonth?: number; // Progress made this month
}

export interface ILongTermGoalsResponse {
  goals: ILongTermGoal[];
}

export type ImmersionForecastMetric =
  | 'chars'
  | 'pages'
  | 'volumes'
  | 'episodes'
  | 'minutes';

export type ImmersionForecastStatus =
  | 'on_track'
  | 'behind'
  | 'completed'
  | 'overdue';

export interface IImmersionForecastProgress {
  currentProgress: number;
  remaining: number;
  percentage: number;
  remainingDays: number;
  requiredPerDay: number;
  behindBy: number;
  status: ImmersionForecastStatus;
  estimatedMinutes: number | null;
  paceStatus: 'available' | 'insufficient_data';
}

export interface IImmersionForecast {
  _id: string;
  mediaId: string;
  mediaType: IMediaDocument['type'];
  metric: ImmersionForecastMetric;
  targetTotal: number;
  targetSource: 'media' | 'jiten' | 'google_books' | 'manual';
  startingProgress: number;
  targetDate: string;
  timezone: string;
  planStartedAt?: string;
  mediaTitle: string;
  originalLanguage?: string | null;
  mediaImage?: string;
  episodeDuration?: number;
  createdAt: string;
  updatedAt: string;
  progress: IImmersionForecastProgress;
}

export interface IImmersionForecastsResponse {
  forecasts: IImmersionForecast[];
  canManage: boolean;
}

interface IJitenDeckLink {
  linkId: number;
  linkType: number;
  url: string;
  deckId: number;
}

interface IJitenDeck {
  deckId: number;
  creationDate: string;
  releaseDate: string | null;
  coverName: string;
  mediaType: number;
  originalTitle: string;
  romajiTitle: string | null;
  englishTitle: string | null;
  description: string;
  characterCount: number;
  wordCount: number;
  uniqueWordCount: number;
  uniqueWordUsedOnceCount: number;
  uniqueKanjiCount: number;
  uniqueKanjiUsedOnceCount: number;
  difficulty: number;
  difficultyRaw: number;
  difficultyOverride: number;
  difficultyAlgorithmic: number;
  sentenceCount: number;
  speechDuration: number;
  speechMoraCount: number;
  speechSpeed: number;
  averageSentenceLength: number;
  parentDeckId: number | null;
  links: IJitenDeckLink[];
  aliases: string[];
  childrenDeckCount: number;
  selectedWordOccurrences: number;
  dialoguePercentage: number;
  hideDialoguePercentage: boolean;
  coverage: number;
  uniqueCoverage: number;
  youngCoverage: number;
  youngUniqueCoverage: number;
  externalRating: number;
  exampleSentence: string | null;
  genres: number[];
  tags: unknown[];
  relationships: unknown[];
  status: string | null;
  isFavourite: boolean | null;
  isIgnored: boolean | null;
  distinctVoterCount: number;
  userAdjustment: number;
}

export interface IJitenResponse {
  parentDeck: IJitenDeck | null;
  mainDeck: IJitenDeck;
  subDecks: IJitenDeck[];
}

/**
 * Mirrors NOTIFICATION_TYPES in Backend/src/types.ts. Keep both in sync when
 * adding a new notification kind.
 */
export type NotificationType =
  | 'vn_ending_approved'
  | 'vn_ending_rejected'
  | 'achievement_unlocked'
  | 'level_up'
  | 'goal_completed'
  | 'streak_lost'
  | 'insights_digest'
  | 'new_release'
  | 'system';

export type NotificationSectionType = 'activity';

export interface INotificationSummaryItem {
  id: string;
  label: string;
  labelKey?: string;
  count: number;
  type?: NotificationType;
  meta?: Record<string, string>;
}

export interface INotificationSummarySection {
  type: NotificationSectionType;
  title: string;
  items: INotificationSummaryItem[];
}

export interface INotificationSummaryResponse {
  totalCount: number;
  sections: INotificationSummarySection[];
}

export interface INotificationListItem {
  id: string;
  /** Stored text. Shown when `labelKey` has no text. */
  label: string;
  /** Key in `text/notifications.json`. Its values live in `meta`. */
  labelKey?: string;
  body?: string;
  bodyKey?: string;
  type?: NotificationType;
  count: number;
  isRead: boolean;
  createdAt: string;
  /** Route to open. Present on stored notifications. Derived ones fall back. */
  link?: string;
  /** Image override (media cover…). Falls back to actor avatar. */
  image?: string;
  meta?: Record<string, string>;
}

export interface INotificationListResponse {
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  items: INotificationListItem[];
}

type OptionalExceptFor<T, TRequired extends keyof T> = Partial<T> &
  Pick<T, TRequired>;

export type SearchResultType = OptionalExceptFor<
  IMediaDocument,
  '_id' | 'contentId' | 'title' | 'contentImage' | 'isAdult' | 'type'
> & {
  /** The typed link that this title answers. */
  askedLink?: string;
};

export interface IGanttMediaItem {
  mediaId: string;
  type: string;
  title: string; // contentTitleNative
  originalLanguage?: string | null;
  titleEnglish?: string; // contentTitleEnglish (optional)
  contentImage?: string; // cover thumbnail URL
  firstLogDate: string; // ISO 8601 datetime string
  lastLogDate: string; // ISO 8601 datetime string
  isCompleted: boolean;
  completedAt?: string; // ISO 8601 datetime string, set when completed
  logCount: number;
  totalTime: number; // total minutes across all logs
  totalXp: number;
  activeDates: string[]; // sorted YYYY-MM-DD strings (one per active day)
}

// ─── Achievement System ──────────────────────────────────────────────────────

export type AchievementRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'secret';

export type AchievementCategory =
  | 'streaks'
  | 'immersion'
  | 'social'
  | 'milestone'
  | 'secret';

export interface IAchievement {
  _id: string;
  key: string;
  name?: string; // undefined for hidden secrets
  description?: string; // undefined for hidden secrets
  hint?: string;
  category: AchievementCategory;
  rarity: AchievementRarity;
  iconSlug?: string;
  isSecret: boolean;
  isHidden: boolean;
  condition?: IAchievementCondition;
  points: number;
  order?: number;
  rarityPercent?: number;
  isEarned?: boolean;
  isActive?: boolean;
  unlockedAt?: string | null;
  progress?: number;
  /**
   * Set this only when the viewer unlocked the secret.
   * Send it only to that viewer.
   * Use it to show `fullDescription` instead of public text.
   */
  isOwnUnlock?: boolean;
}

/** Mirror of Backend/src/types.ts IAchievementCondition. */
export interface IAchievementCondition {
  type: string;
  threshold?: number;
  mediaType?: string;
  stat?: string;
  /** logTimeRange: hour range [startHour, endHour) in the user's timezone */
  startHour?: number;
  endHour?: number;
  /** logOnDate: MM-DD pattern */
  datePattern?: string;
  /** mediaReleasedBefore: exclusive upper bound on the release year */
  year?: number;
  /** mediaTypesInWeek: rolling window size in days */
  days?: number;
  /** consecutiveDaysWithHours: hours required on each day */
  hours?: number;
  /** rapidSuccession: max gap between two logs, in seconds */
  seconds?: number;
}

export interface IUserAchievement {
  _id: string;
  user: string;
  achievement: IAchievement;
  unlockedAt: string;
  progress: number;
  notified: boolean;
}

declare global {
  interface Window {
    /**
     * Replays the achievement reveal modal with demo data.
     * Optional rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'secret'.
     */
    previewAchievementReveal?: (rarity?: string) => void;
    /** Replays the post-log celebration overlay with demo data. */
    previewLogCelebration?: (overrides?: Partial<ILogCelebration>) => void;
  }
}

/** A level that went up, with the progress on the new level. */
export interface INamedLevelUp {
  name: string;
  from: number;
  to: number;
  xp: ILogCelebration['xp'];
}

/** The animation after a log. `POST /logs` returns it for a language log. */
export interface ILogCelebration {
  /** Names another level than the main one, such as STEM. */
  name?: string;
  levelUps?: INamedLevelUp[];
  xpGained: number;
  streak: number;
  levelUp?: { from: number; to: number };
  xp: {
    current: number;
    toCurrentLevel: number;
    toNextLevel: number;
    level: number;
  };
}

export interface IPendingAchievement {
  userAchievementId: string;
  unlockedAt: string;
  achievement: IAchievement;
  rarityPercent: number;
  user?: { username: string; avatar?: string };
}

// ─── Unified Feed ─────────────────────────────────────────────────────────────

export type UnifiedFeedItem =
  | { kind: 'log'; sortDate: Date; data: ILog }
  | { kind: 'achievement'; sortDate: Date; data: IPendingAchievement }
  | { kind: 'post'; sortDate: Date; data: ISocialActivity }
  | { kind: 'stem'; sortDate: Date; data: import('./stem/types').StemLog };

export type UnifiedFeedFilter = 'all' | 'logs' | 'achievements';

// ─── Media Lists ──────────────────────────────────────────────────────────────

export type MediaListMediaType = IMediaDocument['type'];

export type LevelRecommendationCategory = 'reading' | 'listening';

export interface ILevelRecommendationItem {
  contentId: string;
  type: IMediaDocument['type'];
  title: IMediaDocument['title'];
  originalLanguage?: string | null;
  contentImage: string | null;
  coverImage: string | null;
  isAdult: boolean;
  isAdultImage: boolean;
  jitenDifficulty: number;
  readers: number;
  fit: 'comfortable' | 'challenge';
  /** XP challenge bonus for the viewer, in percent. */
  bonusPercent: number;
}

export interface ILevelRecommendationsResponse {
  category: LevelRecommendationCategory;
  hasHistory: boolean;
  comfortJiten: number;
  minJiten: number;
  maxJiten: number;
  items: ILevelRecommendationItem[];
  /** True when the user can use filters and hide titles. */
  canFilter: boolean;
  availableGenres?: string[];
  /** The language has no difficulty ratings, so no titles fit a level. */
  languageWithoutDifficulty?: boolean;
}

export type TasteReasonKind = 'tag' | 'writer' | 'director' | 'seiyuu' | 'developer';

export type TasteRecommendationType = 'vn' | 'anime' | 'manga' | 'light-novel';

export type TasteRecommendationSort = 'match' | 'rating' | 'popularity';

export interface TasteRecommendationFilters {
  genres: string[];
  /** Minimum score from 0 to 10. Zero means any score. */
  minScore: number;
  sort: TasteRecommendationSort;
  hideListed: boolean;
}

export interface ITasteRecommendationItem {
  contentId: string;
  type: TasteRecommendationType;
  title: IMediaDocument['title'];
  originalLanguage?: string | null;
  contentImage: string | null;
  coverImage: string | null;
  isAdult: boolean;
  isAdultImage: boolean;
  votes: number | null;
  /** VNDB or AniList average from 10 to 100. */
  rating: number | null;
  /** Match from 0 to 100, relative to the best match of the list. */
  match: number;
  reasons: { kind: TasteReasonKind; name: string }[];
}

export interface ITasteRecommendationsResponse {
  /** Logged titles with taste data that the list is based on. */
  basedOn: number;
  items: ITasteRecommendationItem[];
  /** Genres that the filter offers for this type, most common first. */
  availableGenres: string[];
}

/** A title that the users of AniList or VNDB connected to another title. */
export interface IRelatedTitle {
  contentId: string;
  type: IMediaDocument['type'];
  title: IMediaDocument['title'];
  originalLanguage?: string | null;
  contentImage: string | null;
  coverImage: string | null;
  isAdult: boolean;
  isAdultImage: boolean;
}

/** What AniList or VNDB says about a title and the app does not save. The codes are in small letters. */
export interface ITitleFacts {
  /** From 0 to 100. */
  score: number | null;
  /** Only VNDB gives the number of votes. */
  votes: number | null;
  format: string | null;
  status: string | null;
  season: string | null;
  year: number | null;
  source: string | null;
  /** The usual time to read a VN. */
  minutes: number | null;
  genres: string[];
  tags: string[];
  makers: string[];
  writers: string[];
  directors: string[];
}

export interface IRelatedTitlesResponse {
  /** Null when the source has no such title. */
  facts: ITitleFacts | null;
  /** `relation` is a key of `RELATION_LABELS`. Only VNDB marks unofficial titles. */
  relations: (IRelatedTitle & { relation: string; isUnofficial?: boolean })[];
  recommendations: (IRelatedTitle & { votes: number })[];
}

export interface IMediaListEntry {
  /** The estimated length, in a list that fills itself. */
  hours?: number | null;
  mediaId: string;
  mediaType: MediaListMediaType;
  note?: string;
  order: number;
  addedAt?: string;
  media: IMediaDocument | null;
}

/** A title as the lists and the relations show it. */
export type ISeriesCard = Pick<
  IMediaDocument,
  'contentId' | 'type' | 'title' | 'contentImage' | 'coverImage' | 'isAdult' | 'isAdultImage' | 'originalLanguage'
>;

/** The numbers of the owner for a title or a series. */
export interface ISeriesTotal {
  logs: number;
  minutes: number;
  chars: number;
  episodes: number;
  pages: number;
  firstLogDate: string | null;
  lastLogDate: string | null;
}

export type ISeriesTitle = ISeriesCard & {
  /** Such as `2006-01-07`, or only the year. */
  released: string | null;
  isCompleted: boolean;
  mediaStatus: NonNullable<IMediaDocument['mediaStatus']> | null;
  total: ISeriesTotal;
  /** The characters per hour of the first read. Null without characters and a time. */
  firstReadSpeed: number | null;
};

/** The answer of `GET /series/:type/:id`. The titles come in the order of their release. */
export interface ISeries {
  titles: ISeriesTitle[];
  /** Titles of the relations that the owner took out. */
  removed: ISeriesCard[];
  total: ISeriesTotal & { titles: number; finished: number };
  /** The owner took the title of the address out of its series. */
  isRemoved: boolean;
  /** A source did not answer. */
  isIncomplete: boolean;
  hasMore: boolean;
}

/** A character that the owner pinned to the profile. */
export interface IFavoriteCharacter {
  characterId: string;
  name: string;
  original: string | null;
  image: string | null;
  isAdultImage: boolean;
  mediaId: string;
  mediaType: MediaListMediaType;
  addedAt: string;
  note?: string;
  /** Null when no source has the title. */
  media: IMediaDocument | null;
}
export interface IFavoriteEntry {
  mediaId: string;
  mediaType: MediaListMediaType;
  note?: string;
  order: number;
  addedAt?: string;
  media: IMediaDocument | null;
}

/** The filter of a list that fills itself. An empty part allows all. */
export interface IListFilter {
  search: string;
  types: MediaListMediaType[];
  statuses: (NonNullable<IMediaDocument['mediaStatus']> | 'unset')[];
  /** ISO 639 codes. */
  languages: string[];
  genres: string[];
  minHours: number | null;
  maxHours: number | null;
}
export interface IMediaList {
  _id: string;
  user: IUser;
  title: string;
  description?: string;
  isRanked: boolean;
  isPublic: boolean;
  entryCount: number;
  /** Entry count per media type, e.g. { vn: 30 }. */
  entryTypeCounts?: Partial<Record<MediaListMediaType, number>>;
  clonedFrom?: { _id: string; title: string; user: string } | string | null;
  createdAt?: string;
  updatedAt?: string;
  /** Set for a list that fills itself. */
  filter?: IListFilter | null;
  /** Only present on list detail responses. */
  entries?: IMediaListEntry[];
  /** The titles of a list that fills itself whose length is not known. */
  unknown?: IMediaListEntry[];
  /** The titles whose length the app did not look for yet. */
  waiting?: number;
  /** Only present on browse/profile card responses. */
  preview?: IMediaDocument[];
  /** Only present on the "my lists" response when a media query is given. */
  containsMedia?: boolean;
}

export interface IInsightsSpeedPoint {
  month: string;
  charsPerHour: number | null;
  hours: number;
  logs: number;
}

export interface IInsightsSpeedWindow {
  start: string;
  end: string;
  charsPerHour: number;
  hours: number;
  logs: number;
}

export interface IInsightsSpeedComparison {
  monthsAgo: number;
  current: IInsightsSpeedWindow | null;
  previous: IInsightsSpeedWindow | null;
  changePct: number | null;
}

export interface IInsightsComfortPoint {
  month: string;
  comfort: number;
  levelComfort: number;
  recentDifficulty: number | null;
  monthDifficulty: number | null;
  taggedHours: number;
}

export interface IInsightsComfortTimeline {
  category: 'reading' | 'listening';
  points: IInsightsComfortPoint[];
  current: IInsightsComfortPoint | null;
  change: number | null;
}

export interface IInsightsDigestSettings {
  weekly: boolean;
  monthly: boolean;
}

export interface IInsightsResponse {
  generatedAt: string;
  months: string[];
  readingSpeed: {
    overall: IInsightsSpeedPoint[];
    byType: {
      type: string;
      points: IInsightsSpeedPoint[];
      charsPerHour: number | null;
      comparison: IInsightsSpeedComparison;
    }[];
    byDifficulty: {
      band: number;
      points: IInsightsSpeedPoint[];
      charsPerHour: number | null;
      hours: number;
    }[];
    comparison: IInsightsSpeedComparison;
  };
  comfort: IInsightsComfortTimeline[];
  digest: IInsightsDigestSettings;
}

/** The reading speed over the time of long sessions. */
export interface ISlowDown {
  sessions: number;
  /** The speed of the 15 minutes before each moment, in percent of the first 30 minutes. */
  points: { minutes: number; percent: number }[];
  /** Null when no moment has a clear fall of the speed. */
  slowsAfter: number | null;
  percentAfter: number | null;
}

export interface IInsightsPeriodSummary {
  start: string;
  end: string;
  startKey: string;
  endKey: string;
  days: number;
  xp: number;
  time: number;
  readingTime: number;
  listeningTime: number;
  chars: number;
  pages: number;
  episodes: number;
  logs: number;
  activeDays: number;
  charsPerHour: number | null;
  achievements: number;
  byType: {
    type: string;
    time: number;
    xp: number;
    logs: number;
    chars: number;
    pages: number;
    episodes: number;
  }[];
}

export interface IInsightsComparisonResponse {
  a: IInsightsPeriodSummary;
  b: IInsightsPeriodSummary;
  change: {
    xp: number | null;
    time: number | null;
    chars: number | null;
    activeDays: number | null;
    charsPerHour: number | null;
  };
}
