// Generated from the Rust types of `Stem/` by `Stem/src/contract.rs`. Do not edit.
// To write it again, run in `Stem/`: UPDATE_TYPES=1 cargo test contract

/** The difficulty of an exercise, or the level of a resource. */
export type Rating = 1 | 2 | 3 | 4 | 5;

export const RESOURCE_KINDS = [
  'textbook',
  'course',
  'lecture-series',
  'problem-set',
  'past-exam',
  'video',
  'paper',
  'quiz',
  'other',
] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

export const LENGTH_UNITS = [
  'pages',
  'lectures',
  'videos',
  'problems',
] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

export const RESOURCE_STATUSES = [
  'planned',
  'active',
  'paused',
  'finished',
  'dropped',
] as const;
export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];

export const SECTION_STATUSES = [
  'not-started',
  'in-progress',
  'done',
] as const;
export type SectionStatus = (typeof SECTION_STATUSES)[number];

export const WRONG_CAUSES = [
  'concept',
  'calculation',
  'misread',
] as const;
export type WrongCause = (typeof WRONG_CAUSES)[number];

export const PRACTICE_SOURCES = [
  'tried',
  'new',
] as const;
export type PracticeSource = (typeof PRACTICE_SOURCES)[number];

export const PHOTO_KINDS = [
  'problem',
  'work',
] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export const GOAL_METRICS = [
  'minutes',
  'exercises',
] as const;
export type GoalMetric = (typeof GOAL_METRICS)[number];

export const GOAL_PERIODS = [
  'daily',
  'weekly',
  'dated',
] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];

/** What a solid skill needs. The score is in percent. */
export const SOLID = { exercises: 5, rightDays: 2, score: 80 } as const;

/** The resource of the logs from quizzes. The first such log makes it. */
export const QUIZZES_ID = '57e100000000000000000001';

export type Pages = {
  from: number;
  to: number;
};

/** Where an exercise is: a number in a section or a resource, or a text. */
export type ExercisePlace = {
  resourceId: string | null;
  sectionId: string | null;
  number: number | null;
  text: string | null;
};

export type AttemptResult = 'right' | 'wrong';

export type AttemptOrigin = 'log' | 'review';

/** What a try is: the first one, one on the review screen, or a later one in a log. */
export type AttemptSource = 'first' | 'review' | 'redo';

export type TriedCounts = {
  tried: number;
  /** Right on the first try. */
  right: number;
};

export type StemTopic = {
  _id: string;
  name: string;
  parents: Array<string>;
  color: string | null;
  order: number;
  archived: boolean;
  /** 1 for a subject, 2 for a field, 3 for a topic. */
  level: number;
  /** The numbers count the topics below it too, and each log and exercise once. */
  minutes: number;
  logs: number;
  exercises: TriedCounts;
};

/** How a skill is known: the user marked it, or marked a skill that needs it. */
export type Known = 'marked' | 'covered';

/** How well the user can do a skill. `mastery.rs` has the rule. */
export type SkillState = 'not-started' | 'learning' | 'solid' | 'fading';

/** A skill of the map: a topic of the third level, with its links and its state. */
export type StemSkill = {
  _id: string;
  /** The skills that it needs directly. */
  needs: Array<string>;
  known: Known | null;
  state: SkillState;
  /** The different exercises that the user tried. */
  exercises: number;
  /** The days with a right try. */
  rightDays: number;
  /** The score of the newest exercises, in percent. */
  score: number | null;
  /** The days since the last right answer, here or in a skill above. */
  idleDays: number | null;
  /** The wrong exercises that ended the mark as known. */
  doubts: number;
  /** The answers in quizzes of the skill. They never make it solid. */
  quizAnswers: number;
  quizRight: number;
};

/** A skill or a field that the user wants to reach. */
export type SkillTarget = {
  /** The ID of the topic. */
  _id: string;
  /** The skills of the target with all that they need. */
  skills: number;
  /** The skills that the target does not need any more. */
  done: number;
};

/** A section that teaches a skill. */
export type SkillSection = {
  resourceId: string;
  resourceTitle: string;
  sectionId: string;
  sectionName: string;
};

