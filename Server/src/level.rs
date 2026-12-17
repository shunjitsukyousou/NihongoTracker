const XP_VAR: f64 = 0.07;
const XP_DIFF: f64 = 1.75;

pub fn continuous_level(xp: f64) -> f64 {
    if xp <= 0.0 {
        return 0.0;
    }
    xp.powf(1.0 / XP_DIFF) * XP_VAR
}

pub fn level_for_xp(xp: i64) -> i64 {
    continuous_level(xp as f64).floor() as i64
}

pub fn xp_for_level(level: i64) -> i64 {
    (level as f64 / XP_VAR).powf(XP_DIFF).floor() as i64
}
