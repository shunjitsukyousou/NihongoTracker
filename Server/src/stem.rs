//! The STEM part of the server. The crate in `Stem/` has all STEM code and a database of its own,
//! `stem.db`. This module is the only place that connects both: the routes, the sync, and the
//! backups. Without the feature `stem`, it does nothing, and `stem.db` stays as it is.
#[cfg(not(feature = "stem"))]
pub use off::{Copy, Stem};
#[cfg(feature = "stem")]
pub use on::{Copy, Stem};

use std::collections::BTreeMap;

use chrono::NaiveDate;

use crate::day::DayRule;
use crate::shared_study::Shared;

/// The ID of a skill that the app brings. Without STEM, there are no skills.
pub fn skill_id(subject: &str, key: &str) -> Option<&'static str> {
    #[cfg(feature = "stem")]
    return nihongotracker_stem::skill_id(subject, key);
    #[cfg(not(feature = "stem"))]
    {
        let _ = (subject, key);
        None
    }
}

/// The ID of a field that the app brings.
pub fn field_id(subject: &str, field: &str) -> Option<String> {
    #[cfg(feature = "stem")]
    return nihongotracker_stem::field_id(subject, field);
    #[cfg(not(feature = "stem"))]
    {
        let _ = (subject, field);
        None
    }
}

/// The STEM study of one day.
#[derive(Default)]
pub struct StudyDay {
    pub minutes: f64,
    pub review_minutes: f64,
    pub reviews: usize,
    pub reviews_right: usize,
    /// All tries of exercises, on the review screen and in the logs.
    pub tries: usize,
    pub tries_right: usize,
    pub pages: i64,
    pub videos: i64,
    pub lectures: i64,
    pub subjects: std::collections::BTreeSet<String>,
}

/// All days with STEM study.
pub type Study = std::collections::BTreeMap<chrono::NaiveDate, StudyDay>;

/// The time of a STEM log or of a review.
pub struct TimedStudy {
    pub day: chrono::NaiveDate,
    pub minutes: f64,
    /// The topics with all topics above them.
    pub topics: std::collections::HashSet<String>,
    pub resource: Option<String>,
}

/// A topic that a text mentions.
pub struct TopicCard {
    pub id: String,
    pub name: String,
    /// The topics above it, from the subject down.
    pub path: Vec<String>,
    /// Its names in other languages.
    pub names: Vec<String>,
}

/// The text of a topic note that a newer one of another computer replaced.
pub struct ReplacedNote {
    pub topic: String,
    pub text: String,
    pub stamp: String,
}

/// A note of the STEM side.
pub struct Noted {
    /// `stemLog`, `exercise`, or `topic`.
    pub source: &'static str,
    pub id: String,
    pub name: String,
    pub date: Option<chrono::DateTime<chrono::Utc>>,
    pub text: String,
}

/// What the languages and the main level take from STEM.
#[derive(Default)]
pub struct FromStem {
    /// The XP of the exercises.
    pub xp: i64,
    pub shared: Shared,
}

impl Stem {
    pub fn for_levels(&self) -> FromStem {
        FromStem { xp: self.xp().map_or(0, |xp| xp.whole()), shared: self.shared() }
    }

    /// The XP that each day adds to the main level: the exercises, and the shared study.
    pub fn level_xp_by_day(&self, rule: DayRule) -> BTreeMap<NaiveDate, f64> {
        let mut days = self.xp_by_day(rule);
        for (day, xp) in self.shared().xp_by_day(None, rule) {
            *days.entry(day).or_default() += xp;
        }
        days
    }
}

/// The XP of all STEM study.
pub struct Xp {
    pub total: f64,
    /// The XP of each topic with the topics below it, and the part of the topic itself.
    pub topics: std::collections::BTreeMap<String, (f64, f64)>,
}

impl Xp {
    /// The part of the main level.
    pub fn whole(&self) -> i64 {
        self.total.round() as i64
    }
}

#[cfg(feature = "stem")]
mod on {
    use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
    use std::fs;
    use std::path::Path;

    use axum::Router;
    use chrono::NaiveDate;
    use nihongotracker_stem::{router, Store, SCHEMA_VERSION};
    use serde_json::Value;

    use crate::day::DayRule;
    use crate::backup::{copy_closed, internal, invalid, too_new, version_of, TempFile};
    use crate::error::{ApiError, Result};
    use super::{Noted, ReplacedNote, Study, StudyDay, TimedStudy, TopicCard, Xp};
    use crate::level::continuous_level;
    use crate::quiz_skills::Answer;
    use crate::shared_study::{Entry, Shared};
    use crate::study_day::{Moments, Reviews, Span, StemDay};
    use crate::sync::{is_new_remote, is_shared_device, receive, send, sync_pictures, Records, Remote, Report};