export type NextSkill = {
  _id: string;
  section: SkillSection | null;
};

/** What to study next. The lists have only their first rows, and the counts have all skills. */
export type NextSkills = {
  /** Empty when the open sections of the active resources give the skills. */
  targets: Array<SkillTarget>;
  /** The targets or the resources name a skill. */
  hasPath: boolean;
  /** Learning or fading. */
  fix: Array<NextSkill>;
  fixCount: number;
  /** Not started, with all needs solid. */
  ready: Array<NextSkill>;
  readyCount: number;
};

export type ExerciseCounts = {
  tried: number;
  /** Right on the first try. */
  right: number;
  /** The set count of a section, or its highest number. Null for a resource. */
  count: number | null;
  /** The highest number. For a resource, only of the exercises without a section. */
  lastNumber: number | null;
};

export type ResourceLength = {
  unit: LengthUnit;
  total: number;
};

export type StemResource = {
  _id: string;
  kind: ResourceKind;
  title: string;
  authors: Array<string>;
  link: string | null;
  image: string | null;
  length: ResourceLength | null;
  /** The code of the language that its time also counts for. */
  language: string | null;
  topics: Array<string>;
  /** The topics of the resource and its sections, and all topics above. */
  allTopics: Array<string>;
  level: Rating;
  status: ResourceStatus;
  minutes: number;
  logs: number;
  exercises: ExerciseCounts;
  /** The XP of its exercises at each level from 1 to 5, for a preview of another level. */
  xpAtLevels: Array<number>;
  /** Each try gives its XP times this, from the level. */
  xpMultiplier: number;
  lastLogAt: string | null;
  /** The sections of the newest log. A deleted section can still be here. */
  lastSections: Array<string> | null;
  createdAt: string;
  updatedAt: string;
};

export type StemSection = {
  _id: string;
  resourceId: string;
  parent: string | null;
  name: string;
  order: number;
  topics: Array<string>;
  pages: Pages | null;
  /** The count that the user set. */
  exerciseCount: number | null;
  /** The numbers of the exercises of a topic, when the section has more than one. */
  ranges: Record<string, Pages>;
  status: SectionStatus;
  minutes: number;
  exercises: ExerciseCounts;
};

/** The topics that the names suggest for a section, with the ones that it keeps. */
export type SectionMatch = {
  section: string;
  topics: Array<string>;
};

/** A resource with its sections in book order: each chapter, then its sections. */
export type StemResourceDetail = {
  sections: Array<StemSection>;
  _id: string;
  kind: ResourceKind;
  title: string;
  authors: Array<string>;
  link: string | null;
  image: string | null;
  length: ResourceLength | null;
  /** The code of the language that its time also counts for. */
  language: string | null;
  topics: Array<string>;
  /** The topics of the resource and its sections, and all topics above. */
  allTopics: Array<string>;
  level: Rating;
  status: ResourceStatus;
  minutes: number;
  logs: number;
  exercises: ExerciseCounts;
  /** The XP of its exercises at each level from 1 to 5, for a preview of another level. */
  xpAtLevels: Array<number>;
  /** Each try gives its XP times this, from the level. */
  xpMultiplier: number;
  lastLogAt: string | null;
  /** The sections of the newest log. A deleted section can still be here. */
  lastSections: Array<string> | null;
  createdAt: string;
  updatedAt: string;
};

/** The answer to a new section: its resource, and the ID of the section. */
export type AddedSection = {
  sectionId: string;
  sections: Array<StemSection>;
  _id: string;
  kind: ResourceKind;
  title: string;
  authors: Array<string>;
  link: string | null;
  image: string | null;
  length: ResourceLength | null;
  /** The code of the language that its time also counts for. */
  language: string | null;
  topics: Array<string>;
  /** The topics of the resource and its sections, and all topics above. */
  allTopics: Array<string>;
  level: Rating;
  status: ResourceStatus;
  minutes: number;
  logs: number;
  exercises: ExerciseCounts;
  /** The XP of its exercises at each level from 1 to 5, for a preview of another level. */
  xpAtLevels: Array<number>;
  /** Each try gives its XP times this, from the level. */
  xpMultiplier: number;
  lastLogAt: string | null;
  /** The sections of the newest log. A deleted section can still be here. */
  lastSections: Array<string> | null;
  createdAt: string;
  updatedAt: string;
};

