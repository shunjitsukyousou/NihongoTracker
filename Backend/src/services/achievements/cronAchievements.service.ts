/**
 * Run periodic checks for achievements that are not tied to a log.
 * The daily job runs at 00:30 UTC.
 * The weekly job runs at 01:00 UTC on Sunday.
 * Date checks use each user's timezone.
 */

import { CronJob } from 'cron';
import { Types } from 'mongoose';
import User from '../../models/user.model.js';
import Log from '../../models/log.model.js';
import Achievement from '../../models/achievement.model.js';
import UserAchievement from '../../models/userAchievement.model.js';
import { getUserDayKey, getUTCDateFromDayKey } from '../streaks.js';
import { isValidTimezone } from '../../constants/timezone.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** A user's timezone, or UTC when unset/invalid (Mongo rejects unknown zones). */
function resolveTimezone(timezone?: string): string {
  return timezone && isValidTimezone(timezone) ? timezone : 'UTC';
}

/** Shift a 'YYYY-MM-DD' key by n days (day keys are anchored at UTC midnight). */
function shiftDayKey(dayKey: string, days: number): string {
  const d = getUTCDateFromDayKey(dayKey);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Weekday of a day key, 0=Sun … 6=Sat. */
function dayKeyWeekday(dayKey: string): number {
  return getUTCDateFromDayKey(dayKey).getUTCDay();
}

/**
 * Distinct day keys (in the user's timezone) the user logged on, within a UTC
 * range. The range is padded by a day on each side by callers so logs that fall
 * into the target local days from a neighbouring UTC day are not missed.
 */
async function getLoggedDayKeys(
  userId: Types.ObjectId,
  timezone: string,
  start: Date,
  end: Date
): Promise<Set<string>> {
  const rows = await Log.aggregate<{ _id: string }>([
    {
      $match: {
        user: userId,
        date: { $gte: start, $lt: end },
        unknownDate: { $ne: true },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone } },
      },
    },
  ]);
  return new Set(rows.map((r) => r._id));
}

/** Widen a day-key range into the UTC instants that can possibly contain it. */
function paddedUtcRange(startKey: string, endKey: string): [Date, Date] {
  const start = getUTCDateFromDayKey(shiftDayKey(startKey, -1));
  const end = getUTCDateFromDayKey(shiftDayKey(endKey, 2));
  return [start, end];
}

/** Grant an achievement if not already owned. Returns true if newly granted. */
async function grantIfUnowned(
  userId: Types.ObjectId,
  achievementKey: string,
  progress = 0
): Promise<boolean> {
  const achievement = await Achievement.findOne({
    key: achievementKey,
    isActive: true,
  })
    .select('_id')
    .lean();
  if (!achievement) return false;

  const result = await UserAchievement.findOneAndUpdate(
    { user: userId, achievement: achievement._id },
    {
      $setOnInsert: {
        user: userId,
        achievement: achievement._id,
        unlockedAt: new Date(),
        progress,
        notified: false,
      },
    },
    { upsert: true, new: false }
  );

  // If result is null the document was upserted (newly created)
  return result === null;
}

interface CronUser {
  _id: Types.ObjectId;
  createdAt: Date;
  timezone: string;
}

/** Return all users with the fields the checks need. */
async function getActiveUsers(): Promise<CronUser[]> {
  const users = await User.find({})
    .select('_id createdAt settings.timezone')
    .lean();

  return users.map((u) => ({
    _id: u._id as Types.ObjectId,
    createdAt: u.createdAt as Date,
    timezone: resolveTimezone(u.settings?.timezone),
  }));
}

/** Days in a given UTC month (1-indexed). */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// ─── Individual Checkers ─────────────────────────────────────────────────────

/**
 * FULL IMMERSION
 * Check whether the user has logged on every day of the LAST calendar month,
 * as that month is experienced in the user's timezone.
 */
async function checkFullImmersionMonth(
  userId: Types.ObjectId,
  year: number,
  month: number, // 1-indexed
  timezone: string
): Promise<boolean> {
  const total = daysInMonth(year, month);
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;
  const firstKey = `${monthPrefix}01`;
  const lastKey = `${monthPrefix}${String(total).padStart(2, '0')}`;

  const [start, end] = paddedUtcRange(firstKey, lastKey);
  const loggedKeys = await getLoggedDayKeys(userId, timezone, start, end);

  let daysLogged = 0;
  for (const key of loggedKeys) {
    if (key.startsWith(monthPrefix)) daysLogged += 1;
  }

  return daysLogged >= total;
}

/**
 * CLOCKWORK
 * Every day for the last 14 consecutive calendar days (in the user's timezone),
 * user must have logged, and all their logs must cluster within a ±1h local
 * window (same daily habit).
 */
