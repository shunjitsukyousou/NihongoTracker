import { ILog } from '../types';

interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export const validateLogData = (
  logData: {
    type: ILog['type'] | null;
    mediaName: string;
    watchedEpisodes: number;
    hours: number;
    minutes: number;
    readChars: number;
    readPages: number;
  },
  touched: Record<string, boolean> = {},
  /** A measured time can be longer than a day. */
  measuredMinutes = 0
): ValidationResult => {
  const errors: Record<string, string> = {};
  const maxMinutes = Math.max(1440, measuredMinutes);

  if (touched.type && !logData.type) {
    errors.type = 'Please select a log type';
  }

  if (touched.mediaName) {
    if (!logData.mediaName.trim()) {
      errors.mediaName = 'Please enter a title or description';
    } else if (logData.mediaName.length > 200) {
      errors.mediaName = 'Title must be less than 200 characters';
    }
  }

  if (
    logData.type === 'tv show' &&
    touched.episodes &&
    logData.watchedEpisodes <= 0 &&
    logData.hours * 60 + logData.minutes <= 0
  ) {
    errors.episodes = 'Please enter the episodes watched or the time spent';
  }

  if (logData.type === 'anime' && touched.episodes) {
    if (logData.watchedEpisodes <= 0) {
      errors.episodes = 'Please enter the number of episodes watched (must be greater than 0)';
    } else if (logData.watchedEpisodes > 1000) {
      errors.episodes = 'Episode count seems unreasonably high (max: 1000)';
    }
  }

  // Movie validation - require time input
  if (logData.type === 'movie' && touched.time) {
    const totalMinutes = logData.hours * 60 + logData.minutes;
    if (totalMinutes <= 0) {
      errors.time = 'Please enter the movie duration (must be greater than 0)';
    } else if (totalMinutes > maxMinutes) {
      errors.time = 'Movie duration seems unreasonably high (max: 1000 minutes)';
    }
  }

  const totalMinutes = logData.hours * 60 + logData.minutes;

  if (
    (touched.hours || touched.minutes) &&
    ['video', 'movie', 'audio', 'anki', 'quiz', 'other', 'game'].includes(logData.type || '')
  ) {
    if (totalMinutes <= 0 && logData.type !== 'game') {
      errors.time = 'Please enter the time spent (must be greater than 0)';
    } else if (totalMinutes > maxMinutes) {
      errors.time = 'Time seems unreasonably high (max: 24 hours)';
    }
  }

  if (
    (touched.hours || touched.minutes) &&
    ['video', 'audio', 'anki', 'quiz'].includes(logData.type || '') &&
    totalMinutes <= 0
  ) {
    errors.time = 'Please enter the time spent (must be greater than 0)';
  }

  if (logData.type === 'vn' || logData.type === 'game') {
    if (
      (touched.chars || touched.hours || touched.minutes) &&
      logData.readChars <= 0 &&
      totalMinutes <= 0
    ) {
      errors.activity = 'Please enter either characters read or time spent';
    }
  }

  if (['manga', 'reading', 'light-novel', 'book'].includes(logData.type || '')) {
    if (
      (touched.pages || touched.chars || touched.hours || touched.minutes) &&
      logData.readPages <= 0 &&
      logData.readChars <= 0 &&
      totalMinutes <= 0
    ) {
      errors.activity = 'Please enter pages read, characters read, or time spent';
    }
  }

  if (touched.chars && logData.readChars > 1000000) {
    errors.chars = 'Character count seems unreasonably high (max: 1,000,000)';
  }

  if (touched.pages && logData.readPages > 10000) {
    errors.pages = 'Page count seems unreasonably high (max: 10,000)';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateUpdateLogData = (logData: {
  /** The title of the log, or its description when it has no title. */
  name: string;
  type: ILog['type'];
  hours: number;
  minutes: number;
  episodes: number;
  volume: number;
  chars: number;
  pages: number;
}): ValidationResult => {
  const errors: Record<string, string> = {};

  if (!logData.name.trim()) {
    errors.description = 'Description is required';
  }

  if (logData.hours > 24) {
    errors.hours = 'Hours cannot exceed 24';
  }

  if (logData.minutes > 59) {
    errors.minutes = 'Minutes cannot exceed 59';
  }

  const totalMinutes = logData.hours * 60 + logData.minutes;
  if (totalMinutes > 1440) {
    errors.time = 'Total time cannot exceed 24 hours';
  }

  if (logData.type === 'anime' && logData.episodes > 1000) {
    errors.episodes = 'Episode count seems unreasonably high (max: 1000)';
  }

  if (logData.chars > 1000000) {
    errors.chars = 'Character count seems unreasonably high (max: 1,000,000)';
  }

  if (logData.pages > 10000) {
    errors.pages = 'Page count seems unreasonably high (max: 10,000)';
  }

  if (logData.volume > 10000) {
    errors.volume = 'Volume number seems unreasonably high (max: 10,000)';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};
