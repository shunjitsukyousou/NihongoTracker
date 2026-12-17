//! Compares the rules with results of the TypeScript server.
use nihongotracker::day::DayRule;
use nihongotracker::level::{level_for_xp, xp_for_level};
use nihongotracker::log::{date_text, parse_date, XpBreakdown};
use nihongotracker::xp::{compute, median, rough_minutes, weighted_median, Amounts, Context};
use serde_json::Value;

fn rules() -> Value {
    serde_json::from_str(include_str!("fixtures/rules.json")).unwrap()
}

fn rows<'a>(rules: &'a Value, name: &str) -> &'a Vec<Value> {
    let rows = rules[name].as_array().unwrap();
    assert!(rows.len() >= 300, "{name} has cases");
    rows
}

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() < 1e-9
}

#[test]
fn xp_is_the_same() {
    let rules = rules();
    for case in rows(&rules, "xp") {
        let (input, context) = (&case["input"], &case["context"]);
        let amounts = Amounts {
            kind: input["type"].as_str().unwrap(),
            time: input["time"].as_f64(),
            chars: input["chars"].as_f64(),
            pages: input["pages"].as_f64(),
            episodes: input["episodes"].as_f64(),
        };
        let (xp, breakdown) = compute(&amounts, &Context {
            speed: context["personalSpeedCph"].as_f64(),
            difficulty: context["difficulty"].as_f64(),
            category_level: context["categoryLevel"].as_f64().unwrap(),
            consumed_difficulty: context["consumedDifficulty"].as_f64(),
            comfort: context["comfortAt"].as_f64(),
        });
        assert_eq!(Some(xp), case["xp"].as_i64(), "{case}");
        let expected: XpBreakdown = serde_json::from_value(case["breakdown"].clone()).unwrap();
        assert_eq!(breakdown, expected, "{case}");
        assert!(close(rough_minutes(&amounts), case["minutes"].as_f64().unwrap()), "{case}");
    }
}

#[test]
fn levels_are_the_same() {
    let rules = rules();
    for row in rows(&rules, "levels") {
        assert_eq!(Some(xp_for_level(row[0].as_i64().unwrap())), row[1].as_i64(), "level {row}");
    }
    for row in rows(&rules, "xpValues") {
        assert_eq!(Some(level_for_xp(row[0].as_i64().unwrap())), row[1].as_i64(), "xp {row}");
    }
}

#[test]
fn days_are_the_same() {
    let rules = rules();
    for row in rows(&rules, "days") {
        let rule = DayRule::new(row[1].as_str().unwrap(), row[2].as_i64().unwrap());
        let day = rule.day_of(parse_date(row[0].as_str().unwrap()).unwrap());
        assert_eq!(day.to_string(), row[3], "{row}");
        assert_eq!(date_text(&rule.start_of(day)), row[4], "{row}");
    }
}

#[test]
fn medians_are_the_same() {
    let rules = rules();
    for row in rows(&rules, "medians") {
        let samples: Vec<(f64, f64)> = serde_json::from_value(row[0].clone()).unwrap();
        assert_eq!(weighted_median(samples.clone()), row[1].as_f64(), "{row}");
        assert_eq!(median(samples.iter().map(|sample| sample.0).collect()), row[2].as_f64(), "{row}");
    }
}