    fn own_card(card: nihongotracker_stem::TopicCard) -> TopicCard {
        let nihongotracker_stem::TopicCard { id, name, path, names } = card;
        TopicCard { id, name, path, names }
    }

    impl From<nihongotracker_stem::Error> for ApiError {
        fn from(error: nihongotracker_stem::Error) -> Self {
            Self { status: error.status, code: error.code, message: error.message, params: error.params }
        }
    }

    impl Records for Store {
        const FOLDER: &'static str = "stem/devices/";

        fn applied(&self) -> Result<HashSet<String>> {
            Ok(Store::applied(self)?)
        }

        fn apply_file(&mut self, path: &str, entries: &[Value]) -> Result<usize> {
            Ok(Store::apply_file(self, path, entries)?)
        }

        fn pending(&self, limit: usize) -> Result<Vec<(i64, String)>> {
            Ok(Store::pending(self, limit)?)
        }

        fn sent(&mut self, seq: i64, path: &str) -> Result<()> {
            Ok(Store::sent(self, seq, path)?)
        }

        fn last_sent(&self) -> Option<String> {
            Store::last_sent(self)
        }

        fn take_new_device(&mut self) -> Result<String> {
            Store::take_new_device(self)?;
            self.start_sending()?;
            Ok(self.device().into())
        }
    }

    #[derive(Clone)]
    pub struct Stem(nihongotracker_stem::Stem);

    impl Stem {
        pub fn open(folder: &Path) -> Result<Self> {
            nihongotracker_stem::report_errors_to(|message| crate::problems::report(message));
            Ok(Self(nihongotracker_stem::Stem::new(Store::open(&folder.join("stem.db"))?)))
        }

        /// Tells whether this version will change `stem.db` when it opens it.
        pub(crate) fn is_older(folder: &Path) -> Result<bool> {
            Ok(version_of(&folder.join("stem.db"))?.is_some_and(|version| version < SCHEMA_VERSION))
        }

        /// A copy of `stem.db` for a backup, before a store opens it.
        pub(crate) fn closed_backup(folder: &Path) -> Result<Option<Vec<u8>>> {
            let database = folder.join("stem.db");
            if version_of(&database)?.is_none() {
                return Ok(None);
            }
            let file = TempFile::new();
            copy_closed(&database, &file.0)?;
            fs::read(&file.0).map(Some).map_err(internal)
        }

        pub fn in_memory() -> Self {
            Self(nihongotracker_stem::Stem::new(Store::in_memory().expect("SQLite works in memory")))
        }

        /// `calendar` gives the day rule of the user and the first day of a week. They decide when a
        /// review is due, and what a goal counts. `before_many` runs before a change of logs, with
        /// their number, and an error stops the change. `save_picture` keeps the file of a photo.
        /// `quizzes` gives the answers for the states of the skills.
        pub fn routes<S: Clone + Send + Sync + 'static>(
            &self,
            calendar: impl Fn() -> (DayRule, u32) + Clone + Send + Sync + 'static,
            before_many: impl Fn(usize) -> Result<()> + Send + Sync + 'static,
            save_picture: impl Fn(&[u8]) -> Result<String> + Send + Sync + 'static,
            quizzes: impl Fn() -> Vec<Answer> + Send + Sync + 'static,
        ) -> Router<S> {
            let (week, clock) = (calendar.clone(), calendar.clone());
            let stem = self.0.clone().with_levels(|xp| continuous_level(xp).floor() as i64).with_week(move || week().1).with_days(move || {
                let (rule, _) = calendar();
                Box::new(move |date| rule.day_of(date))
            });
            let stem = stem.with_clock(move || {
                let (rule, _) = clock();
                Box::new(move |date| date.with_timezone(&rule.tz).naive_local())
            });
            let failed = |error: ApiError| {
                let ApiError { status, code, message, params } = error;
                nihongotracker_stem::Error { status, code, message, params }
            };
            let stem = stem.with_guard(move |logs| before_many(logs).map_err(failed));
            let stem = stem.with_pictures(move |bytes| save_picture(bytes).map_err(failed));
            let stem = stem.with_quizzes(move || {
                let answers = quizzes().into_iter();
                answers.map(|Answer { skill, date, is_right }| nihongotracker_stem::QuizAnswer { skill, date, is_right }).collect()
            });
            Router::new().nest("/stem", router(stem))
        }