async function checkClockwork14Days(
  userId: Types.ObjectId,
  timezone: string
): Promise<boolean> {
  const todayKey = getUserDayKey(new Date(), timezone);
  const startKey = shiftDayKey(todayKey, -13);
  const [start, end] = paddedUtcRange(startKey, todayKey);

  const dailyHours = await Log.aggregate<{
    _id: string;
    hours: number[];
  }>([
    {
      $match: {
        user: userId,
        date: { $gte: start, $lt: end },
        unknownDate: { $ne: true },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone } },
        hours: { $addToSet: { $hour: { date: '$date', timezone } } },
      },
    },
  ]);

  // Every one of the 14 local days must have a log (the padded query can also
  // return days just outside the window, so check the keys rather than count)
  const byKey = new Map(dailyHours.map((d) => [d._id, d.hours]));
  const windowKeys = Array.from({ length: 14 }, (_, i) =>
    shiftDayKey(startKey, i)
  );
  if (!windowKeys.every((key) => byKey.has(key))) return false;

  // Collect all hours logged across the 14 days
  const allHours = windowKeys.flatMap((key) => byKey.get(key) ?? []);
  const minH = Math.min(...allHours);
  const maxH = Math.max(...allHours);

  // Allow wrap-around (e.g. 23:xx and 00:xx are 1h apart)
  const spread = Math.min(maxH - minH, 24 - (maxH - minH));
  return spread <= 2; // within a 2-hour window across all days
}

/**
 * WEEKEND WARRIOR
 * User must have logged on every Saturday AND Sunday for the last 4 weekends,
 * with weekends resolved against the user's own calendar.
 * Only finished weekends count. The job runs early on Sunday UTC, so for users
 * ahead of UTC the current Sunday has barely started. Counting it would make
 * the check fail for them almost every week.
 * With `includeToday`, a Sunday that already has a log counts as complete. The
 * log hook uses this to grant the achievement as soon as the fourth Sunday is logged.
 */
async function checkWeekendWarrior(
  userId: Types.ObjectId,
  timezone: string,
  includeToday = false
): Promise<boolean> {
  const todayKey = getUserDayKey(new Date(), timezone);

  // Most recent Sunday to count (0=Sun … 6=Sat). Today counts only on request.
  const weekday = dayKeyWeekday(todayKey);
  const daysBack = weekday === 0 && !includeToday ? 7 : weekday;
  const lastSunKey = shiftDayKey(todayKey, -daysBack);
  const lastSatKey = shiftDayKey(lastSunKey, -1);

  // Oldest day we need is the Saturday 3 weeks before that
  const oldestKey = shiftDayKey(lastSatKey, -21);
  const [start, end] = paddedUtcRange(oldestKey, todayKey);
  const loggedSet = await getLoggedDayKeys(userId, timezone, start, end);

  // Walk back through the last 4 weekends (Sat + Sun pairs)
  for (let w = 0; w < 4; w += 1) {
    const satKey = shiftDayKey(lastSatKey, -7 * w);
    const sunKey = shiftDayKey(satKey, 1);
    if (!loggedSet.has(satKey) || !loggedSet.has(sunKey)) return false;
  }

  return true;
}

/**
 * Grant Weekend Warrior right after a log, without waiting for the weekly job.
 * Only a log on a Sunday can complete the fourth weekend, so other days return early.
 * Returns true when the achievement was newly granted.
 */
export async function grantWeekendWarriorOnLog(
  userId: Types.ObjectId
): Promise<boolean> {
  const user = await User.findById(userId).select('settings.timezone').lean();
  const rawTimezone = user?.settings?.timezone;
  const timezone =
    rawTimezone && isValidTimezone(rawTimezone) ? rawTimezone : 'UTC';

  if (dayKeyWeekday(getUserDayKey(new Date(), timezone)) !== 0) return false;
  if (!(await checkWeekendWarrior(userId, timezone, true))) return false;
  return grantIfUnowned(userId, 'weekend_warrior');
}

/** How many weeks of history the Monday check scans. */
const MONDAY_LOOKBACK_WEEKS = 16;

/**
 * MONDAY MOTIVATION
 * 10 consecutive Mondays with at least one log each, Mondays being the user's
 * local Mondays.
 *
 * The lookback is deliberately longer than the 10 weeks required: this job runs
 * at 01:00 UTC on a Monday, so the current Monday is almost never logged yet. A
 * A 10-week window would demand a log on the current Monday, which has barely
 * started. Scan further back for any run of 10 consecutive Mondays.
 */
async function checkMondayMotivation(
  userId: Types.ObjectId,
  timezone: string
): Promise<boolean> {
  const todayKey = getUserDayKey(new Date(), timezone);
  const startKey = shiftDayKey(todayKey, -(MONDAY_LOOKBACK_WEEKS * 7));
  const [start, end] = paddedUtcRange(startKey, todayKey);

  const loggedSet = await getLoggedDayKeys(userId, timezone, start, end);

  const mondayKeys = Array.from(loggedSet)
    .filter((key) => key >= startKey && key <= todayKey)
    .filter((key) => dayKeyWeekday(key) === 1)
    .sort(); // oldest first

  if (mondayKeys.length < 10) return false;

  // Longest run of Mondays exactly 7 days apart
  let run = 1;
  for (let i = 1; i < mondayKeys.length; i += 1) {
    run = shiftDayKey(mondayKeys[i - 1], 7) === mondayKeys[i] ? run + 1 : 1;
    if (run >= 10) return true;
  }
  return false;
}

