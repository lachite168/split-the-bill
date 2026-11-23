use std::{
    collections::HashMap,
    net::IpAddr,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tokio::sync::Semaphore;

use crate::error::ApiError;

const WINDOW: Duration = Duration::from_secs(60);
const PER_ROOM: u16 = 30;
const PER_SOURCE: u16 = 120;
const TOTAL_JOINS: u16 = 4096;
const CONCURRENT_HASHES: usize = 4;

#[derive(Clone)]
pub(crate) struct PasswordLimits {
    attempts: Arc<Mutex<JoinAttempts>>,
    hashes: Arc<Semaphore>,
}

impl Default for PasswordLimits {
    fn default() -> Self {
        Self {
            attempts: Arc::new(Mutex::new(JoinAttempts::new(Instant::now()))),
            hashes: Arc::new(Semaphore::new(CONCURRENT_HASHES)),
        }
    }
}

impl PasswordLimits {
    pub(crate) fn check_join(&self, room: &str, source: Option<IpAddr>) -> Result<(), ApiError> {
        let mut attempts = self.attempts.lock().expect("join attempts lock poisoned");
        attempts.admit(room, source.map(|ip| ip.to_canonical()), Instant::now())
    }

    pub(super) async fn hash<T: Send + 'static>(
        &self,
        task: impl FnOnce() -> T + Send + 'static,
    ) -> Result<T, ApiError> {
        let permit = self
            .hashes
            .clone()
            .try_acquire_owned()
            .map_err(|_| ApiError::TooManyRequests { retry_after: 1 })?;
        Ok(tokio::task::spawn_blocking(move || {
            // The work may outlive its HTTP request if the client disconnects.
            let _permit = permit;
            task()
        })
        .await
        .map_err(anyhow::Error::from)?)
    }
}

struct JoinAttempts {
    expires_at: Instant,
    rooms: HashMap<String, u16>,
    sources: HashMap<IpAddr, u16>,
    total: u16,
}

impl JoinAttempts {
    fn new(now: Instant) -> Self {
        Self {
            expires_at: now + WINDOW,
            rooms: HashMap::new(),
            sources: HashMap::new(),
            total: 0,
        }
    }

    fn admit(&mut self, room: &str, source: Option<IpAddr>, now: Instant) -> Result<(), ApiError> {
        if now >= self.expires_at {
            *self = Self::new(now);
        }
        let room_attempts = self.rooms.get(room).copied().unwrap_or_default();
        let source_attempts = source.and_then(|ip| self.sources.get(&ip)).copied();
        // The total also bounds the number of distinct keys retained in a window.
        if room_attempts >= PER_ROOM
            || source_attempts.unwrap_or_default() >= PER_SOURCE
            || self.total >= TOTAL_JOINS
        {
            return Err(ApiError::TooManyRequests {
                retry_after: self.expires_at.duration_since(now).as_secs_f64().ceil() as u64,
            });
        }
        *self.rooms.entry(room.to_owned()).or_default() += 1;
        if let Some(ip) = source {
            *self.sources.entry(ip).or_default() += 1;
        }
        self.total += 1;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    #[test]
    fn limits_are_scoped_and_expire() {
        let start = Instant::now();
        let source = Some(Ipv4Addr::LOCALHOST.into());
        let other = Some(Ipv4Addr::new(192, 0, 2, 1).into());
        let mut attempts = JoinAttempts::new(start);
        for _ in 0..PER_ROOM {
            attempts.admit("same-room", source, start).unwrap();
        }
        assert!(matches!(
            attempts.admit("same-room", other, start),
            Err(ApiError::TooManyRequests { retry_after: 60 })
        ));
        for i in PER_ROOM..PER_SOURCE {
            attempts.admit(&format!("room-{i}"), source, start).unwrap();
        }
        assert!(attempts.admit("different-room", source, start).is_err());
        attempts.admit("different-room", other, start).unwrap();
        attempts.admit("same-room", source, start + WINDOW).unwrap();
    }

    #[tokio::test]
    async fn rejects_hashes_when_all_workers_are_busy() {
        let limits = PasswordLimits::default();
        let permits = limits
            .hashes
            .clone()
            .acquire_many_owned(CONCURRENT_HASHES as u32)
            .await
            .unwrap();
        assert!(matches!(
            limits.hash(|| ()).await,
            Err(ApiError::TooManyRequests { retry_after: 1 })
        ));
        drop(permits);
        assert_eq!(limits.hash(|| 42).await.unwrap(), 42);
    }
}
