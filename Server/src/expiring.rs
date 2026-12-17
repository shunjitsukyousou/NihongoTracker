//! A map in memory that forgets old entries.
use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

pub struct Expiring<T> {
    entries: Mutex<HashMap<String, (Instant, T)>>,
    limit: usize,
}

impl<T: Clone> Expiring<T> {
    pub fn new(limit: usize) -> Self {
        Self { entries: Mutex::default(), limit }
    }

    fn entries(&self) -> MutexGuard<'_, HashMap<String, (Instant, T)>> {
        self.entries.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn get(&self, key: &str) -> Option<T> {
        self.entries().get(key).filter(|(end, _)| *end > Instant::now()).map(|(_, value)| value.clone())
    }

    /// Gets an entry and removes it, so nobody can use it again.
    pub fn take(&self, key: &str) -> Option<T> {
        let found = self.get(key);
        self.entries().remove(key);
        found
    }

    pub fn set(&self, key: String, value: T, keep: Duration) {
        let mut entries = self.entries();
        if entries.len() >= self.limit && !entries.contains_key(&key) {
            let now = Instant::now();
            entries.retain(|_, (end, _)| *end > now);
            let first = entries.iter().min_by_key(|(_, (end, _))| *end).map(|(key, _)| key.clone());
            if let Some(first) = first.filter(|_| entries.len() >= self.limit) {
                entries.remove(&first);
            }
        }
        entries.insert(key, (Instant::now() + keep, value));
    }
}