export type SectionName = {
  _id: string;
  name: string;
};

export type TopicResource = {
  resource: StemResource;
  /** The resource itself has the topic, not only some of its sections. */
  whole: boolean;
  /** The sections that have the topic, in book order. */
  sections: Array<SectionName>;
};

/** A topic with the resources that have it, or a topic below it. */
export type StemTopicDetail = {
  resources: Array<TopicResource>;
  _id: string;
  name: string;
  parents: Array<string>;
  color: string | null;
  order: number;
  archived: boolean;
  /** 1 for a subject, 2 for a field, 3 for a topic. */
  level: number;
  /** The numbers count the topics below it too, and each log and exercise once. */
  minutes: number;
  logs: number;
  exercises: TriedCounts;
};

export type StemPhoto = {
  _id: string;
  kind: PhotoKind;
  url: string;
};

export type ExerciseFields = {
  where: ExercisePlace;
  resourceTitle: string | null;
  sectionName: string | null;
  topics: Array<string>;
  /** Null without a rating. The exercise then counts like 3. */
  difficulty: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares: Record<string, number> | null;
  unsure: boolean;
  retired: boolean;
  note: string;
  /** What the problem says. Empty when the user did not write it. */
  problem: string;
  /** The photos, oldest first. */
  photos: Array<StemPhoto>;
  /** Only a formula card has an answer. Its question is the text of `where`. */
  answer: string | null;
};

export type StemExercise = {
  _id: string;
  tries: number;
  firstResult: AttemptResult;
  lastResult: AttemptResult;
  lastDate: string;
  wrongTries: number;
  /** Why the wrong tries went wrong, the newest reason first. Each reason shows once. */
  causes: Array<WrongCause>;
  /** The day of the next review, such as `2026-12-31`. Null when the exercise is not in the reviews. */
  dueOn: string | null;
  where: ExercisePlace;
  resourceTitle: string | null;
  sectionName: string | null;
  topics: Array<string>;
  /** Null without a rating. The exercise then counts like 3. */
  difficulty: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares: Record<string, number> | null;
  unsure: boolean;
  retired: boolean;
  note: string;
  /** What the problem says. Empty when the user did not write it. */
  problem: string;
  /** The photos, oldest first. */
  photos: Array<StemPhoto>;
  /** Only a formula card has an answer. Its question is the text of `where`. */
  answer: string | null;
};

export type StemCard = {
  _id: string;
  question: string;
  answer: string;
  topics: Array<string>;
  retired: boolean;
  tries: number;
  /** Null for a card without a try. */
  lastResult: AttemptResult | null;
  /** The day of the next review. Null for a retired card. */
  dueOn: string | null;
};

/**
 * A number of a section, or a formula card, that the user did not try yet. A number has the ID that its
 * first try gives it.
 */
export type UntriedExercise = {
  _id: string;
  tries: 0;
  where: ExercisePlace;
  resourceTitle: string | null;
  sectionName: string | null;
  topics: Array<string>;
  /** Null without a rating. The exercise then counts like 3. */
  difficulty: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares: Record<string, number> | null;
  unsure: boolean;
  retired: boolean;
  note: string;
  /** What the problem says. Empty when the user did not write it. */
  problem: string;
  /** The photos, oldest first. */
  photos: Array<StemPhoto>;
  /** Only a formula card has an answer. Its question is the text of `where`. */
  answer: string | null;
};

export type PracticeExercise = StemExercise | UntriedExercise;

/** The exercises of a new practice, with the number of all that it can choose from. */
export type PracticeList = {
  tried: number;
  untried: number;
  exercises: Array<PracticeExercise>;
};

export type StemAttempt = {
  _id: string;
  exerciseId: string;
  logId: string | null;
  date: string;
  /** The row in the log. */
  order: number;
  result: AttemptResult;
  origin: AttemptOrigin;
  source: AttemptSource;
  seconds: number | null;
  /** Why a wrong try went wrong. Null for a right one, and when the user did not say it. */
  cause: WrongCause | null;
  xp: number;
};

