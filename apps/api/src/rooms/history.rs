use axum::{Extension, Json, extract::State};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::AnyConnection;
use utoipa::ToSchema;
use uuid::Uuid;

use super::storage::RoomSummary;
use crate::{
    AppState, auth,
    database::Database,
    error::{ApiError, ErrorBody},
    traq::TraqUser,
};

#[derive(Serialize, ToSchema)]
pub struct VisitedRoom {
    room: RoomSummary,
    last_opened: DateTime<Utc>,
}

#[derive(Deserialize, ToSchema)]
pub struct LegacyRoom {
    room_id: String,
    token: Option<String>,
    last_opened: DateTime<Utc>,
    room: RoomSummary,
}

#[derive(Deserialize, ToSchema)]
pub struct ImportHistory {
    user_id: Uuid,
    entries: Vec<LegacyRoom>,
}

#[derive(Serialize, ToSchema)]
pub struct ImportResult {
    room_ids: Vec<String>,
    requires_password: usize,
}

#[utoipa::path(get, path = "/me/rooms", tag = "rooms",
    responses((status = 200, body = Vec<VisitedRoom>), (status = 401, body = ErrorBody)))]
pub async fn list(
    State(state): State<AppState>,
    Extension(user): Extension<TraqUser>,
) -> Result<Json<Vec<VisitedRoom>>, ApiError> {
    let rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT COALESCE(
             CASE WHEN h.expires_at > 0 THEN CAST(JSON_EXTRACT(r.data, '$.summary') AS CHAR) END,
             h.legacy_summary
         ), h.last_opened
         FROM user_room_history h LEFT JOIN rooms r ON r.id = h.room_id
         WHERE h.traq_user_id = ? AND (h.legacy_summary IS NOT NULL OR (h.expires_at > 0 AND r.id IS NOT NULL))
         ORDER BY h.last_opened DESC, h.room_id",
    )
    .bind(user.id.to_string())
    .fetch_all(state.db.pool())
    .await?;
    let visits = rows
        .into_iter()
        .map(|(data, last_opened)| {
            Ok(VisitedRoom {
                room: serde_json::from_str(&data).map_err(anyhow::Error::from)?,
                last_opened: DateTime::from_timestamp(last_opened, 0)
                    .ok_or_else(|| anyhow::anyhow!("Invalid room history timestamp"))?,
            })
        })
        .collect::<Result<Vec<_>, ApiError>>()?;
    Ok(Json(visits))
}

#[utoipa::path(post, path = "/me/rooms/import", tag = "rooms",
    request_body = ImportHistory,
    responses((status = 200, body = ImportResult), (status = 401, body = ErrorBody),
        (status = 409, body = ErrorBody)))]
pub async fn import(
    State(state): State<AppState>,
    Extension(user): Extension<TraqUser>,
    Json(input): Json<ImportHistory>,
) -> Result<Json<ImportResult>, ApiError> {
    if input.user_id != user.id {
        return Err(ApiError::Conflict(
            "ログイン中のtraQユーザーが変わりました。画面を開き直してください".into(),
        ));
    }
    if input.entries.len() > 100 {
        return Err(ApiError::Validation(
            "一度に取り込める部屋は100件までです".into(),
        ));
    }
    let now = Utc::now().timestamp();
    let user_id = user.id.to_string();
    let mut imported = Vec::new();
    let mut requires_password = 0;
    let mut tx = state.db.begin_write().await?;
    for mut entry in input.entries {
        let Ok(room_id) = auth::normalize_room_id(&entry.room_id) else {
            continue;
        };
        if crate::ledger::validate_text(&entry.room.name, "部屋名", 32, true, false).is_err() {
            continue;
        }
        let active = if let Some(token) = entry
            .token
            .as_deref()
            .filter(|token| auth::valid_token(token))
        {
            let hash = auth::token_hash(token);
            sqlx::query(
                "UPDATE room_sessions SET traq_user_id = ?
                 WHERE token_hash = ? AND room_id = ? AND traq_user_id IS NULL AND expires_at > ?",
            )
            .bind(&user_id)
            .bind(&hash)
            .bind(&room_id)
            .bind(now)
            .execute(&mut *tx)
            .await?;
            sqlx::query_scalar::<_, i64>(
                "SELECT expires_at FROM room_sessions
                 WHERE token_hash = ? AND room_id = ? AND traq_user_id = ? AND expires_at > ?",
            )
            .bind(&hash)
            .bind(&room_id)
            .bind(&user_id)
            .bind(now)
            .fetch_optional(&mut *tx)
            .await?
        } else {
            None
        };
        entry.room.id.clone_from(&room_id);
        let summary = serde_json::to_string(&entry.room).map_err(anyhow::Error::from)?;
        remember(
            &state.db,
            &mut tx,
            user.id,
            &room_id,
            entry.last_opened.timestamp().min(now),
            active.unwrap_or(0),
            Some(&summary),
        )
        .await?;
        if active.is_none()
            && sqlx::query_scalar::<_, i64>(
                "SELECT expires_at FROM user_room_history WHERE traq_user_id = ? AND room_id = ?",
            )
            .bind(&user_id)
            .bind(&room_id)
            .fetch_one(&mut *tx)
            .await?
                <= now
        {
            requires_password += 1;
        }
        imported.push(room_id);
    }
    tx.commit().await?;
    Ok(Json(ImportResult {
        room_ids: imported,
        requires_password,
    }))
}

pub async fn remember(
    db: &Database,
    connection: &mut AnyConnection,
    user: Uuid,
    room: &str,
    opened: i64,
    expires: i64,
    legacy_summary: Option<&str>,
) -> Result<(), ApiError> {
    let statement = if db.lock_rows() {
        "INSERT INTO user_room_history (traq_user_id, room_id, last_opened, expires_at, legacy_summary) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE last_opened = GREATEST(last_opened, VALUES(last_opened)),
         expires_at = GREATEST(expires_at, VALUES(expires_at)),
         legacy_summary = COALESCE(legacy_summary, VALUES(legacy_summary))"
    } else {
        "INSERT INTO user_room_history (traq_user_id, room_id, last_opened, expires_at, legacy_summary) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(traq_user_id, room_id) DO UPDATE SET last_opened = MAX(last_opened, excluded.last_opened),
         expires_at = MAX(expires_at, excluded.expires_at),
         legacy_summary = COALESCE(legacy_summary, excluded.legacy_summary)"
    };
    sqlx::query(statement)
        .bind(user.to_string())
        .bind(room)
        .bind(opened)
        .bind(expires)
        .bind(legacy_summary)
        .execute(connection)
        .await?;
    Ok(())
}
