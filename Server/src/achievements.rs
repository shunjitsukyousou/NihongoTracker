//! The achievements for the language logs and for all quizzes. Nothing is saved: the logs and the reports
//! give what the owner unlocked and when, so a changed or deleted log can move or lock an achievement. The frontend has the names, the
//! descriptions, and the icons by key.
use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{DateTime, Datelike, Duration, NaiveDate, Utc, Weekday};
use serde_json::{json, Value};

use crate::day::DayRule;
use crate::level::level_for_xp;
use crate::log::{category, date_text, Category, Log};
use crate::media::release_year;
use crate::quiz_achievements::{QuizMeasure, QuizPast};
use crate::shared_study::{Entry, Shared};
use crate::stats::minutes;
use crate::status::finished_titles;
use crate::store::Store;
use crate::study_day::Moments;
use crate::user::day_rule;

/// The achievements of the main level and of its XP count STEM too, as the header does.
const LEVEL_COUNTS_STEM: bool = true;
/// A comeback of a few days after one single day is no comeback.
const MIN_COMEBACK: f64 = 14.0;

#[derive(Clone, Copy, PartialEq)]
enum Rarity {
    Common,
    Uncommon,
    Rare,
    Epic,
    Legendary,
    Secret,
}
use Rarity::*;

impl Rarity {
    fn name(self) -> &'static str {
        match self {
            Common => "common",
            Uncommon => "uncommon",
            Rare => "rare",
            Epic => "epic",
            Legendary => "legendary",
            Secret => "secret",
        }
    }

    fn points(self) -> i64 {
        match self {
            Common => 10,
            Uncommon => 25,
            Rare => 50,
            Epic | Secret => 100,
            Legendary => 250,
        }
    }
}

/// What an achievement counts. A repeated count, such as a streak, uses its highest value.
#[derive(Clone, Copy)]
enum Measure {
    Logs,
    Hours,
    /// The hours of some log types.
    HoursOf(&'static [&'static str]),
    AnimeEpisodes,
    Xp,
    Level,
    LevelOf(Category),
    /// The lower one of the reading level and the listening level.
    BothLevels,
    Titles,
    FinishedTitles,
    /// The days between the first log and a later one.
    DaysSinceFirst,
    /// Days in a row with at least these hours.
    DaysInRow(f64),
    /// The first streak after a break, and the first one after a break that beats all earlier ones.
    Comeback,
    NewBestAfterBreak,
    HoursInDay,
    HoursInWeek,
    SessionsInDay,
    /// The different media types in some days.
    TypesIn(i64),
    /// The days with reading and listening.
    DaysWithBoth,
    /// The logs in these hours of the day.
    LogsAt(u32, u32),
    /// A log on this month and day.
    LogOn(u32, u32),
    /// Christmas, New Year's Day, and the day of the first log in a later year.
    Holidays,
    /// The days of one calendar month. A full month always gives 31.
    DaysOfMonth,
    /// Days in a row with a log that starts in the same two hours.
    SameHour,
    WeekendsInRow,
    MondaysInRow,
    /// A visual novel from before this year.
    OldVisualNovel(i64),
    AiringAnime,
    HoursOfSession,
    /// Two sessions that the owner saved within a minute.
    QuickSessions,
    /// An amount from the reports of the quizzes.
    Quiz(QuizMeasure),
    /// Other achievements, and other secret ones.
    Achievements,
    Secrets,
}
use Measure::*;

