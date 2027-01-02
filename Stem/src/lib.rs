//! STEM study tracking: topics, resources, logs, and exercises. It has a database of its own
//! (`stem.db`) and never reads the database of the language tracker. `Server/` mounts `router` at
//! `/api/stem`, and it runs the sync and the backups of both databases.
mod api;
mod backups;
mod cards;
#[cfg(test)]
mod contract;
mod day;
mod error;
mod exercises;
mod export;
mod goals;
mod hours;
mod input;
mod insights;
mod logs;
mod mastery;
mod matching;
mod mentions;
mod model;
mod notes;
mod path;
mod practice;
mod problems;
mod resources;
mod reviews;
mod scheduler;
mod seeds;
mod skills;
mod stats;
mod store;
mod topics;
mod views;
mod wrapped;
mod xp;

pub use api::{router, Stem};
pub use day::{Moments, ReviewSession};
pub use goals::TimedStudy;
pub use mentions::{Noted, Source, TopicCard};
pub use error::{report_errors_to, Error, Result};
pub use reviews::{ClockOf, DayOf, QuizAnswer};
pub use seeds::field_id;
pub use skills::id_of_app as skill_id;
pub use stats::{LanguageStudy, StudyDay};
pub use store::{ReplacedNote, Store, SCHEMA_VERSION};
pub use wrapped::LevelOf;
pub use xp::{TopicXp, Xp};