/** An exercise with its attempts, oldest first. */
export type StemExerciseDetail = {
  attempts: Array<StemAttempt>;
  _id: string;
  tries: number;
  firstResult: AttemptResult;
  lastResult: AttemptResult;
  lastDate: string;
  wrongTries: number;
  /** Why the wrong tries went wrong, the newest reason first. Each reason shows once. */
  causes: Array<WrongCause>;
  /** The day of the next review, such as `2026-12-31`. Null when the exercise is not in the reviews. */
  dueOn: string | null;
  where: ExercisePlace;
  resourceTitle: string | null;
  sectionName: string | null;
  topics: Array<string>;
  /** Null without a rating. The exercise then counts like 3. */
  difficulty: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares: Record<string, number> | null;
  unsure: boolean;
  retired: boolean;
  note: string;
  /** What the problem says. Empty when the user did not write it. */
  problem: string;
  /** The photos, oldest first. */
  photos: Array<StemPhoto>;
  /** Only a formula card has an answer. Its question is the text of `where`. */
  answer: string | null;
};

/** The answer to a new attempt: its exercise, and the ID of the attempt for an undo. */
export type AddedAttempt = {
  attemptId: string;
  attempts: Array<StemAttempt>;
  _id: string;
  tries: number;
  firstResult: AttemptResult;
  lastResult: AttemptResult;
  lastDate: string;
  wrongTries: number;
  /** Why the wrong tries went wrong, the newest reason first. Each reason shows once. */
  causes: Array<WrongCause>;
  /** The day of the next review, such as `2026-12-31`. Null when the exercise is not in the reviews. */
  dueOn: string | null;
  where: ExercisePlace;
  resourceTitle: string | null;
  sectionName: string | null;
  topics: Array<string>;
  /** Null without a rating. The exercise then counts like 3. */
  difficulty: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares: Record<string, number> | null;
  unsure: boolean;
  retired: boolean;
  note: string;
  /** What the problem says. Empty when the user did not write it. */
  problem: string;
  /** The photos, oldest first. */
  photos: Array<StemPhoto>;
  /** Only a formula card has an answer. Its question is the text of `where`. */
  answer: string | null;
};

/** A day with the number of its reviews. */
export type DueDay = {
  day: string;
  count: number;
};

/** The reviews of today and of the days that the request asks for. */
export type StemReviews = {
  today: string;
  /** The resource with the most overdue exercise comes first, in the order of the book. */
  exercises: Array<StemExercise>;
  /** The formula cards without a try. All of them are due. */
  newCards: Array<UntriedExercise>;
  /** The first day after today that has reviews. */
  next: DueDay | null;
  /** All exercises that come back, also later. */
  inReviews: number;
};

export type StemSettings = {
  /** The chance to solve an exercise on the day when it comes back, from 0.8 to 0.95. */
  desiredRetention: number;
};

/** The row of an attempt in a log, with the exercise as it is now. */
export type StemLogRow = {
  attemptId: string;
  exerciseId: string;
  result: AttemptResult;
  source: AttemptSource;
  seconds: number | null;
  /** Why a wrong try went wrong. Null for a right one, and when the user did not say it. */
  cause: WrongCause | null;
  xp: number;
  where: ExercisePlace;
  resourceTitle: string | null;
  sectionName: string | null;
  topics: Array<string>;
  /** Null without a rating. The exercise then counts like 3. */
  difficulty: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares: Record<string, number> | null;
  unsure: boolean;
  retired: boolean;
  note: string;
  /** What the problem says. Empty when the user did not write it. */
  problem: string;
  /** The photos, oldest first. */
  photos: Array<StemPhoto>;
  /** Only a formula card has an answer. Its question is the text of `where`. */
  answer: string | null;
};

export type LogResource = {
  _id: string;
  title: string;
  kind: ResourceKind;
  image: string | null;
  /** A deleted resource has no page. */
  deleted: boolean;
};