type Item = (&'static str, f64, Rarity);

/// The category, the measure, and the achievements with their goals, from the lowest goal.
const GROUPS: &[(&str, Measure, &[Item])] = &[
    ("milestone", Logs, &[
        ("first_log", 1.0, Common), ("logs_5", 5.0, Common), ("logs_10", 10.0, Common), ("logs_25", 25.0, Common),
        ("logs_50", 50.0, Uncommon), ("logs_100", 100.0, Uncommon), ("logs_250", 250.0, Uncommon),
        ("logs_500", 500.0, Rare), ("logs_1000", 1000.0, Epic),
    ]),
    ("milestone", Hours, &[
        ("hours_10", 10.0, Common), ("hours_25", 25.0, Common), ("hours_50", 50.0, Uncommon),
        ("hours_100", 100.0, Uncommon), ("hours_250", 250.0, Rare), ("hours_500", 500.0, Rare),
        ("hours_750", 750.0, Epic), ("hours_1000", 1000.0, Epic), ("hours_2000", 2000.0, Legendary),
    ]),
    ("milestone", Xp, &[
        ("xp_1000", 1e3, Common), ("xp_5000", 5e3, Common), ("xp_10000", 1e4, Uncommon), ("xp_25000", 25e3, Uncommon),
        ("xp_50000", 5e4, Rare), ("xp_100000", 1e5, Epic), ("xp_500000", 5e5, Legendary), ("xp_1000000", 1e6, Legendary),
    ]),
    ("milestone", Level, &[
        ("level_5", 5.0, Common), ("level_10", 10.0, Uncommon), ("level_25", 25.0, Rare), ("level_50", 50.0, Epic),
        ("level_100", 100.0, Legendary),
    ]),
    ("milestone", LevelOf(Category::Reading), &[
        ("reading_level_5", 5.0, Common), ("reading_level_10", 10.0, Uncommon), ("reading_level_25", 25.0, Rare),
    ]),
    ("milestone", LevelOf(Category::Listening), &[
        ("listening_level_5", 5.0, Common), ("listening_level_10", 10.0, Uncommon), ("listening_level_25", 25.0, Rare),
    ]),
    ("milestone", BothLevels, &[("reading_listening_level_10", 10.0, Rare)]),
    ("milestone", Titles, &[
        ("titles_5", 5.0, Common), ("titles_10", 10.0, Common), ("titles_25", 25.0, Uncommon), ("titles_50", 50.0, Rare),
        ("century_club", 100.0, Epic),
    ]),
    ("milestone", FinishedTitles, &[
        ("completed_media_1", 1.0, Common), ("completed_media_5", 5.0, Uncommon), ("completed_media_10", 10.0, Rare),
    ]),
    ("milestone", DaysSinceFirst, &[("platform_year", 365.0, Rare)]),
    ("streaks", DaysInRow(0.0), &[
        ("streak_3", 3.0, Common), ("streak_7", 7.0, Common), ("streak_14", 14.0, Uncommon), ("streak_30", 30.0, Uncommon),
        ("streak_60", 60.0, Rare), ("streak_100", 100.0, Epic), ("streak_180", 180.0, Epic), ("streak_365", 365.0, Legendary),
        ("secret_long_streak", 500.0, Secret),
    ]),
    ("streaks", DaysInRow(1.0), &[("week_1h_7days", 7.0, Uncommon)]),
    ("streaks", DaysOfMonth, &[("full_immersion_month", 31.0, Rare)]),
    ("streaks", WeekendsInRow, &[("weekend_warrior", 4.0, Rare)]),
    ("streaks", MondaysInRow, &[("monday_motivation", 10.0, Rare)]),
    ("streaks", SameHour, &[("clockwork", 14.0, Epic)]),
    ("streaks", Holidays, &[("no_days_off", 3.0, Epic)]),
    ("immersion", HoursInDay, &[("day_2h", 2.0, Common), ("day_4h", 4.0, Uncommon), ("marathon_day", 10.0, Epic)]),
    ("immersion", HoursInWeek, &[
        ("week_5h", 5.0, Common), ("week_10h", 10.0, Uncommon), ("week_16h", 16.0, Rare), ("week_24h", 24.0, Epic),
    ]),
    ("immersion", SessionsInDay, &[("sprinter_day", 5.0, Uncommon)]),
    ("immersion", TypesIn(7), &[
        ("media_types_3_week", 3.0, Common), ("media_types_4_week", 4.0, Uncommon), ("renaissance_learner", 6.0, Rare),
    ]),
    ("immersion", DaysWithBoth, &[("reading_listening_days_7", 7.0, Uncommon)]),
    ("immersion", AnimeEpisodes, &[
        ("anime_episodes_12", 12.0, Common), ("anime_episodes_50", 50.0, Uncommon), ("anime_episodes_100", 100.0, Rare),
    ]),
    ("immersion", HoursOf(&["anime"]), &[("cinephile", 100.0, Epic)]),
    ("immersion", HoursOf(&["manga"]), &[("manga_hours_10", 10.0, Uncommon), ("manga_hours_50", 50.0, Rare)]),
    ("immersion", HoursOf(&["light-novel"]), &[
        ("light_novel_hours_10", 10.0, Uncommon), ("light_novel_hours_50", 50.0, Rare),
    ]),
    ("immersion", HoursOf(&["reading"]), &[("reading_hours_10", 10.0, Uncommon), ("reading_hours_50", 50.0, Rare)]),
    ("immersion", HoursOf(&["book"]), &[("book_hours_10", 10.0, Uncommon), ("book_hours_50", 50.0, Rare)]),
    ("immersion", HoursOf(&["manga", "light-novel", "reading", "book"]), &[("bookworm_hours", 50.0, Rare)]),
    ("immersion", HoursOf(&["vn"]), &[
        ("vn_hours_10", 10.0, Uncommon), ("gamer", 50.0, Rare), ("vn_hours_100", 100.0, Epic),
    ]),
    ("immersion", HoursOf(&["game"]), &[("game_hours_10", 10.0, Uncommon), ("game_hours_50", 50.0, Rare)]),
    ("immersion", HoursOf(&["audio"]), &[
        ("audio_hours_10", 10.0, Uncommon), ("podcast_brain", 30.0, Rare), ("audio_hours_100", 100.0, Epic),
    ]),
    ("immersion", HoursOf(&["video"]), &[("video_hours_10", 10.0, Uncommon), ("video_hours_50", 50.0, Rare)]),
    ("immersion", HoursOf(&["movie"]), &[("movie_hours_10", 10.0, Uncommon), ("movie_hours_50", 50.0, Rare)]),
    ("immersion", HoursOf(&["tv show"]), &[("tv_hours_10", 10.0, Uncommon)]),
    ("immersion", LogsAt(0, 5), &[("night_owl", 10.0, Uncommon)]),
    ("immersion", LogsAt(5, 7), &[("early_bird", 10.0, Uncommon)]),
    ("immersion", LogsAt(12, 13), &[("lunch_break", 10.0, Uncommon)]),
    ("immersion", LogOn(1, 1), &[("new_year", 1.0, Uncommon)]),
    ("immersion", LogOn(7, 7), &[("tanabata", 1.0, Uncommon)]),
    ("immersion", LogOn(11, 3), &[("culture_day", 1.0, Uncommon)]),
    ("immersion", OldVisualNovel(2005), &[("old_school", 1.0, Uncommon)]),
    ("immersion", AiringAnime, &[("currently_airing", 1.0, Uncommon)]),
    ("quiz", Quiz(QuizMeasure::Quizzes), &[
        ("quizzes_1", 1.0, Common), ("quizzes_25", 25.0, Uncommon), ("quizzes_100", 100.0, Rare), ("quizzes_500", 500.0, Epic),
    ]),
    ("quiz", Quiz(QuizMeasure::RightAnswers), &[
        ("quiz_right_100", 100.0, Common), ("quiz_right_1000", 1000.0, Uncommon), ("quiz_right_5000", 5000.0, Rare),
        ("quiz_right_20000", 20000.0, Epic),
    ]),
    ("quiz", Quiz(QuizMeasure::RightInRow), &[("quiz_row_50", 50.0, Uncommon), ("quiz_row_200", 200.0, Rare)]),
    ("quiz", Quiz(QuizMeasure::FastInRow), &[("quiz_fast_20", 20.0, Rare)]),
    ("quiz", Quiz(QuizMeasure::Perfect), &[("quiz_perfect_1", 1.0, Common), ("quiz_perfect_25", 25.0, Rare)]),
    ("quiz", Quiz(QuizMeasure::PassedTests), &[
        ("tests_1", 1.0, Common), ("tests_10", 10.0, Uncommon), ("tests_50", 50.0, Epic),
    ]),
    ("quiz", Quiz(QuizMeasure::FullMarks), &[("test_full_marks", 1.0, Rare)]),
    ("quiz", Quiz(QuizMeasure::Conquests), &[("conquest_1", 1.0, Uncommon), ("conquest_10", 10.0, Epic)]),
    ("quiz", Quiz(QuizMeasure::LearnedCards), &[("quiz_learned_10", 10.0, Uncommon), ("quiz_learned_100", 100.0, Rare)]),
    ("quiz", Quiz(QuizMeasure::DaysInRow), &[("quiz_days_7", 7.0, Uncommon), ("quiz_days_30", 30.0, Rare)]),
    ("quiz", Quiz(QuizMeasure::BothSides), &[("quiz_both_sides", 1.0, Uncommon)]),
    ("secret", Quiz(QuizMeasure::FailsBeforePass), &[("secret_third_try", 2.0, Secret)]),
    ("secret", Xp, &[("secret_xp_10m", 1e7, Secret)]),
    ("secret", NewBestAfterBreak, &[("secret_phoenix", MIN_COMEBACK, Secret)]),
    ("secret", Comeback, &[("secret_loyal", 7.0, Secret)]),
    ("secret", DaysInRow(4.0), &[("secret_iron_will", 7.0, Secret)]),
    ("secret", TypesIn(1), &[("secret_floor_lava", 4.0, Secret)]),
    ("secret", HoursOfSession, &[("secret_absorbed", 6.0, Secret)]),
    ("secret", QuickSessions, &[("secret_speedrunner", 1.0, Secret)]),
    ("secret", Secrets, &[("secret_keeper", 5.0, Secret)]),
    ("milestone", Achievements, &[
        ("achievements_10", 10.0, Common), ("achievements_25", 25.0, Uncommon), ("achievements_50", 50.0, Rare),
        ("achievements_100", 100.0, Legendary),
    ]),
];

/// A value that changes with the logs.
#[derive(Default)]
struct Series {
    /// The value of the logs without a known date.
    undated: f64,
    points: Vec<(DateTime<Utc>, f64)>,
}

impl Series {
    fn highest(&self) -> f64 {
        self.points.iter().fold(self.undated, |highest, (_, value)| highest.max(*value))
    }

    /// Nothing below the goal. Without a date when the logs without one reach the goal.
    fn reached(&self, goal: f64) -> Option<Option<DateTime<Utc>>> {
        if self.undated >= goal {
            return Some(None);
        }
        self.points.iter().find(|(_, value)| *value >= goal).map(|(date, _)| Some(*date))
    }

    fn map(mut self, change: impl Fn(f64) -> f64) -> Self {
        self.undated = change(self.undated);
        self.points.iter_mut().for_each(|(_, value)| *value = change(*value));
        self
    }

    /// Changes amounts into their running total.
    fn total(mut self) -> Self {
        let mut sum = self.undated;
        for (_, value) in &mut self.points {
            sum += *value;
            *value = sum;
        }
        self
    }
}

fn flag(value: bool) -> f64 {
    if value { 1.0 } else { 0.0 }
}

fn hours(log: &Log) -> f64 {
    minutes(log) / 60.0
}

/// The length of a run of days with a fixed distance.
#[derive(Default)]
struct Run {
    last: Option<NaiveDate>,
    length: i64,
}

impl Run {
    fn add(&mut self, day: NaiveDate, distance: i64) -> i64 {
        match self.last {
            Some(last) if last == day => {}
            Some(last) if (day - last).num_days() == distance => self.length += 1,
            _ => self.length = 1,
        }
        self.last = Some(day);
        self.length
    }
}

struct Past<'a> {
    store: &'a Store,
    rule: DayRule,
    /// The logs with a known date and their days, oldest first.
    logs: Vec<(&'a Log, NaiveDate)>,
    undated: Vec<&'a Log>,
    /// The XP of the exercises of STEM and of the shared study.
    stem_xp: &'a BTreeMap<NaiveDate, f64>,
    /// The shared study with its days, oldest first. It counts for the days in a row.
    shared: Vec<(&'a Entry, NaiveDate)>,
    quizzes: QuizPast<'a>,
}

impl<'a> Past<'a> {
    fn read(store: &'a Store, stem_xp: &'a BTreeMap<NaiveDate, f64>, shared: &'a Shared, now: DateTime<Utc>) -> Self {
        let rule = day_rule(store);
        let today = rule.day_of(now);
        let (undated, dated): (Vec<&Log>, Vec<&Log>) = store.logs().partition(|log| log.unknown_date);
        let mut logs: Vec<(&Log, NaiveDate)> = dated.into_iter().map(|log| (log, rule.day_of(log.date))).collect();
        logs.retain(|(_, day)| *day <= today);
        logs.sort_by(|(a, _), (b, _)| a.date.cmp(&b.date).then_with(|| a.id.cmp(&b.id)));
        let shared = shared.of(None).map(|entry| (entry, rule.day_of(entry.date))).filter(|(_, day)| *day <= today).collect();
        Self { store, rule, logs, undated, stem_xp, shared, quizzes: QuizPast::read(store, rule, now) }
    }

    /// The highest value of one log.
    fn each(&self, value: impl Fn(&Log) -> f64) -> Series {
        let undated = self.undated.iter().map(|log| value(log)).fold(0.0, f64::max);
        Series { undated, points: self.logs.iter().map(|(log, _)| (log.date, value(log))).collect() }
    }

    fn total(&self, amount: impl Fn(&Log) -> f64) -> Series {
        let mut series = self.each(&amount);
        series.undated = self.undated.iter().map(|log| amount(log)).sum();
        series.total()
    }

    /// A value of each day that changes with each log of the day.
    fn by_day(&self, mut value: impl FnMut(&'a Log, NaiveDate) -> f64) -> Series {
        Series { undated: 0.0, points: self.logs.iter().map(|(log, day)| (log.date, value(log, *day))).collect() }
    }

    /// A value of all logs in some days, up to each log.
    fn window(&self, days: i64, value: impl Fn(&[(&Log, NaiveDate)]) -> f64) -> Series {
        let mut start = 0;
        let point = |(end, (log, day)): (usize, &(&Log, NaiveDate))| {
            while (*day - self.logs[start].1).num_days() >= days {
                start += 1;
            }
            (log.date, value(&self.logs[start..=end]))
        };
        Series { undated: 0.0, points: self.logs.iter().enumerate().map(point).collect() }
    }

    fn xp(&self) -> Series {
        let mut series = self.each(|log| log.xp as f64);
        series.undated = self.undated.iter().map(|log| log.xp as f64).sum();
        if LEVEL_COUNTS_STEM {
            series.points.extend(self.stem_xp.iter().map(|(day, xp)| (self.rule.start_of(*day), *xp)));
            series.points.sort_by_key(|(date, _)| *date);
        }
        series.total()
    }

    fn xp_of(&self, wanted: Category) -> Series {
        self.total(|log| if category(&log.kind) == Some(wanted) { log.xp as f64 } else { 0.0 })
    }

    fn titles(&self) -> Series {
        fn title(log: &Log) -> Option<(&str, &str)> {
            Some((log.kind.as_str(), log.media_id.as_deref()?))
        }
        let mut titles: HashSet<(&str, &str)> = self.undated.iter().filter_map(|log| title(log)).collect();
        let undated = titles.len() as f64;
        let mut series = self.by_day(|log, _| {
            titles.extend(title(log));
            titles.len() as f64
        });
        series.undated = undated;
        series
    }

    fn finished_titles(&self) -> Series {
        let mut series = Series::default();
        // The finish of a title with only undated logs has the day of the save, which says nothing.
        let title = |log: &Log| (log.kind.clone(), log.media_id.clone().unwrap_or_default());
        let dated: HashSet<(String, String)> = self.logs.iter().map(|(log, _)| title(log)).collect();
        let undated: HashSet<(String, String)> = self.undated.iter().map(|log| title(log)).collect();
        for finished in finished_titles(self.store) {
            let title = (finished.kind.to_string(), finished.id.to_string());
            let is_dated = dated.contains(&title) || !undated.contains(&title);
            match finished.dates.iter().min().filter(|_| is_dated && finished.undated == 0) {
                Some(date) => series.points.push((*date, 1.0)),
                None => series.undated += 1.0,
            }
        }
        series.points.sort_by_key(|(date, _)| *date);
        series.total()
    }

    /// Days in a row with at least these hours. Each day has one point, at the log that reached them.
    fn runs(&self, min_hours: f64) -> Vec<(DateTime<Utc>, NaiveDate, i64)> {
        let (mut run, mut of_day, mut points) = (Run::default(), (NaiveDate::MIN, 0.0), Vec::new());
        let logs = self.logs.iter().map(|(log, day)| (log.date, *day, hours(log)));
        let shared = self.shared.iter().map(|(entry, day)| (entry.date, *day, entry.minutes / 60.0));
        let mut study: Vec<_> = logs.chain(shared).collect();
        study.sort_by_key(|(date, ..)| *date);
        for (date, day, hours) in study {
            of_day = (day, hours + if of_day.0 == day { of_day.1 } else { 0.0 });
            if of_day.1 >= min_hours && run.last != Some(day) {
                points.push((date, day, run.add(day, 1)));
            }
        }
        points
    }

    /// The length of each streak after a break, if it counts beside the best one before it.
    fn comebacks(&self, counts: impl Fn(i64, i64) -> bool) -> Series {
        let (mut best, mut last) = (0, 0);
        let mut series = Series::default();
        for (date, _, length) in self.runs(0.0) {
            if length == 1 {
                best = best.max(last);
            }
            last = length;
            series.points.push((date, if best > 0 && counts(length, best) { length as f64 } else { 0.0 }));
        }
        series
    }

    fn days_with_both(&self) -> Series {
        let mut days: HashMap<NaiveDate, HashSet<Category>> = HashMap::new();
        let mut count = 0.0;
        self.by_day(|log, day| {
            let of_day = days.entry(day).or_default();
            if category(&log.kind).is_some_and(|kind| of_day.insert(kind)) && of_day.len() == 2 {
                count += 1.0;
            }
            count
        })
    }

    /// The hours of the day of a log, from its start. Empty without a real time.
    fn hours_of(&self, log: &Log) -> Vec<u32> {
        let hours = if log.unknown_date { Vec::new() } else { Moments::of(log).hours(self.rule) };
        hours.into_iter().map(|(hour, _)| hour).collect()
    }

    fn same_hour(&self) -> Series {
        let mut runs: [Run; 24] = Default::default();
        self.by_day(|log, day| {
            let Some(&hour) = self.hours_of(log).first() else { return 0.0 };
            // A log counts for the two hours that start with its hour and for the ones that end with it.
            let longest = [hour, (hour + 23) % 24].map(|first| runs[first as usize].add(day, 1));
            longest[0].max(longest[1]) as f64
        })
    }

    fn holidays(&self) -> Series {
        let first = self.logs.first().map(|(_, day)| *day);
        let mut found = [false; 3];
        self.by_day(|_, day| {
            let is_anniversary = first.is_some_and(|first| day.year() > first.year() && (day.month(), day.day()) == (first.month(), first.day()));
            for (found, is_day) in found.iter_mut().zip([(day.month(), day.day()) == (12, 25), day.ordinal() == 1, is_anniversary]) {
                *found |= is_day;
            }
            found.iter().filter(|found| **found).count() as f64
        })
    }

    fn days_of_month(&self) -> Series {
        let mut month: (i32, u32, HashSet<u32>) = Default::default();
        self.by_day(|_, day| {
            if (month.0, month.1) != (day.year(), day.month()) {
                month = (day.year(), day.month(), HashSet::new());
            }
            month.2.insert(day.day());
            let is_full = month.2.len() as u32 == u32::from(day.num_days_in_month());
            if is_full { 31.0 } else { month.2.len() as f64 }
        })
    }

    fn weekends(&self) -> Series {
        let (mut run, mut saturday) = (Run::default(), None);
        self.by_day(|_, day| match day.weekday() {
            Weekday::Sat => {
                saturday = Some(day);
                0.0
            }
            Weekday::Sun if saturday.is_some() && saturday == day.pred_opt() => run.add(day, 7) as f64,
            _ => 0.0,
        })
    }

    fn mondays(&self) -> Series {
        let mut run = Run::default();
        self.by_day(|_, day| if day.weekday() == Weekday::Mon { run.add(day, 7) as f64 } else { 0.0 })
    }

    fn is_airing(&self, log: &Log) -> bool {
        let media = log.media_id.as_deref().filter(|_| log.kind == "anime" && !log.unknown_date);
        let Some(media) = media.and_then(|id| self.store.known(id, "anime")) else { return false };
        let day = |field: &str| media[field].as_str().and_then(|text| text.get(..10)).map(str::to_string);
        let of_log = self.rule.day_of(log.date).to_string();
        day("airingStartDate").is_some_and(|start| start <= of_log) && day("airingEndDate").is_none_or(|end| of_log <= end)
    }

    fn is_old_visual_novel(&self, log: &Log, year: i64) -> bool {
        let media = log.media_id.as_deref().filter(|_| log.kind == "vn").and_then(|id| self.store.known(id, "vn"));
        media.and_then(release_year).is_some_and(|released| released < year)
    }

    fn quick_sessions(&self) -> Series {
        // An import also saves its logs fast, but their dates are old.
        let is_live = |log: &&Log| (log.created_at - log.date).abs() < Duration::days(1);
        let mut logs: Vec<&Log> = self.logs.iter().map(|(log, _)| *log).filter(is_live).collect();
        logs.sort_by_key(|log| log.created_at);
        let is_quick = |pair: &&[&Log]| {
            let is_one_save = pair[0].playlist_batch_id.is_some() && pair[0].playlist_batch_id == pair[1].playlist_batch_id;
            !is_one_save && pair[1].created_at - pair[0].created_at <= Duration::seconds(60)
        };
        let points = logs.windows(2).filter(is_quick).map(|pair| (pair[1].created_at, 1.0));
        Series { undated: 0.0, points: points.collect() }
    }

    fn measure(&self, measure: Measure, found: &[Achievement]) -> Series {
        let level = |series: Series| series.map(|xp| level_for_xp(xp.round() as i64) as f64);
        match measure {
            Logs => self.total(|_| 1.0),
            Hours => self.total(minutes).map(|minutes| minutes / 60.0),
            HoursOf(kinds) => {
                let of_kinds = |log: &Log| if kinds.contains(&log.kind.as_str()) { minutes(log) } else { 0.0 };
                self.total(of_kinds).map(|minutes| minutes / 60.0)
            }
            AnimeEpisodes => self.total(|log| if log.kind == "anime" { log.episodes.unwrap_or(0.0) } else { 0.0 }),
            Xp => self.xp(),
            Level => level(self.xp()),
            LevelOf(wanted) => level(self.xp_of(wanted)),
            BothLevels => {
                let (mut reading, listening) = (level(self.xp_of(Category::Reading)), level(self.xp_of(Category::Listening)));
                reading.undated = reading.undated.min(listening.undated);
                for (point, other) in reading.points.iter_mut().zip(&listening.points) {
                    point.1 = point.1.min(other.1);
                }
                reading
            }
            Titles => self.titles(),
            FinishedTitles => self.finished_titles(),
            DaysSinceFirst => {
                let first = self.logs.first().map(|(_, day)| *day);
                self.by_day(|_, day| first.map_or(0, |first| (day - first).num_days()) as f64)
            }
            DaysInRow(min) => {
                let points = self.runs(min).into_iter().map(|(date, _, length)| (date, length as f64));
                Series { undated: 0.0, points: points.collect() }
            }
            Comeback => self.comebacks(|_, _| true),
            NewBestAfterBreak => self.comebacks(|length, best| length > best),
            HoursInDay => self.window(1, |logs| logs.iter().map(|(log, _)| hours(log)).sum()),
            HoursInWeek => self.window(7, |logs| logs.iter().map(|(log, _)| hours(log)).sum()),
            SessionsInDay => self.window(1, |logs| {
                // The videos of one playlist are one session.
                let session = |(log, _): &(&Log, NaiveDate)| log.playlist_batch_id.clone().unwrap_or_else(|| log.id.clone());
                logs.iter().map(session).collect::<HashSet<_>>().len() as f64
            }),
            TypesIn(days) => self.window(days, |logs| {
                let kinds = logs.iter().map(|(log, _)| log.kind.as_str()).filter(|kind| category(kind).is_some());
                kinds.collect::<HashSet<_>>().len() as f64
            }),
            DaysWithBoth => self.days_with_both(),
            LogsAt(from, to) => self.total(|log| flag(self.hours_of(log).iter().any(|hour| (from..to).contains(hour)))),
            LogOn(month, day) => self.by_day(|_, of_log| flag((of_log.month(), of_log.day()) == (month, day))),
            Holidays => self.holidays(),
            DaysOfMonth => self.days_of_month(),
            SameHour => self.same_hour(),
            WeekendsInRow => self.weekends(),
            MondaysInRow => self.mondays(),
            OldVisualNovel(year) => self.each(|log| flag(self.is_old_visual_novel(log, year))),
            AiringAnime => self.each(|log| flag(self.is_airing(log))),
            HoursOfSession => self.each(hours),
            QuickSessions => self.quick_sessions(),
            Quiz(measure) => Series { undated: 0.0, points: self.quizzes.points(measure) },
            Achievements => unlocks(found.iter()),
            Secrets => unlocks(found.iter().filter(|achievement| achievement.rarity == Secret)),
        }
    }
}

/// The number of unlocked achievements.
fn unlocks<'a>(found: impl Iterator<Item = &'a Achievement>) -> Series {
    let mut series = Series::default();
    for unlocked in found.filter_map(|achievement| achievement.unlocked) {
        match unlocked {
            Some(date) => series.points.push((date, 1.0)),
            None => series.undated += 1.0,
        }
    }
    series.points.sort_by_key(|(date, _)| *date);
    series.total()
}

struct Achievement {
    key: &'static str,
    category: &'static str,
    rarity: Rarity,
    goal: f64,
    progress: f64,
    /// Nothing while it is locked. Without a date when only logs without a date reach the goal.
    unlocked: Option<Option<DateTime<Utc>>>,
}

pub struct Unlocks {
    rule: DayRule,
    all: Vec<Achievement>,
}

impl Unlocks {
    pub fn read(store: &Store, stem_xp: &BTreeMap<NaiveDate, f64>, shared: &Shared, now: DateTime<Utc>) -> Self {
        let past = Past::read(store, stem_xp, shared, now);
        let mut all = Vec::new();
        for (category, measure, items) in GROUPS {
            let mut series = past.measure(*measure, &all);
            for &(key, goal, rarity) in *items {
                // This one also counts the ones before it in its own group.
                if matches!(measure, Achievements) {
                    series = past.measure(*measure, &all);
                }
                let category = if rarity == Secret { "secret" } else { category };
                let (progress, unlocked) = (series.highest(), series.reached(goal));
                all.push(Achievement { key, category, rarity, goal, progress, unlocked });
            }
        }
        Self { rule: past.rule, all }
    }

    /// All achievements, as the page shows them. A locked secret gives no progress.
    pub fn list(&self) -> Value {
        let view = |achievement: &Achievement| {
            let Achievement { key, category, rarity, goal, progress, unlocked } = achievement;
            let is_hidden = *rarity == Secret && unlocked.is_none();
            json!({
                "key": key, "category": category, "rarity": rarity.name(), "points": rarity.points(),
                "goal": goal, "progress": if is_hidden { 0.0 } else { progress.floor() },
                "isEarned": unlocked.is_some(), "unlockedAt": unlocked.flatten().map(|date| date_text(&date)),
            })
        };
        json!(self.all.iter().map(view).collect::<Vec<_>>())
    }

    fn dated(&self) -> impl Iterator<Item = (&Achievement, DateTime<Utc>)> {
        self.all.iter().filter_map(|achievement| Some((achievement, achievement.unlocked??)))
    }

    /// The number of achievements that the owner unlocked from the first to the last day.
    pub fn count(&self, first: NaiveDate, last: NaiveDate) -> usize {
        self.dated().filter(|(_, date)| (first..=last).contains(&self.rule.day_of(*date))).count()
    }

    /// The titles that the owner can show beside the name.
    pub fn titles(&self) -> Vec<&'static str> {
        self.all.iter().filter(|achievement| achievement.unlocked.is_some()).map(|achievement| achievement.key).collect()
    }

    /// What the owner did not see, and the new list of what the owner saw. An import can unlock old ones,
    /// so only the ones since `since` are new. The list keeps a locked one, so it is new only once.
    pub fn check(&self, seen: &Value, since: NaiveDate) -> (Value, Vec<Value>) {
        let known: Option<Vec<&str>> = seen.as_array().map(|keys| keys.iter().filter_map(Value::as_str).collect());
        let is_new = |achievement: &Achievement, date: DateTime<Utc>| {
            known.as_ref().is_some_and(|known| !known.contains(&achievement.key)) && self.rule.day_of(date) >= since
        };
        let mut new: Vec<(&Achievement, DateTime<Utc>)> = self.dated().filter(|(achievement, date)| is_new(achievement, *date)).collect();
        new.sort_by_key(|(_, date)| *date);
        let view = |(achievement, _): (&Achievement, DateTime<Utc>)| {
            json!({ "kind": "achievement", "key": achievement.key, "rarity": achievement.rarity.name() })
        };
        let new = new.into_iter().map(view).collect();
        let mut now = known.unwrap_or_default();
        now.extend(self.titles());
        now.sort_unstable();
        now.dedup();
        (json!(now), new)
    }
}