        pub fn study(&self, rule: DayRule) -> Study {
            let days = self.0.days(Box::new(move |date| rule.day_of(date)));
            let days = days.into_iter().map(|(date, day)| {
                let nihongotracker_stem::StudyDay {
                    minutes, review_minutes, reviews, reviews_right, tries, tries_right, pages, videos, lectures, subjects,
                } = day;
                (date, StudyDay { minutes, review_minutes, reviews, reviews_right, tries, tries_right, pages, videos, lectures, subjects })
            });
            days.collect()
        }

        /// The day when each quiz comes back, from the first answer of each day, oldest first. The
        /// scheduler and the desired retention are the ones of the STEM reviews.
        pub fn due_days(&self, quizzes: &[&[(NaiveDate, bool)]]) -> Vec<Option<NaiveDate>> {
            self.0.due_days(quizzes)
        }

        /// The study in a language that the owner learns.
        pub fn shared(&self) -> Shared {
            let entries = self.0.in_languages().into_iter();
            Shared::new(entries.map(|study| Entry { language: study.language, date: study.date, minutes: study.minutes }).collect())
        }

        /// The study with a time from the first to the last day.
        pub fn timed_study(&self, rule: DayRule, first: NaiveDate, last: NaiveDate) -> Vec<TimedStudy> {
            let study = self.0.timed_study(Box::new(move |date| rule.day_of(date)), first, last).into_iter();
            let view = |study| {
                let nihongotracker_stem::TimedStudy { day, minutes, topics, resource } = study;
                TimedStudy { day, minutes, topics, resource }
            };
            study.map(view).collect()
        }

        /// The done part of each goal of today, where 1 is a finished one.
        pub fn goals_today(&self, rule: DayRule) -> Vec<f64> {
            self.0.goals_today(Box::new(move |date| rule.day_of(date)))
        }

        /// The ID and the name of a topic, as the tree shows it now.
        pub fn topic(&self, id: &str) -> Option<(String, String)> {
            self.0.topic(id)
        }

        /// The topic that a text mentions, with the note of the owner.
        pub fn topic_card(&self, id: &str) -> Option<(TopicCard, String)> {
            self.0.topic_card(id).map(|(card, note)| (own_card(card), note))
        }

        /// All IDs that a text can have for this topic, because topics can be merged.
        pub fn ids_of_topic(&self, id: &str) -> BTreeSet<String> {
            self.0.ids_of_topic(id)
        }

        pub fn find_topics(&self, text: &str, limit: usize) -> Vec<TopicCard> {
            self.0.find_topics(text, limit).into_iter().map(own_card).collect()
        }

        /// The notes of the STEM side that `is_wanted` accepts.
        pub fn texts(&self, is_wanted: impl Fn(&str) -> bool) -> Vec<Noted> {
            let source = |source| match source {
                nihongotracker_stem::Source::Log => "stemLog",
                nihongotracker_stem::Source::Exercise => "exercise",
                nihongotracker_stem::Source::Topic => "topic",
            };
            let found = self.0.texts(is_wanted).into_iter();
            found.map(|noted| Noted { source: source(noted.source), id: noted.id, name: noted.name, date: noted.date, text: noted.text }).collect()
        }

        /// The topics for a log of quizzes, from the topics of these quizzes.
        pub fn quiz_topics(&self, ids: &[String]) -> Vec<String> {
            self.0.quiz_topics(ids)
        }

        pub fn resource_title(&self, id: &str) -> Option<String> {
            self.0.resource_title(id)
        }

        /// The STEM part of one day with its moments.
        pub fn day(&self, span: Span) -> Result<StemDay> {
            let moments = |at: &nihongotracker_stem::Moments| {
                let nihongotracker_stem::Moments { started, ended, date, day_only } = *at;
                Moments { started, ended, date, day_only }
            };
            let logs = self.0.logs_at(|at| span.has(&moments(at)))?;
            let logs = logs.into_iter().map(|(at, log)| (moments(&at), log["minutes"].as_f64(), log)).collect();
            let sessions = self.0.review_sessions().into_iter().filter(|session| span.meets(session.started, session.ended));
            let reviews = sessions.map(|session| {
                let nihongotracker_stem::ReviewSession { started, ended, minutes, reviews, right } = session;
                Reviews { started, ended, minutes, reviews, right }
            });
            Ok(StemDay { logs, reviews: reviews.collect() })
        }

        pub fn xp(&self) -> Option<Xp> {
            let xp = self.0.xp();
            let topics = xp.topics.into_iter().map(|(id, topic)| (id, (topic.total, topic.own)));
            Some(Xp { total: xp.total, topics: topics.collect() })
        }