export type StemLog = {
  _id: string;
  date: string;
  /** The real moments of the study. Only a log of the problem timer has them. */
  startedAt: string | null;
  endedAt: string | null;
  /** The user chose only the day, so the time in `date` is not real. */
  dayOnly: boolean;
  resourceId: string | null;
  sections: Array<string>;
  topics: Array<string>;
  minutes: number | null;
  pages: Pages | null;
  pageCount: number | null;
  units: number;
  note: string;
  createdAt: string;
  updatedAt: string;
  /** The topics of the log, its sections, its resource, and its exercises, and all topics above. */
  allTopics: Array<string>;
  resource: LogResource | null;
  sectionNames: Array<string>;
  exercises: Array<StemLogRow>;
  /** The XP of its exercises. */
  xp: number;
};

/** A page of logs, with the number of all logs that match. */
export type StemLogPage = {
  logs: Array<StemLog>;
  total: number;
};

export type StatsTotals = {
  /** The time of the logs and of the reviews without a log. */
  minutes: number;
  logs: number;
  /** The first tries. */
  exercises: number;
  right: number;
  /** All tries of the logs that have a time. */
  exercisesPerHour: number | null;
  /** All later tries, on the review screen or in a log. */
  reviews: number;
  reviewsRight: number;
  xp: number;
};

export type StatsDay = {
  day: string;
  minutes: number;
  /** The time of each subject. A log on two subjects gives a half to each. */
  subjects: Record<string, number>;
  /** The XP of each subject, which splits as in `xp.rs`. */
  subjectXp: Record<string, number>;
  exercises: number;
  right: number;
  reviews: number;
  reviewsRight: number;
};

export type TopicStats = {
  _id: string;
  minutes: number;
  exercises: number;
  right: number;
  reviews: number;
  xp: number;
};

export type ResourceStats = {
  _id: string;
  title: string;
  minutes: number;
  pages: number;
  pagesPerHour: number | null;
  exercises: number;
  right: number;
  xp: number;
  sectionsDone: number;
  sections: number;
};

export type WeakSection = {
  _id: string;
  name: string;
  resourceId: string;
  resourceTitle: string;
  exercises: number;
  right: number;
};

/** The wrong tries of a period that went wrong for one reason. */
export type CauseStats = {
  cause: WrongCause | null;
  wrong: number;
  /** The time of these tries. A try without a time gives nothing. */
  minutes: number;
};

/** The tries in one hour of the day, from 0 to 23. */
export type HourStats = {
  hour: number;
  /** The first tries. */
  exercises: number;
  right: number;
  /** All later tries. */
  reviews: number;
  reviewsRight: number;
};

export type HardExercise = {
  /** The wrong tries of the period. */
  wrong: number;
  exercise: StemExercise;
};

export type NeglectedTopic = {
  _id: string;
  lastDay: string;
};

/** The study of a period. The routes for topics, resources, and exercises have their names. */
export type StemStats = {
  today: string;
  totals: StatsTotals;
  /** Only the days with study, oldest first. */
  days: Array<StatsDay>;
  /** The reviews of the next 30 days. Today has the overdue ones too. */
  due: Array<DueDay>;
  topics: Array<TopicStats>;
  /** The resource with the most time comes first. */
  resources: Array<ResourceStats>;
  weakSections: Array<WeakSection>;
  hardest: Array<HardExercise>;
  /** The most frequent one comes first. Null, for the tries without a cause, comes last. */
  causes: Array<CauseStats>;
  /** The topics without study in the last 30 days, in no matter which period. */
  neglected: Array<NeglectedTopic>;
};

export type UpdatedLogs = {
  updatedCount: number;
};

export type DeletedLogs = {
  deletedCount: number;
};

/** A log that the user deleted on this computer, and that can come back. */
export type DeletedLogView = {
  _id: string;
  deletedAt: string;
  date: string;
  /** The title of the resource. */
  resource: string | null;
  /** The names of the topics. */
  topics: Array<string>;
  minutes: number | null;
  tries: number;
  note: string;
};

export type RestoredLogs = {
  restoredCount: number;
};

export type BackupTry = {
  where: ExercisePlace;
  sectionName: string | null;
  result: AttemptResult;
  seconds: number | null;
  cause: WrongCause | null;
};

