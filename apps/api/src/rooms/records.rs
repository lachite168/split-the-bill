use crate::{
    AppState,
    error::{ApiError, ErrorBody},
};
use axum::{
    Json,
    extract::{State, rejection::JsonRejection},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use super::{
    decode_json,
    storage::{Room, edit_room, new_id},
};
use crate::{
    auth::RoomAccess,
    ledger::{self, Record, RecordInput},
};
use axum::http::{HeaderMap, header};
use chrono::Utc;
use uuid::Uuid;

pub const IDEMPOTENCY_KEY: header::HeaderName = header::HeaderName::from_static("idempotency-key");

#[derive(Serialize, Deserialize, ToSchema)]
pub struct RecordResult {
    record: Record,
    warnings: Vec<String>,
}

#[utoipa::path(post, path = "/rooms/{room_id}/records", tag = "records", request_body = RecordInput,
    params(("room_id" = String, Path), ("Idempotency-Key" = String, Header, description = "UUID kept for all retries of the same create operation")),
    security(("bearer" = [])),
    responses((status = 201, body = RecordResult), (status = 200, description = "Previously saved result", body = RecordResult),
        (status = 400, body = ErrorBody), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
pub async fn add_record(
    State(state): State<AppState>,
    access: RoomAccess,
    headers: HeaderMap,
    body: Result<Json<RecordInput>, JsonRejection>,
) -> Result<(StatusCode, Json<RecordResult>), ApiError> {
    let operation_id = headers
        .get(&IDEMPOTENCY_KEY)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| Uuid::parse_str(value).ok())
        .ok_or_else(|| ApiError::Validation("Idempotency-KeyにUUIDを指定してください".into()))?
        .to_string();
    let input = decode_json(body)?;
    let request = serde_json::to_string(&input).map_err(anyhow::Error::from)?;
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    let saved: Option<(String, String)> = sqlx::query_as(
        "SELECT request, response FROM record_operations WHERE room_id = ? AND operation_id = ?",
    )
    .bind(&access.id)
    .bind(&operation_id)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some((previous_request, response)) = saved {
        if previous_request != request {
            return Err(ApiError::Conflict(
                "同じIdempotency-Keyは同じ入力の再送にのみ使用できます".into(),
            ));
        }
        tx.commit().await?;
        let saved = serde_json::from_str(&response).map_err(anyhow::Error::from)?;
        return Ok((StatusCode::OK, Json(saved)));
    }
    room.ensure_editable()?;
    ledger::validate_record(&input, &room.members, &room.records)?;
    let record = Record {
        id: new_id(),
        created_at: Utc::now().to_rfc3339(),
        input,
    };
    room.records.push(record.clone());
    room.ledger()?;
    let result = RecordResult {
        warnings: room.refund_warnings(&record.input, &record.id),
        record,
    };
    room.save(&mut tx).await?;
    sqlx::query("INSERT INTO record_operations (room_id, operation_id, request, response) VALUES (?, ?, ?, ?)")
        .bind(&access.id).bind(operation_id).bind(request)
        .bind(serde_json::to_string(&result).map_err(anyhow::Error::from)?)
        .execute(&mut *tx).await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(result)))
}

#[utoipa::path(put, path = "/rooms/{room_id}/records/{entity_id}", tag = "records", request_body = RecordInput,
    params(("room_id" = String, Path), ("entity_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RecordResult), (status = 400, body = ErrorBody), (status = 404, body = ErrorBody),
        (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
pub async fn update_record(
    State(state): State<AppState>,
    access: RoomAccess,
    body: Result<Json<RecordInput>, JsonRejection>,
) -> Result<Json<RecordResult>, ApiError> {
    let id = access.entity()?;
    let input = decode_json(body)?;
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    room.ensure_editable()?;
    let index = room.record_index(id)?;
    if let RecordInput::Refund {
        expense_id: Some(expense_id),
        ..
    } = &input
        && expense_id == id
    {
        return Err(ApiError::Validation(
            "記録自身を元の支出に指定することはできません".into(),
        ));
    }
    ledger::validate_record(&input, &room.members, &room.records)?;
    let unlinked = !matches!(input, RecordInput::Expense { .. }) && room.unlink_refunds(id);
    room.records[index].input = input;
    let record = room.records[index].clone();
    room.ledger()?;
    let mut warnings = room.refund_warnings(&record.input, &record.id);
    if unlinked {
        warnings.push("関連する返金を単独の記録に変更しました".into());
    }
    room.save(&mut tx).await?;
    tx.commit().await?;
    Ok(Json(RecordResult { record, warnings }))
}

#[utoipa::path(delete, path = "/rooms/{room_id}/records/{entity_id}", tag = "records",
    params(("room_id" = String, Path), ("entity_id" = String, Path)), security(("bearer" = [])),
    responses((status = 204), (status = 404, body = ErrorBody), (status = 409, body = ErrorBody), (status = 422, body = ErrorBody)))]
pub async fn delete_record(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<StatusCode, ApiError> {
    let id = access.entity()?;
    let (mut tx, mut room) = edit_room(&state, &access.id).await?;
    room.ensure_editable()?;
    let index = room.record_index(id)?;
    room.records.remove(index);
    room.unlink_refunds(id);
    room.ledger()?;
    room.save(&mut tx).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

impl Room {
    fn record_index(&self, id: &str) -> Result<usize, ApiError> {
        self.records
            .iter()
            .position(|record| record.id == id)
            .ok_or(ApiError::NotFound)
    }

    fn unlink_refunds(&mut self, id: &str) -> bool {
        let mut unlinked = false;
        for record in &mut self.records {
            if let RecordInput::Refund { expense_id, .. } = &mut record.input
                && expense_id.as_deref() == Some(id)
            {
                *expense_id = None;
                unlinked = true;
            }
        }
        unlinked
    }

    fn refund_warnings(&self, input: &RecordInput, record_id: &str) -> Vec<String> {
        let id = match input {
            RecordInput::Expense { .. } => record_id,
            RecordInput::Refund {
                expense_id: Some(id),
                ..
            } => id,
            _ => return Vec::new(),
        };
        let mut expense = None;
        let mut refunded = 0_i128;
        for record in &self.records {
            match &record.input {
                RecordInput::Expense { amount, .. } if record.id == id => {
                    expense = Some(i128::from(*amount))
                }
                RecordInput::Refund {
                    expense_id: Some(link),
                    amount,
                    ..
                } if link == id => {
                    refunded += i128::from(*amount);
                }
                _ => {}
            }
        }
        if expense.is_some_and(|amount| refunded > amount) {
            vec!["紐付いた返金の合計が元の支出額を超えています".into()]
        } else {
            Vec::new()
        }
    }
}