        /// The XP of the tries of each day.
        pub fn xp_by_day(&self, rule: DayRule) -> BTreeMap<NaiveDate, f64> {
            self.0.xp_by_day(Box::new(move |date| rule.day_of(date)))
        }

        pub fn forget_deleted_logs(&self, now: chrono::DateTime<chrono::Utc>) -> Result<()> {
            Ok(self.0.store().forget_deleted_logs(now)?)
        }

        /// The addresses of the pictures that the records name. Without STEM, nobody knows them, so this
        /// is `None` and all files must stay.
        pub fn pictures(&self) -> Option<BTreeSet<String>> {
            Some(self.0.pictures())
        }

        pub fn checkpoint(&self) {
            self.0.store().checkpoint();
        }

        pub fn pending_count(&self) -> i64 {
            self.0.store().pending_count()
        }

        pub fn forget_repository(&self) -> Result<()> {
            Ok(self.0.store().forget_repository()?)
        }

        pub fn write_note(&self, id: &str, text: &str) -> Result<()> {
            Ok(self.0.write_note(id, text)?)
        }

        /// The texts that the sync replaced, once.
        pub fn take_replaced(&self) -> Vec<ReplacedNote> {
            let own = |note| {
                let nihongotracker_stem::ReplacedNote { topic, text, stamp } = note;
                ReplacedNote { topic, text, stamp }
            };
            self.0.store().take_replaced().into_iter().map(own).collect()
        }

        pub(crate) async fn sync<R: Remote>(&self, uploads: &Path, remote: &R, files: &HashMap<String, String>) -> Result<Report> {
            let device = {
                let mut store = self.0.store();
                let mut device = store.device().to_string();
                if store.is_sending() && is_new_remote(&*store, files, &device)? {
                    store.forget_repository()?;
                } else if store.is_sending() && is_shared_device(&*store, files, &device)? {
                    device = Records::take_new_device(&mut *store)?;
                }
                store.start_sending()?;
                device
            };
            let received = receive(self.0.shared(), remote, files, &device).await?;
            sync_pictures(uploads, remote, files, self.0.pictures().into_iter().collect()).await?;
            let sent = send(self.0.shared(), remote, &device).await?;
            Ok(Report { received, sent })
        }

        /// A copy of the STEM database for a backup.
        pub fn backup(&self) -> Result<Option<Vec<u8>>> {
            let file = TempFile::new();
            self.0.store().copy_to(&file.0)?;
            fs::read(&file.0).map(Some).map_err(internal)
        }

        /// Reads the copy of a backup without changing the data.
        pub(crate) fn read_backup(&self, bytes: &[u8]) -> Result<Copy> {
            let file = TempFile::new();
            fs::write(&file.0, bytes).map_err(internal)?;
            let version = rusqlite::Connection::open(&file.0)
                .and_then(|db| db.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0)))
                .map_err(|_| invalid())?;
            match version {
                1..=SCHEMA_VERSION => Ok(Copy { store: Store::open(&file.0).map_err(|_| invalid())?, _file: file }),
                version if version > SCHEMA_VERSION => Err(too_new()),
                _ => Err(invalid()),
            }
        }

        /// The logs of a backup that the app does not have, or has with other values.
        pub fn backup_logs(&self, backup: &Copy) -> Result<Value> {
            Ok(self.0.backup_logs(&backup.store)?)
        }

        /// Brings logs of a backup back, and returns the number of them.
        pub fn bring_back(&self, backup: &Copy, ids: &BTreeSet<String>) -> Result<usize> {
            Ok(self.0.bring_back(&backup.store, ids)?)
        }

        /// Replaces the data with the copy of a backup. The data of before goes to the file `before`.
        pub(crate) fn restore(&self, copy: Copy, before: &Path) -> Result<()> {
            let _ = fs::remove_file(before);
            let mut store = self.0.store();
            store.copy_to(before)?;
            Ok(store.replace_with(&copy.store)?)
        }
    }

    /// The open copy of a backup. The database must close before its file goes.
    pub struct Copy {
        store: Store,
        _file: TempFile,
    }
}

#[cfg(not(feature = "stem"))]
mod off {
    use std::collections::{BTreeMap, BTreeSet, HashMap};
    use std::path::Path;

    use axum::Router;
    use chrono::NaiveDate;

    use crate::day::DayRule;
    use crate::error::Result;
    use super::{Noted, ReplacedNote, Study, TimedStudy, TopicCard, Xp};
    use crate::quiz_skills::Answer;
    use crate::shared_study::Shared;
    use crate::study_day::{Span, StemDay};
    use crate::sync::{Remote, Report};

