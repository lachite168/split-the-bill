use crate::{
    AppState,
    error::{ApiError, ErrorBody},
};
use axum::{
    Extension, Json,
    extract::{State, rejection::JsonRejection},
};
use serde::Deserialize;
use utoipa::ToSchema;

use super::{
    decode_json,
    storage::{ArchiveEvent, RoomSummary, edit_room},
};
use crate::{
    auth::{self, PasswordLimits, RoomAccess},
    ledger::{self, SettlementStatus},
};
use chrono::Utc;

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct RoomSettings {
    name: String,
    /// Omit to keep the current password.
    password: Option<String>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct ArchiveInput {
    archived: bool,
    /// Must be true to archive a room whose balance is unsettled.
    #[serde(default)]
    confirm_unsettled: bool,
}

#[utoipa::path(put, path = "/rooms/{room_id}/settings", tag = "rooms", request_body = RoomSettings,
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RoomSummary), (status = 409, body = ErrorBody),
        (status = 429, body = ErrorBody, headers(("Retry-After" = u64)))))]
pub(crate) async fn settings(
    State(state): State<AppState>,
    Extension(limits): Extension<PasswordLimits>,
    access: RoomAccess,
    body: Result<Json<RoomSettings>, JsonRejection>,
) -> Result<Json<RoomSummary>, ApiError> {
    let input = decode_json(body)?;
    ledger::validate_text(&input.name, "部屋名", 32, true, false)?;
    let hash = match input.password {
        Some(password) => Some(auth::hash_password(&limits, password).await?),
        None => None,
    };
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    room.ensure_editable()?;
    room.summary.name = input.name;
    room.save(&mut tx).await?;
    if let Some(hash) = hash {
        sqlx::query("UPDATE rooms SET password_hash = ? WHERE id = ?")
            .bind(hash)
            .bind(&access.id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(Json(room.summary))
}

#[utoipa::path(put, path = "/rooms/{room_id}/archive", tag = "rooms", request_body = ArchiveInput,
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RoomSummary), (status = 409, body = ErrorBody)))]
pub async fn archive(
    State(state): State<AppState>,
    access: RoomAccess,
    body: Result<Json<ArchiveInput>, JsonRejection>,
) -> Result<Json<RoomSummary>, ApiError> {
    let input = decode_json(body)?;
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    if input.archived != room.summary.archived_at.is_some() {
        if input.archived
            && !input.confirm_unsettled
            && matches!(room.ledger()?.status, SettlementStatus::Pending)
        {
            return Err(ApiError::Conflict(
                "未精算の残高があります。確認してからアーカイブしてください".into(),
            ));
        }
        let at = Utc::now();
        room.summary.archived_at = input.archived.then_some(at);
        room.archive_history.push(ArchiveEvent {
            archived: input.archived,
            at,
        });
        room.save(&mut tx).await?;
    }
    tx.commit().await?;
    Ok(Json(room.summary))
}
