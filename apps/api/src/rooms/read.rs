use super::storage::{ArchiveEvent, Room, RoomSummary};
use crate::{
    AppState,
    auth::RoomAccess,
    error::{ApiError, ErrorBody},
    ledger::{Ledger, Member, Record},
};
use axum::{Json, extract::State};
use serde::Serialize;
use utoipa::ToSchema;

#[derive(Serialize, ToSchema)]
pub struct RoomView {
    room: RoomSummary,
    members: Vec<Member>,
    records: Vec<Record>,
    archive_history: Vec<ArchiveEvent>,
    ledger: Ledger,
}

#[utoipa::path(get, path = "/rooms/{room_id}", tag = "rooms",
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RoomView), (status = 401, body = ErrorBody)))]
pub async fn get_room(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<Json<RoomView>, ApiError> {
    let mut room = Room::load(&mut *state.db.pool().acquire().await?, &access.id, false).await?;
    let users = state.traq.users().await?;
    for member in &mut room.members {
        if let Some(user) = users.iter().find(|user| Some(user.id) == member.traq_id) {
            member.link_traq(user);
        }
    }
    let ledger = room.ledger()?;
    Ok(Json(RoomView {
        room: room.summary,
        members: room.members,
        records: room.records.into_iter().rev().collect(),
        archive_history: room.archive_history.into_iter().rev().collect(),
        ledger,
    }))
}

#[utoipa::path(get, path = "/rooms/{room_id}/summary", tag = "rooms",
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RoomSummary), (status = 401, body = ErrorBody)))]
pub async fn summary(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<Json<RoomSummary>, ApiError> {
    let data: String = sqlx::query_scalar(
        "SELECT CAST(JSON_EXTRACT(data, '$.summary') AS CHAR) FROM rooms WHERE id = ?",
    )
    .bind(&access.id)
    .fetch_one(state.db.pool())
    .await?;
    Ok(Json(
        serde_json::from_str(&data).map_err(anyhow::Error::from)?,
    ))
}