/**
 * NO DAYS OFF
 * Has the user logged on all three of: Christmas (12-25), New Year (01-01), and account anniversary?
 * We check historically (any year), and the anniversary is the account creation month+day.
 */
async function checkNoDaysOff(
  userId: Types.ObjectId,
  accountCreatedAt: Date,
  timezone: string
): Promise<boolean> {
  const checkDate = async (month: number, day: number) => {
    const doc = await Log.findOne({
      user: userId,
      unknownDate: { $ne: true },
      $expr: {
        $and: [
          { $eq: [{ $month: { date: '$date', timezone } }, month] },
          { $eq: [{ $dayOfMonth: { date: '$date', timezone } }, day] },
        ],
      },
    })
      .select('_id')
      .lean();
    return !!doc;
  };

  const christmasLogged = await checkDate(12, 25);
  const newYearLogged = await checkDate(1, 1);
  // Anniversary is the signup date as the user saw it, not as UTC saw it
  const [, annivMonth, annivDay] = getUserDayKey(accountCreatedAt, timezone)
    .split('-')
    .map(Number);
  const anniversaryLogged = await checkDate(annivMonth, annivDay);

  return christmasLogged && newYearLogged && anniversaryLogged;
}

// ─── Daily Cron ─────────────────────────────────────────────────────────────

export async function runDailyCronAchievements(): Promise<void> {
  try {
    console.log('🏆 [cron:daily] Starting daily achievement checks...');
    const users = await getActiveUsers();
    let granted = 0;

    const now = new Date();

    for (const { _id: userId, createdAt, timezone } of users) {
      try {
        // Which month is "last month" depends on where the user is: the job runs
        // at 00:30 UTC, which is still the previous day/month for some users.
        const [localYear, localMonth, localDay] = getUserDayKey(now, timezone)
          .split('-')
          .map(Number);
        const prevMonth = localMonth === 1 ? 12 : localMonth - 1;
        const prevMonthYear = localMonth === 1 ? localYear - 1 : localYear;
        const isLastDayOfMonth = localDay === daysInMonth(localYear, localMonth);

        // 1. Full Immersion: check previous month (always) and current month if last day
        const monthsToCheck = [{ year: prevMonthYear, month: prevMonth }];
        if (isLastDayOfMonth) {
          monthsToCheck.push({ year: localYear, month: localMonth });
        }
        for (const { year, month } of monthsToCheck) {
          if (await checkFullImmersionMonth(userId, year, month, timezone)) {
            if (await grantIfUnowned(userId, 'full_immersion_month')) {
              granted += 1;
            }
          }
        }

        // 2. Clockwork: check last 14 days
        if (await checkClockwork14Days(userId, timezone)) {
          if (await grantIfUnowned(userId, 'clockwork')) {
            granted += 1;
          }
        }

        // 3. No Days Off
        if (await checkNoDaysOff(userId, createdAt, timezone)) {
          if (await grantIfUnowned(userId, 'no_days_off')) {
            granted += 1;
          }
        }
      } catch (err) {
        console.error(`[cron:daily] Error for user ${userId}:`, err);
      }
    }

    console.log(`🏆 [cron:daily] Done — ${granted} achievements granted.`);
  } catch (err) {
    console.error('[cron:daily] Achievement cron failed:', err);
  }
}

// ─── Weekly Cron ─────────────────────────────────────────────────────────────

export async function runWeeklyCronAchievements(): Promise<void> {
  try {
    console.log('🏆 [cron:weekly] Starting weekly achievement checks...');
    const users = await getActiveUsers();
    let granted = 0;

    for (const { _id: userId, timezone } of users) {
      try {
        // 1. Weekend Warrior
        if (await checkWeekendWarrior(userId, timezone)) {
          if (await grantIfUnowned(userId, 'weekend_warrior')) {
            granted += 1;
          }
        }

        // 2. Monday Motivation
        if (await checkMondayMotivation(userId, timezone)) {
          if (await grantIfUnowned(userId, 'monday_motivation')) {
            granted += 1;
          }
        }
      } catch (err) {
        console.error(`[cron:weekly] Error for user ${userId}:`, err);
      }
    }

    console.log(`🏆 [cron:weekly] Done — ${granted} achievements granted.`);
  } catch (err) {
    console.error('[cron:weekly] Achievement cron failed:', err);
  }
}

// ─── Scheduler Initializer ───────────────────────────────────────────────────

export function initAchievementCronScheduler(): void {
  // Daily at 00:30 UTC
  new CronJob(
    '30 0 * * *',
    () => {
      runDailyCronAchievements().catch((e) =>
        console.error('Daily achievement cron error:', e)
      );
    },
    null,
    true,
    'UTC'
  );

  // Weekly every Sunday at 01:00 UTC.
  new CronJob(
    '0 1 * * 0',
    () => {
      runWeeklyCronAchievements().catch((e) =>
        console.error('Weekly achievement cron error:', e)
      );
    },
    null,
    true,
    'UTC'
  );

  console.log('🏆 Achievement cron jobs scheduled (daily 00:30 UTC, weekly Sun 01:00 UTC)');
}
