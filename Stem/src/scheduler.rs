//! When an exercise comes back. The state of an exercise is not in the database: a scheduler reads
//! all its tries again. So the tries of two computers join, and another scheduler applies to the past.
use chrono::{Days, NaiveDate};
use fsrs::{MemoryState, FSRS, FSRS6_DEFAULT_PARAMETERS};

/// One try of an exercise.
#[derive(Clone, Copy, Debug)]
pub struct Try {
    pub day: NaiveDate,
    pub is_right: bool,
}

pub trait Scheduler {
    /// The number of days after the last try when the chance to solve the exercise again falls to
    /// `retention`. `tries` has at least one try, and the oldest one is first.
    fn interval(&self, tries: &[Try], retention: f64) -> f64;
}

/// FSRS-6 with the parameters of its authors. Right is "good" and wrong is "again".
pub struct Fsrs(FSRS);

impl Default for Fsrs {
    fn default() -> Self {
        Self(FSRS::new(&FSRS6_DEFAULT_PARAMETERS).expect("the parameters of the library are valid"))
    }
}

impl Fsrs {
    /// The memory and the interval after each try.
    fn states(&self, tries: &[Try], retention: f64) -> Vec<(MemoryState, f32)> {
        let mut found = Vec::new();
        let mut memory: Option<MemoryState> = None;
        let Some(mut last) = tries.first().map(|first| first.day) else { return found };
        for Try { day, is_right } in tries {
            let elapsed = u32::try_from((*day - last).num_days()).unwrap_or(0);
            last = *day;
            // The library fails only for values that are not finite.
            let Ok(next) = self.0.next_states(memory, retention as f32, elapsed) else { break };
            let next = if *is_right { next.good } else { next.again };
            memory = Some(next.memory);
            found.push((next.memory, next.interval));
        }
        found
    }

    /// The difficulty of the exercise after each try, from 1 to 10. In FSRS-6 it depends only on the
    /// results, so another day rule or retention changes no XP.
    pub fn difficulties(&self, tries: &[Try]) -> Vec<f64> {
        self.states(tries, 0.9).into_iter().map(|(memory, _)| f64::from(memory.difficulty)).collect()
    }
}

impl Scheduler for Fsrs {
    fn interval(&self, tries: &[Try], retention: f64) -> f64 {
        self.states(tries, retention).last().map_or(0.0, |(_, interval)| f64::from(*interval))
    }
}

/// The day when an exercise comes back. It is never the day of the last try, because the user has
/// just seen the solution.
pub fn due_on(scheduler: &impl Scheduler, tries: &[Try], retention: f64) -> Option<NaiveDate> {
    let last = tries.last()?.day;
    // One hundred years. A larger number has no date.
    let days = scheduler.interval(tries, retention).round().clamp(1.0, 36_500.0);
    last.checked_add_days(Days::new(days as u64))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The days between the tries and the due day after each one. `w` is a wrong try.
    fn due(results: &str, retention: f64) -> Vec<i64> {
        let mut day = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let mut tries = Vec::new();
        let mut found = Vec::new();
        for result in results.chars() {
            tries.push(Try { day, is_right: result == 'r' });
            let next = due_on(&Fsrs::default(), &tries, retention).unwrap();
            found.push((next - day).num_days());
            day = next;
        }
        found
    }

    #[test]
    fn right_tries_move_an_exercise_away_and_a_wrong_one_brings_it_back() {
        let found = due("wrrrwr", 0.9);
        assert_eq!(found[0], 1, "a wrong exercise comes back on the next day");
        assert!(found[1] < found[2] && found[2] < found[3], "{found:?}");
        assert!(found[4] < found[3] && found[5] > found[4], "{found:?}");
    }

    #[test]
    fn a_higher_retention_gives_more_reviews() {
        assert!(due("rrr", 0.95)[2] < due("rrr", 0.9)[2] && due("rrr", 0.9)[2] < due("rrr", 0.8)[2]);
    }

    #[test]
    fn two_tries_on_one_day_come_back_later() {
        let day = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let tries = [Try { day, is_right: false }, Try { day, is_right: true }];
        assert!(due_on(&Fsrs::default(), &tries, 0.9).unwrap() > day);
        assert_eq!(due_on(&Fsrs::default(), &[], 0.9), None);
    }

    #[test]
    fn a_wrong_try_makes_an_exercise_harder() {
        let start = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let of = |results: &str, step: u64| -> Vec<f64> {
            let tries = results.chars().zip(0..);
            let tries: Vec<Try> =
                tries.map(|(result, index)| Try { day: start + Days::new(index * step), is_right: result == 'r' }).collect();
            Fsrs::default().difficulties(&tries).into_iter().map(f64::round).collect()
        };
        assert_eq!(of("wrw", 5), [6.0, 6.0, 9.0]);
        assert_eq!(of("rr", 5), [2.0, 2.0]);
        assert_eq!(of("wrwr", 0), of("wrwr", 40), "the days change nothing");
    }

    #[test]
    fn uses_the_version_that_the_plan_names() {
        assert_eq!(Fsrs::default().0.version(), fsrs::ModelVersion::Fsrs6);
        // The published first intervals of FSRS-6 at 90%: 0.212 days for "again", 2.3065 for "good".
        let day = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let first = |is_right| Fsrs::default().interval(&[Try { day, is_right }], 0.9);
        assert!((first(false) - 0.212).abs() < 0.01 && (first(true) - 2.3065).abs() < 0.01, "{} {}", first(false), first(true));
    }
}
