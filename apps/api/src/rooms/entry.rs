use crate::{
    AppState,
    error::{ApiError, ErrorBody},
};
use axum::{
    Extension, Json,
    extract::{ConnectInfo, Path, State, rejection::JsonRejection},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use super::{
    decode_json,
    storage::{Room, RoomSummary, edit_room},
};
use crate::auth::{self, PasswordInput, PasswordLimits, RoomAccess, SessionExpiry};
use crate::ledger::{self, MAX_MEMBERS};
use crate::traq::TraqUser;
use chrono::{DateTime, Utc};
use std::net::SocketAddr;
use uuid::Uuid;

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateRoom {
    /// Omit to generate a room ID. Case is ignored.
    id: Option<String>,
    name: String,
    password: String,
    members: Vec<Uuid>,
}

#[derive(Serialize, ToSchema)]
pub struct RoomSession {
    room: RoomSummary,
    token: String,
    expires_at: DateTime<Utc>,
}

#[utoipa::path(post, path = "/rooms", tag = "rooms", request_body = CreateRoom,
    responses((status = 201, body = RoomSession), (status = 400, body = ErrorBody), (status = 409, body = ErrorBody),
        (status = 429, body = ErrorBody, headers(("Retry-After" = u64)))))]
pub(crate) async fn create(
    State(state): State<AppState>,
    Extension(limits): Extension<PasswordLimits>,
    Extension(user): Extension<TraqUser>,
    body: Result<Json<CreateRoom>, JsonRejection>,
) -> Result<(StatusCode, Json<RoomSession>), ApiError> {
    let input = decode_json(body)?;
    ledger::validate_text(&input.name, "部屋名", 32, true, false)?;
    if !(1..=MAX_MEMBERS).contains(&input.members.len()) {
        return Err(ApiError::Validation(
            "メンバーを1〜100人登録してください".into(),
        ));
    }
    let custom_id = input
        .id
        .as_deref()
        .map(auth::normalize_room_id)
        .transpose()?;
    let mut room = Room {
        summary: RoomSummary {
            id: String::new(),
            name: input.name,
            created_at: Utc::now(),
            archived_at: None,
        },
        members: Vec::new(),
        records: Vec::new(),
        archive_history: Vec::new(),
    };
    let users = state.traq.users().await?;
    for id in input.members {
        let member = super::members::find_user(&users, id)?;
        room.add_member(member)?;
    }
    let hash = auth::hash_password(&limits, input.password).await?;
    let mut tx = state.db.begin_write().await?;
    loop {
        room.summary.id = custom_id
            .clone()
            .unwrap_or_else(|| format!("room-{}", &Uuid::now_v7().simple().to_string()[20..]));
        let result = sqlx::query("INSERT INTO rooms (id, password_hash, data) VALUES (?, ?, ?)")
            .bind(&room.summary.id)
            .bind(&hash)
            .bind(serde_json::to_string(&room).map_err(anyhow::Error::from)?)
            .execute(&mut *tx)
            .await;
        match result {
            Ok(_) => break,
            Err(sqlx::Error::Database(error)) if error.is_unique_violation() => {
                if custom_id.is_some() {
                    return Err(ApiError::Conflict(
                        "この部屋IDは使用されています。別のIDを入力してください".into(),
                    ));
                }
            }
            Err(error) => return Err(error.into()),
        }
    }
    let (token, expires_at) = auth::new_session(&state, &mut tx, &room.summary.id, user.id).await?;
    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(RoomSession {
            room: room.summary,
            token,
            expires_at,
        }),
    ))
}

#[utoipa::path(post, path = "/rooms/{room_id}/join", tag = "rooms",
    params(("room_id" = String, Path)), request_body = PasswordInput,
    responses((status = 200, body = RoomSession), (status = 401, body = ErrorBody),
        (status = 429, body = ErrorBody, headers(("Retry-After" = u64)))))]
pub(crate) async fn join(
    State(state): State<AppState>,
    Extension(limits): Extension<PasswordLimits>,
    source: Option<Extension<ConnectInfo<SocketAddr>>>,
    Extension(user): Extension<TraqUser>,
    Path(room_id): Path<String>,
    body: Result<Json<PasswordInput>, JsonRejection>,
) -> Result<Json<RoomSession>, ApiError> {
    let id = auth::normalize_room_id(&room_id)?;
    let input = decode_json(body)?;
    limits.check_join(&id, source.map(|Extension(ConnectInfo(peer))| peer.ip()))?;
    let password_hash: Option<String> =
        sqlx::query_scalar("SELECT password_hash FROM rooms WHERE id = ?")
            .bind(&id)
            .fetch_optional(state.db.pool())
            .await?;
    auth::verify_password(&limits, input.password, password_hash.clone()).await?;
    let (mut tx, room) = edit_room(&state, &id).await?;
    let current_hash: String = sqlx::query_scalar("SELECT password_hash FROM rooms WHERE id = ?")
        .bind(&id)
        .fetch_one(&mut *tx)
        .await?;
    if password_hash.as_deref() != Some(&current_hash) {
        return Err(ApiError::Unauthorized);
    }
    let (token, expires_at) = auth::new_session(&state, &mut tx, &id, user.id).await?;
    tx.commit().await?;
    Ok(Json(RoomSession {
        room: room.summary,
        token,
        expires_at,
    }))
}

#[utoipa::path(post, path = "/rooms/{room_id}/session/renew", tag = "rooms",
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = SessionExpiry), (status = 401, body = ErrorBody)))]
pub async fn renew(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<Json<SessionExpiry>, ApiError> {
    Ok(Json(access.renew(&state).await?))
}
