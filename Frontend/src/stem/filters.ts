import { weekRange, type DayRule } from './studyDays';

/** The size of a page in the log lists. */
export const LOG_PAGE = 20;

/** The newest logs on the STEM home. */
export const RECENT_LOGS = { limit: 5 };

/** All logs of this week. */
export const weekFilter = (rule: DayRule) => ({ ...weekRange(new Date(), rule), limit: 500 });
