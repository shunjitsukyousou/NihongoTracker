//! Messages of the operating system. The desktop app shows them, because only it can.
use std::sync::Arc;

type Press = Arc<dyn Fn() + Send + Sync>;

/// A message that also shows over another program.
#[derive(Clone)]
pub struct Notice {
    pub title: String,
    pub text: String,
    /// The label of the button, and what a press does.
    pub button: Option<(String, Press)>,
}

/// Shows a message. The command-line server has none.
pub type Notifier = Arc<dyn Fn(Notice) + Send + Sync>;