/** One version of a log, with names in place of IDs, because each version can have its own names. */
export type BackupLog = {
  date: string;
  dayOnly: boolean;
  resource: string | null;
  sections: Array<string>;
  topics: Array<string>;
  minutes: number | null;
  pages: Pages | null;
  pageCount: number | null;
  units: number;
  note: string;
  tries: Array<BackupTry>;
};

/** A log of a backup that the app does not have, or has with other values. */
export type BackupLogView = {
  _id: string;
  backup: BackupLog;
  /** Null when the app does not have the log. */
  now: BackupLog | null;
};

/** The fields of a topic. A new topic needs `name`. */
export type TopicChange = {
  name?: string;
  parents?: Array<string>;
  color?: string | null;
  order?: number;
  archived?: boolean;
};

/** A change of a skill. `needs` is the whole list of its direct needs. */
export type SkillChange = {
  needs?: Array<string>;
  /** True also marks all skills below it. */
  known?: boolean;
};

/** The fields of a resource. A new resource needs `kind`, `title`, and `level`. */
export type ResourceChange = {
  kind?: ResourceKind;
  title?: string;
  authors?: Array<string>;
  link?: string | null;
  image?: string | null;
  length?: ResourceLength | null;
  /** The code of the language that its time also counts for. */
  language?: string | null;
  topics?: Array<string>;
  level?: Rating;
  status?: ResourceStatus;
};

/** The fields of a section. A new section needs `name`. */
export type SectionChange = {
  name?: string;
  parent?: string | null;
  topics?: Array<string>;
  pages?: Pages | null;
  exerciseCount?: number | null;
  /** The first and the last exercise of topics that the section has. */
  ranges?: Record<string, Pages>;
  status?: SectionStatus;
};

/**
 * Where an exercise is: a number in a section or a resource, or a text. Without `resourceId`, the
 * number belongs to the resource of the log.
 */
export type PlaceInput = {
  resourceId?: string | null;
  sectionId?: string | null;
  number?: number | null;
  text?: string | null;
};

/** The fields of an exercise that keep their value when they are missing. */
export type ExerciseInput = {
  where?: PlaceInput;
  topics?: Array<string>;
  /** Null takes the rating away. */
  difficulty?: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares?: Record<string, number> | null;
  unsure?: boolean;
  retired?: boolean;
  note?: string;
  /** What the problem says. */
  problem?: string;
};

/** A change of an exercise. `join` gives the attempts to the exercise that has the new number. */
export type ExerciseChange = {
  join?: boolean;
  where?: PlaceInput;
  topics?: Array<string>;
  /** Null takes the rating away. */
  difficulty?: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares?: Record<string, number> | null;
  unsure?: boolean;
  retired?: boolean;
  note?: string;
  /** What the problem says. */
  problem?: string;
};

/**
 * A row of a log. A new exercise needs `topics` and `result`. A row with `attemptId`
 * changes that attempt, and a row without it is a new one.
 */
export type LogRowInput = {
  attemptId?: string;
  exerciseId?: string;
  result?: AttemptResult;
  seconds?: number | null;
  /** Only a wrong try keeps it. */
  cause?: WrongCause | null;
  where?: PlaceInput;
  topics?: Array<string>;
  /** Null takes the rating away. */
  difficulty?: Rating | null;
  /** The weight of each subject. Null means even parts. */
  shares?: Record<string, number> | null;
  unsure?: boolean;
  retired?: boolean;
  note?: string;
  /** What the problem says. */
  problem?: string;
};

/** The fields of a log. `exercises` is the whole list, so an attempt that no row names goes. */
export type LogChange = {
  date?: string;
  /** The real moments of the study. A new date removes them. */
  startedAt?: string | null;
  endedAt?: string | null;
  /** The user chose only the day, so the time in `date` is not real. */
  dayOnly?: boolean;
  resourceId?: string | null;
  sections?: Array<string>;
  /**
   * The sections of the log that are done. The other ones are in progress. Without this list, only a
   * new section of the log that is not started changes: it is in progress then.
   */
  doneSections?: Array<string>;
  topics?: Array<string>;
  minutes?: number | null;
  pages?: Pages | null;
  pageCount?: number | null;
  units?: number;
  note?: string;
  exercises?: Array<LogRowInput>;
};

