use std::{
    process::Stdio,
    sync::Arc,
    time::{Duration, Instant},
};

use anyhow::{Context, ensure};
use axum::{Json, extract::State};
use serde::{Deserialize, Serialize};
use tokio::{io::AsyncWriteExt, process::Command, sync::Mutex};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    AppState,
    error::{ApiError, ErrorBody},
};

const API: &str = "https://q.trap.jp/api/v3/users";
const CACHE_TTL: Duration = Duration::from_secs(60);

#[derive(Clone, Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TraqUser {
    pub id: Uuid,
    pub name: String,
    pub display_name: String,
}

impl TraqUser {
    pub fn label(&self) -> &str {
        if self.display_name.trim().is_empty() {
            &self.name
        } else {
            &self.display_name
        }
    }
}

#[derive(Deserialize)]
struct DirectoryEntry {
    #[serde(flatten)]
    user: TraqUser,
    bot: bool,
}

#[derive(Clone)]
pub struct TraqDirectory(Arc<Directory>);

enum Directory {
    Unconfigured,
    Remote {
        token: String,
        cache: Mutex<Option<(Instant, Arc<Vec<TraqUser>>)>>,
    },
    Fixed(Arc<Vec<TraqUser>>),
}

impl TraqDirectory {
    pub fn from_env(required: bool) -> anyhow::Result<Self> {
        let token = match std::env::var("TRAQ_BOT_TOKEN") {
            Ok(token) => token,
            Err(std::env::VarError::NotPresent) => String::new(),
            Err(error) => return Err(error).context("Invalid TRAQ_BOT_TOKEN"),
        };
        if token.is_empty() {
            ensure!(!required, "TRAQ_BOT_TOKEN is required on NeoShowcase");
            tracing::warn!("TRAQ_BOT_TOKEN is not set; traQ features are unavailable");
            return Ok(Self::unconfigured());
        }
        ensure!(
            token.bytes().all(|byte| byte.is_ascii_graphic()),
            "Invalid TRAQ_BOT_TOKEN"
        );
        Ok(Self(Arc::new(Directory::Remote {
            token,
            cache: Mutex::new(None),
        })))
    }

    pub fn unconfigured() -> Self {
        Self(Arc::new(Directory::Unconfigured))
    }

    pub fn is_configured(&self) -> bool {
        !matches!(&*self.0, Directory::Unconfigured)
    }

    pub fn fixed(users: Vec<TraqUser>) -> Self {
        Self(Arc::new(Directory::Fixed(Arc::new(users))))
    }

    pub async fn users(&self) -> Result<Arc<Vec<TraqUser>>, ApiError> {
        let (token, cache) = match &*self.0 {
            Directory::Unconfigured => return Err(ApiError::TraqNotConfigured),
            Directory::Fixed(users) => return Ok(users.clone()),
            Directory::Remote { token, cache } => (token, cache),
        };
        let mut cache = cache.lock().await;
        if let Some((fetched_at, users)) = &*cache
            && fetched_at.elapsed() < CACHE_TTL
        {
            return Ok(users.clone());
        }
        let users = fetch_users(token).await.map_err(|error| {
            tracing::warn!(%error, "Failed to refresh the traQ directory");
            ApiError::TraqUnavailable
        })?;
        let users = Arc::new(users);
        *cache = Some((Instant::now(), users.clone()));
        Ok(users)
    }
}

async fn fetch_users(token: &str) -> anyhow::Result<Vec<TraqUser>> {
    // The runtime image already includes curl. Pass the credential via stdin.
    let mut child = Command::new("curl")
        .args([
            "--disable",
            "--fail",
            "--silent",
            "--max-time",
            "8",
            "--max-filesize",
            "8388608",
            "--header",
            "@-",
            API,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .context("Could not start curl")?;
    child
        .stdin
        .take()
        .context("Missing curl stdin")?
        .write_all(format!("Authorization: Bearer {token}\n").as_bytes())
        .await?;
    let output = child.wait_with_output().await?;
    ensure!(
        output.status.success(),
        "traQ request failed ({})",
        output.status
    );
    let entries: Vec<DirectoryEntry> = serde_json::from_slice(&output.stdout)
        .map_err(|_| anyhow::anyhow!("Invalid traQ directory response"))?;
    Ok(entries
        .into_iter()
        .filter(|entry| !entry.bot)
        .map(|entry| entry.user)
        .collect())
}

#[utoipa::path(get, path = "/traq/users", tag = "users",
    responses((status = 200, body = Vec<TraqUser>), (status = 401, body = ErrorBody),
        (status = 503, body = ErrorBody)))]
pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<TraqUser>>, ApiError> {
    Ok(Json(state.traq.users().await?.as_ref().clone()))
}