    #[derive(Clone)]
    pub struct Stem;

    /// A backup without STEM has nothing to read.
    pub struct Copy;

    impl Stem {
        pub fn open(_folder: &Path) -> Result<Self> {
            Ok(Self)
        }

        pub(crate) fn is_older(_folder: &Path) -> Result<bool> {
            Ok(false)
        }

        pub(crate) fn closed_backup(_folder: &Path) -> Result<Option<Vec<u8>>> {
            Ok(None)
        }

        pub fn in_memory() -> Self {
            Self
        }

        pub fn routes<S: Clone + Send + Sync + 'static>(
            &self,
            _calendar: impl Fn() -> (DayRule, u32) + Clone + Send + Sync + 'static,
            _before_many: impl Fn(usize) -> Result<()> + Send + Sync + 'static,
            _save_picture: impl Fn(&[u8]) -> Result<String> + Send + Sync + 'static,
            _quizzes: impl Fn() -> Vec<Answer> + Send + Sync + 'static,
        ) -> Router<S> {
            Router::new()
        }

        pub fn study(&self, _rule: DayRule) -> Study {
            Study::new()
        }

        /// Without the scheduler, each right day in a row doubles the wait.
        pub fn due_days(&self, quizzes: &[&[(NaiveDate, bool)]]) -> Vec<Option<NaiveDate>> {
            let due = |tries: &&[(NaiveDate, bool)]| {
                let right = tries.iter().rev().take_while(|(_, is_right)| *is_right).count();
                tries.last()?.0.checked_add_days(chrono::Days::new(1 << right.min(8)))
            };
            quizzes.iter().map(due).collect()
        }

        pub fn shared(&self) -> Shared {
            Shared::default()
        }

        pub fn timed_study(&self, _rule: DayRule, _first: NaiveDate, _last: NaiveDate) -> Vec<TimedStudy> {
            Vec::new()
        }

        pub fn goals_today(&self, _rule: DayRule) -> Vec<f64> {
            Vec::new()
        }

        pub fn topic(&self, _id: &str) -> Option<(String, String)> {
            None
        }

        pub fn topic_card(&self, _id: &str) -> Option<(TopicCard, String)> {
            None
        }

        pub fn write_note(&self, _id: &str, _text: &str) -> Result<()> {
            Ok(())
        }

        pub fn take_replaced(&self) -> Vec<ReplacedNote> {
            Vec::new()
        }

        pub fn ids_of_topic(&self, _id: &str) -> BTreeSet<String> {
            BTreeSet::new()
        }

        pub fn find_topics(&self, _text: &str, _limit: usize) -> Vec<TopicCard> {
            Vec::new()
        }

        pub fn texts(&self, _is_wanted: impl Fn(&str) -> bool) -> Vec<Noted> {
            Vec::new()
        }

        pub fn quiz_topics(&self, _ids: &[String]) -> Vec<String> {
            Vec::new()
        }

        pub fn resource_title(&self, _id: &str) -> Option<String> {
            None
        }

        pub fn day(&self, _span: Span) -> Result<StemDay> {
            Ok(StemDay::default())
        }

        pub fn xp(&self) -> Option<Xp> {
            None
        }

        pub fn xp_by_day(&self, _rule: DayRule) -> BTreeMap<NaiveDate, f64> {
            BTreeMap::new()
        }

        pub fn forget_deleted_logs(&self, _now: chrono::DateTime<chrono::Utc>) -> Result<()> {
            Ok(())
        }

        pub fn pictures(&self) -> Option<BTreeSet<String>> {
            None
        }

        pub fn checkpoint(&self) {}

        pub fn pending_count(&self) -> i64 {
            0
        }

        pub fn forget_repository(&self) -> Result<()> {
            Ok(())
        }

        pub(crate) async fn sync<R: Remote>(&self, _uploads: &Path, _remote: &R, _files: &HashMap<String, String>) -> Result<Report> {
            Ok(Report::default())
        }

        pub fn backup(&self) -> Result<Option<Vec<u8>>> {
            Ok(None)
        }

        pub(crate) fn read_backup(&self, _bytes: &[u8]) -> Result<Copy> {
            Ok(Copy)
        }

        pub fn backup_logs(&self, _backup: &Copy) -> Result<serde_json::Value> {
            Ok(serde_json::json!([]))
        }

        pub fn bring_back(&self, _backup: &Copy, _ids: &BTreeSet<String>) -> Result<usize> {
            Err(crate::bring_back::nothing_found())
        }

        pub(crate) fn restore(&self, _copy: Copy, _before: &Path) -> Result<()> {
            Ok(())
        }
    }
}
