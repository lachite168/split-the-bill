mod limits;

pub(crate) use limits::PasswordLimits;

use crate::{AppState, error::ApiError};
use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{
        SaltString,
        rand_core::{OsRng, RngCore},
    },
};
use axum::{
    extract::{FromRequestParts, Path},
    http::{header::AUTHORIZATION, request::Parts},
};
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::AnyConnection;
use utoipa::ToSchema;

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct PasswordInput {
    pub password: String,
}

#[derive(Serialize, ToSchema)]
pub struct SessionExpiry {
    pub expires_at: DateTime<Utc>,
}

pub fn normalize_room_id(value: &str) -> Result<String, ApiError> {
    validate_code(value, "部屋ID")?;
    Ok(value.to_ascii_lowercase())
}

fn validate_code(value: &str, label: &str) -> Result<(), ApiError> {
    if !(4..=32).contains(&value.len())
        || !value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
    {
        return Err(ApiError::Validation(format!(
            "{label}は半角英数字・ハイフン・アンダースコアの4〜32文字で入力してください"
        )));
    }
    Ok(())
}

pub(crate) async fn hash_password(
    limits: &PasswordLimits,
    password: String,
) -> Result<String, ApiError> {
    validate_code(&password, "パスワード")?;
    Ok(limits
        .hash(move || {
            Argon2::default()
                .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng))
                .map(|hash| hash.to_string())
                .map_err(|error| anyhow::anyhow!("{error}"))
        })
        .await??)
}

pub(crate) async fn verify_password(
    limits: &PasswordLimits,
    password: String,
    hash: Option<String>,
) -> Result<(), ApiError> {
    validate_code(&password, "パスワード")?;
    let verified = limits
        .hash(move || {
            let Some(hash) = hash else {
                let _ = Argon2::default()
                    .hash_password(password.as_bytes(), &SaltString::generate(&mut OsRng));
                return false;
            };
            PasswordHash::new(&hash).is_ok_and(|hash| {
                Argon2::default()
                    .verify_password(password.as_bytes(), &hash)
                    .is_ok()
            })
        })
        .await?;
    if verified {
        Ok(())
    } else {
        Err(ApiError::Unauthorized)
    }
}

fn token_hash(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

fn expires_at(now: DateTime<Utc>) -> DateTime<Utc> {
    now + Duration::days(30)
}

pub async fn new_session(
    db: &mut AnyConnection,
    room_id: &str,
) -> Result<(String, DateTime<Utc>), ApiError> {
    let mut bytes = [0_u8; 32];
    OsRng
        .try_fill_bytes(&mut bytes)
        .map_err(|e| anyhow::anyhow!("{e}"))?;
    let token = hex::encode(bytes);
    let now = Utc::now();
    let expiry = expires_at(now);
    sqlx::query("DELETE FROM room_sessions WHERE room_id = ? AND expires_at <= ?")
        .bind(room_id)
        .bind(now.timestamp())
        .execute(&mut *db)
        .await?;
    sqlx::query("INSERT INTO room_sessions (token_hash, room_id, expires_at) VALUES (?, ?, ?)")
        .bind(token_hash(&token))
        .bind(room_id)
        .bind(expiry.timestamp())
        .execute(&mut *db)
        .await?;
    Ok((token, expiry))
}

#[derive(Deserialize)]
pub struct RoomPath {
    pub room_id: String,
    pub entity_id: Option<String>,
}

pub struct RoomAccess {
    pub id: String,
    pub entity_id: Option<String>,
    hash: String,
}

impl FromRequestParts<AppState> for RoomAccess {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let Path(path) = Path::<RoomPath>::from_request_parts(parts, state)
            .await
            .map_err(|_| ApiError::NotFound)?;
        let id = normalize_room_id(&path.room_id)?;
        let authorization = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|header| header.to_str().ok())
            .and_then(|header| header.split_once(' '))
            .filter(|(scheme, token)| scheme.eq_ignore_ascii_case("bearer") && token.len() == 64)
            .map(|(_, token)| token)
            .ok_or(ApiError::Unauthorized)?;
        let hash = token_hash(authorization);
        let valid = sqlx::query(
            "SELECT 1 FROM room_sessions WHERE token_hash = ? AND room_id = ? AND expires_at > ?",
        )
        .bind(&hash)
        .bind(&id)
        .bind(Utc::now().timestamp())
        .fetch_optional(state.db.pool())
        .await?;
        if valid.is_none() {
            return Err(ApiError::Unauthorized);
        }
        Ok(Self {
            id,
            entity_id: path.entity_id,
            hash,
        })
    }
}

impl RoomAccess {
    pub fn entity(&self) -> Result<&str, ApiError> {
        self.entity_id.as_deref().ok_or(ApiError::NotFound)
    }

    pub async fn renew(&self, state: &AppState) -> Result<SessionExpiry, ApiError> {
        let now = Utc::now();
        let deadline = expires_at(now).timestamp();
        let mut tx = state.db.begin_write().await?;
        sqlx::query("UPDATE room_sessions SET expires_at = ? WHERE token_hash = ? AND room_id = ? AND expires_at > ? AND expires_at < ?")
            .bind(deadline).bind(&self.hash).bind(&self.id).bind(now.timestamp()).bind(deadline)
            .execute(&mut *tx).await?;
        let expires_at: i64 = sqlx::query_scalar(
            "SELECT expires_at FROM room_sessions WHERE token_hash = ? AND room_id = ? AND expires_at > ?",
        ).bind(&self.hash).bind(&self.id).bind(now.timestamp())
            .fetch_optional(&mut *tx).await?.ok_or(ApiError::Unauthorized)?;
        tx.commit().await?;
        let expires_at = DateTime::from_timestamp(expires_at, 0)
            .ok_or_else(|| anyhow::anyhow!("invalid session timestamp"))?;
        Ok(SessionExpiry { expires_at })
    }
}
