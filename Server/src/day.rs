//! A user's day starts at `dayStartHour` in the user's time zone, not always at midnight.
use chrono::{DateTime, Duration, NaiveDate, NaiveDateTime, TimeZone, Utc};
use chrono_tz::Tz;

pub const MAX_DAY_START_HOUR: i64 = 12;

#[derive(Clone, Copy, Debug)]
pub struct DayRule {
    pub tz: Tz,
    pub start_hour: i64,
}

impl DayRule {
    pub fn new(tz: &str, start_hour: i64) -> Self {
        Self {
            tz: tz.parse().unwrap_or(Tz::UTC),
            start_hour: start_hour.clamp(0, MAX_DAY_START_HOUR),
        }
    }

    /// The user's day of an instant. Activity before the start hour counts toward the previous day.
    pub fn day_of(&self, date: DateTime<Utc>) -> NaiveDate {
        (date - Duration::hours(self.start_hour)).with_timezone(&self.tz).date_naive()
    }

    /// The instant at which a day starts. A clock change can make the local time ambiguous, so
    /// this takes the offset at the same wall time in UTC, as the TypeScript server does.
    pub fn start_of(&self, day: NaiveDate) -> DateTime<Utc> {
        let wall: NaiveDateTime = day.and_hms_opt(self.start_hour as u32, 0, 0).expect("valid hour");
        let guess = Utc.from_utc_datetime(&wall);
        let shown = guess.with_timezone(&self.tz).naive_local();
        guess - (shown - wall)
    }
}

/// Streak lengths from sorted, unique days. Returns the current and the longest streak.
pub fn streaks(days: &[NaiveDate], today: NaiveDate) -> (i64, i64) {
    let mut current = 0;
    let mut longest = 0;
    let mut previous: Option<NaiveDate> = None;
    for &day in days.iter().filter(|day| **day <= today) {
        current = match previous {
            Some(last) if (day - last).num_days() == 1 => current + 1,
            _ => 1,
        };
        longest = longest.max(current);
        previous = Some(day);
    }
    // The streak continues until the end of the day after the last log.
    match previous {
        Some(last) if (today - last).num_days() <= 1 => (current, longest),
        _ => (0, longest),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(text: &str) -> NaiveDate {
        text.parse().unwrap()
    }

    #[test]
    fn counts_streaks() {
        let days = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-05", "2026-01-06"].map(day);
        assert_eq!(streaks(&days, day("2026-01-06")), (2, 3));
        assert_eq!(streaks(&days, day("2026-01-07")), (2, 3), "yesterday keeps the streak");
        assert_eq!(streaks(&days, day("2026-01-08")), (0, 3), "a missed day ends it");
        assert_eq!(streaks(&days, day("2026-01-03")), (3, 3), "future days do not count");
        assert_eq!(streaks(&[], day("2026-01-03")), (0, 0));
    }
}