/** A change of many logs. `addTopics` keeps the topics that a log has. */
export type LogsChange = {
  date?: string;
  /** Belongs to `date`. */
  dayOnly?: boolean;
  addTopics?: Array<string>;
};

/** The fields of a formula card. A new card needs `question`, `answer`, and `topics`. */
export type CardChange = {
  question?: string;
  answer?: string;
  topics?: Array<string>;
  retired?: boolean;
};

/** An answer on the review screen. Without `date`, it is now. */
export type NewAttempt = {
  result: AttemptResult;
  seconds?: number | null;
  /** Only a wrong try keeps it. */
  cause?: WrongCause | null;
  date?: string;
};

/** The first try of a number of a section, from a practice. */
export type FirstAttempt = {
  where: PlaceInput;
  result: AttemptResult;
  seconds?: number | null;
  /** Only a wrong try keeps it. */
  cause?: WrongCause | null;
  date?: string;
};

export type AttemptChange = {
  result?: AttemptResult;
  seconds?: number | null;
  /** Only a wrong try keeps it. */
  cause?: WrongCause | null;
};

export type SettingsChange = {
  desiredRetention?: number;
};

export type InsightMonth = {
  /** Such as `2026-12`. */
  month: string;
  /** The first tries. */
  exercises: number;
  right: number;
  /** All later tries. */
  reviews: number;
  reviewsRight: number;
  /** All tries of the logs that have a time. */
  exercisesPerHour: number | null;
};

export type WrappedDay = {
  day: string;
  minutes: number;
};

export type WrappedMonth = {
  minutes: number;
  /** The time of each subject. A log on two subjects gives a half to each. */
  subjects: Record<string, number>;
};

export type WrappedLevel = {
  start: number;
  end: number;
};

export type WrappedFinished = {
  _id: string;
  title: string;
};

/** The STEM study of one year or one month. */
export type StemWrapped = {
  year: number;
  /** The years since the first study, newest first. */
  availableYears: Array<number>;
  /** From 1 to 12. Null for a whole year. */
  month: number | null;
  daysInPeriod: number;
  totals: StatsTotals;
  /** The time of the period before. Null when it had no study. */
  previousMinutes: number | null;
  daysActive: number;
  monthsActive: number;
  longestStreak: number;
  mostActiveDay: WrappedDay | null;
  /** The levels of STEM before the first day and after the last day. */
  level: WrappedLevel;
  /** The twelve months. The summary of a month has time only in that month. */
  monthly: Array<WrappedMonth>;
  /** The days of the month. A whole year has none. */
  daily: Array<WrappedMonth>;
  /** The fields with the most time. */
  topics: Array<TopicStats>;
  resources: Array<ResourceStats>;
  hardest: HardExercise | null;
  sectionsDone: number;
  /** The resources that the user finished, in this order. */
  finished: Array<WrappedFinished>;
};

/** The dates of a goal, and the pace that the user needs. All days include the last one. */
export type GoalDates = {
  start: string;
  end: string;
  hasStarted: boolean;
  /** The days from today, or from the first day when that is later. 0 after the last day. */
  daysLeft: number;
  /** What each of these days needs, computed at the start of today, so study of today does not change it. */
  perDay: number;
  today: number;
  /** Whether the progress has the even part of the days before today. */
  isOnTrack: boolean;
};

/** A goal with its progress of today, of this week, or of its dates. */
export type StemGoal = {
  _id: string;
  metric: GoalMetric;
  /** Null counts all STEM study, or only the resource when the goal has one. */
  topic: string | null;
  resource: string | null;
  resourceTitle: string | null;
  /** Null for a daily or a weekly goal. */
  dates: GoalDates | null;
  period: GoalPeriod;
  target: number;
  progress: number;
};

/** The fields of a goal. A new goal needs `metric`, `period`, and `target`. */
export type GoalChange = {
  metric?: GoalMetric;
  period?: GoalPeriod;
  topic?: string | null;
  /** Only for a goal with a date. The goal has no topic then. */
  resource?: string | null;
  /** The first and the last day, such as `2027-03-01`. */
  start?: string | null;
  end?: string | null;
  target?: number;
};
