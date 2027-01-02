//! The topics of a new database. All computers give them the same IDs, so a sync does not double
//! them. Never change the IDs. Add new fields at the end of a list. `skills.rs` has the topics below the
//! fields.
use crate::model::Topic;
use crate::skills;

const SUBJECTS: [(&str, &str, &[&str]); 4] = [
    (
        "Math",
        "#3b82f6",
        &[
            "Algebra", "Functions", "Geometry", "Trigonometry", "Combinatorics", "Probability and statistics",
            "Sequences", "Calculus", "Number theory",
            "Sets and logic", "Vectors", "Complex numbers", "Infinite series", "Linear algebra",
            "Multivariable calculus", "Vector calculus", "Differential equations", "Fourier and Laplace transforms",
            "Numerical methods",
        ],
    ),
    (
        "Physics",
        "#f97316",
        &[
            "Kinematics", "Dynamics", "Energy and momentum", "Gravitation", "Fluids", "Thermodynamics",
            "Waves and sound", "Optics", "Electricity", "Magnetism", "Modern physics",
        ],
    ),
    (
        "Chemistry",
        "#a855f7",
        &[
            "Atomic structure", "Periodic table", "Bonding", "Stoichiometry", "Gases", "Solutions", "Thermochemistry",
            "Kinetics", "Chemical equilibrium", "Acids and bases", "Electrochemistry", "Organic chemistry",
        ],
    ),
    (
        "Biology",
        "#22c55e",
        &[
            "Cell biology", "Biochemistry", "Genetics", "Evolution", "Ecology", "Human physiology", "Plant biology",
            "Microbiology",
        ],
    ),
];

fn topic(id: String, name: &str, parent: Option<String>, color: Option<&str>, order: usize) -> Topic {
    Topic {
        id,
        name: name.into(),
        parents: parent.into_iter().collect(),
        color: color.map(String::from),
        order: order as i64,
        archived: false,
        deleted: false,
        merged_into: None,
        other: Default::default(),
    }
}

fn id_of(subject: usize, field: usize) -> String {
    format!("57e0{subject:010}{field:010}")
}

/// The ID of a field of the app, for a host that knows only its name.
pub fn field_id(subject: &str, field: &str) -> Option<String> {
    let place = SUBJECTS.iter().position(|(name, ..)| *name == subject)?;
    let field = SUBJECTS[place].2.iter().position(|name| *name == field)?;
    Some(id_of(place + 1, field + 1))
}

pub fn topics() -> Vec<Topic> {
    let mut topics = Vec::new();
    for (subject, (name, color, fields)) in (1..).zip(SUBJECTS) {
        topics.push(topic(id_of(subject, 0), name, None, Some(color), subject));
        for (field, field_name) in (1..).zip(fields) {
            let id = id_of(subject, field);
            topics.push(topic(id.clone(), field_name, Some(id_of(subject, 0)), None, field));
            let skills = skills::all().filter(|skill| skill.subject == name && skill.field == *field_name);
            topics.extend((1..).zip(skills).map(|(order, skill)| topic(skill.id.clone(), skill.name, Some(id.clone()), None, order)));
        }
    }
    topics
}
