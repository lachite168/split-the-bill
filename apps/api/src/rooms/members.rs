use crate::{
    AppState,
    error::{ApiError, ErrorBody},
};
use axum::{
    Json,
    extract::{State, rejection::JsonRejection},
    http::StatusCode,
};
use serde::Deserialize;
use utoipa::ToSchema;

use super::{decode_json, storage::edit_room};
use crate::{auth::RoomAccess, ledger::Member};

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct MemberInput {
    name: String,
}

#[utoipa::path(post, path = "/rooms/{room_id}/members", tag = "members", request_body = MemberInput,
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 201, body = Member), (status = 409, body = ErrorBody)))]
pub async fn add_member(
    State(state): State<AppState>,
    access: RoomAccess,
    body: Result<Json<MemberInput>, JsonRejection>,
) -> Result<(StatusCode, Json<Member>), ApiError> {
    let input = decode_json(body)?;
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    room.ensure_editable()?;
    let member = room.add_member(input.name)?;
    room.save(&mut tx).await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(member)))
}

#[utoipa::path(put, path = "/rooms/{room_id}/members/{entity_id}", tag = "members", request_body = MemberInput,
    params(("room_id" = String, Path), ("entity_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = Member), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
pub async fn update_member(
    State(state): State<AppState>,
    access: RoomAccess,
    body: Result<Json<MemberInput>, JsonRejection>,
) -> Result<Json<Member>, ApiError> {
    let input = decode_json(body)?;
    let id = access.entity()?;
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    room.ensure_editable()?;
    room.member_name(&input.name, Some(id))?;
    let member = room
        .members
        .iter_mut()
        .find(|member| member.id == id)
        .ok_or(ApiError::NotFound)?;
    member.name = input.name;
    let member = member.clone();
    room.save(&mut tx).await?;
    tx.commit().await?;
    Ok(Json(member))
}

#[utoipa::path(delete, path = "/rooms/{room_id}/members/{entity_id}", tag = "members",
    params(("room_id" = String, Path), ("entity_id" = String, Path)), security(("bearer" = [])),
    responses((status = 204), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody)))]
pub async fn delete_member(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<StatusCode, ApiError> {
    let id = access.entity()?;
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    room.ensure_editable()?;
    let index = room
        .members
        .iter()
        .position(|member| member.id == id)
        .ok_or(ApiError::NotFound)?;
    if room
        .records
        .iter()
        .any(|record| record.input.uses_member(id))
    {
        return Err(ApiError::Conflict(
            "金銭記録に登場するメンバーは削除できません".into(),
        ));
    }
    if room.members.len() == 1 {
        return Err(ApiError::Conflict(
            "部屋には1人以上のメンバーが必要です".into(),
        ));
    }
    room.members.remove(index);
    room.save(&mut tx).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
