//! The topics of a new database. All computers give them the same IDs, so a sync does not double
//! them. Never change the IDs. Add new fields at the end of a list.
use crate::model::Topic;

const SUBJECTS: [(&str, &str, &[&str]); 4] = [
    (
        "Math",
        "#3b82f6",
        &[
            "Algebra", "Functions", "Geometry", "Trigonometry", "Combinatorics", "Probability and statistics",
            "Sequences", "Calculus", "Number theory",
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

fn topic(subject: usize, field: usize, name: &str, color: Option<&str>) -> Topic {
    let id = |field: usize| format!("57e0{subject:010}{field:010}");
    Topic {
        id: id(field),
        name: name.into(),
        parents: if field == 0 { Vec::new() } else { vec![id(0)] },
        color: color.map(String::from),
        order: if field == 0 { subject } else { field } as i64,
        archived: false,
        deleted: false,
        merged_into: None,
        field_times: Default::default(),
        other: Default::default(),
    }
}

pub fn topics() -> Vec<Topic> {
    let mut topics = Vec::new();
    for (subject, (name, color, fields)) in (1..).zip(SUBJECTS) {
        topics.push(topic(subject, 0, name, Some(color)));
        topics.extend((1..).zip(fields).map(|(field, name)| topic(subject, field, name, None)));
    }
    topics
}
