//! The skills of STEM that the quizzes train. An own quiz names its skill, or takes the one of the quiz
//! that holds it. The quizzes of the app are not in the database, so `data/quiz-skills.json` has theirs.
//! `Frontend/src/quiz/generators/skills.test.ts` writes this file.
use std::collections::BTreeMap;
use std::sync::LazyLock;

use chrono::{DateTime, Utc};

use crate::quizzes::{nearest, read_moment};
use crate::stem;
use crate::store::{Kind, Store};

type SubjectSkills = BTreeMap<String, BTreeMap<String, Vec<String>>>;

/// The quizzes of the app by their IDs, with the IDs of their skills.
static OF_APP: LazyLock<BTreeMap<String, &'static str>> = LazyLock::new(|| {
    let subjects: SubjectSkills = serde_json::from_str(include_str!("data/quiz-skills.json")).expect("a test reads quiz-skills.json");
    let mut found = BTreeMap::new();
    for (subject, skills) in subjects {
        for (key, quizzes) in skills {
            let Some(skill) = stem::skill_id(&subject, &key) else { continue };
            found.extend(quizzes.into_iter().map(|quiz| (quiz, skill)));
        }
    }
    found
});

/// The ID of the skill of each quiz that has one.
pub fn all(store: &Store) -> BTreeMap<&str, &str> {
    let own = store.documents(Kind::QuizDeck).filter_map(|deck| Some((deck["_id"].as_str()?, nearest(store, deck, "skill")?)));
    OF_APP.iter().map(|(quiz, skill)| (quiz.as_str(), *skill)).chain(own).collect()
}

/// An answer in a quiz that has a skill.
pub struct Answer {
    pub skill: String,
    pub date: DateTime<Utc>,
    pub is_right: bool,
}

/// All answers of the reports, by the skills that the quizzes have now.
pub fn answers(store: &Store) -> Vec<Answer> {
    let skills = all(store);
    let mut found = Vec::new();
    for report in store.documents(Kind::QuizReport) {
        let Some(date) = read_moment(&report["endedAt"]) else { continue };
        for answer in report["answers"].as_array().into_iter().flatten() {
            if let Some(skill) = answer["deckId"].as_str().and_then(|quiz| skills.get(quiz)) {
                found.push(Answer { skill: skill.to_string(), date, is_right: answer["right"] == true });
            }
        }
    }
    found
}

#[cfg(all(test, feature = "stem"))]
mod tests {
    use super::*;

    #[test]
    fn each_skill_of_the_file_is_on_the_map() {
        let subjects: SubjectSkills = serde_json::from_str(include_str!("data/quiz-skills.json")).unwrap();
        for (subject, skills) in &subjects {
            for key in skills.keys() {
                assert!(stem::skill_id(subject, key).is_some(), "{subject} has no skill {key}");
            }
        }
        assert!(OF_APP.len() > 700);
    }
}
