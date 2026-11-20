use crate::{
    AppState,
    auth::{self, PasswordInput, RoomAccess, SessionExpiry},
    error::{ApiError, ErrorBody},
    ledger::{self, Ledger, MAX_MEMBERS, Member, Record, RecordInput, SettlementStatus},
};
use axum::{
    Json, Router,
    extract::{Path, State, rejection::JsonRejection},
    http::{HeaderMap, StatusCode, header},
    middleware::{self, Next},
    response::Response,
    routing::{get, post, put},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{Sqlite, SqliteConnection, Transaction};
use utoipa::ToSchema;
use uuid::Uuid;

pub const IDEMPOTENCY_KEY: header::HeaderName = header::HeaderName::from_static("idempotency-key");

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct CreateRoom {
    /// Omit to generate a room ID. Case is ignored.
    id: Option<String>,
    name: String,
    password: String,
    members: Vec<String>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct RoomSettings {
    name: String,
    /// Omit to keep the current password.
    password: Option<String>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct MemberInput {
    name: String,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct ArchiveInput {
    archived: bool,
    /// Must be true to archive a room whose balance is unsettled.
    #[serde(default)]
    confirm_unsettled: bool,
}

#[derive(Clone, Serialize, Deserialize, ToSchema)]
pub struct ArchiveEvent {
    archived: bool,
    at: DateTime<Utc>,
}

#[derive(Clone, Serialize, Deserialize, ToSchema)]
pub struct RoomSummary {
    id: String,
    name: String,
    created_at: DateTime<Utc>,
    archived_at: Option<DateTime<Utc>>,
}

#[derive(Serialize, ToSchema)]
pub struct RoomSession {
    room: RoomSummary,
    token: String,
    expires_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
pub struct RoomView {
    room: RoomSummary,
    members: Vec<Member>,
    records: Vec<Record>,
    archive_history: Vec<ArchiveEvent>,
    ledger: Ledger,
}

#[derive(Serialize, Deserialize, ToSchema)]
pub struct RecordResult {
    record: Record,
    warnings: Vec<String>,
}

#[derive(Serialize, Deserialize)]
struct Room {
    summary: RoomSummary,
    members: Vec<Member>,
    records: Vec<Record>,
    archive_history: Vec<ArchiveEvent>,
}

impl Room {
    async fn load(db: &mut SqliteConnection, id: &str) -> Result<Self, ApiError> {
        let data: String = sqlx::query_scalar("SELECT data FROM rooms WHERE id = ?")
            .bind(id)
            .fetch_optional(db)
            .await?
            .ok_or(ApiError::NotFound)?;
        Ok(serde_json::from_str(&data).map_err(anyhow::Error::from)?)
    }

    fn ensure_editable(&self) -> Result<(), ApiError> {
        if self.summary.archived_at.is_some() {
            return Err(ApiError::Archived);
        }
        Ok(())
    }

    async fn save(&self, db: &mut SqliteConnection) -> Result<(), ApiError> {
        sqlx::query("UPDATE rooms SET data = ? WHERE id = ?")
            .bind(serde_json::to_string(self).map_err(anyhow::Error::from)?)
            .bind(&self.summary.id)
            .execute(db)
            .await?;
        Ok(())
    }

    fn ledger(&self) -> Result<Ledger, ApiError> {
        ledger::calculate(&self.members, &self.records)
    }

    fn member_name(&self, name: &str, except: Option<&str>) -> Result<(), ApiError> {
        ledger::validate_text(name, "メンバー名", 32, true, false)?;
        if self
            .members
            .iter()
            .any(|member| member.name == name && Some(member.id.as_str()) != except)
        {
            return Err(ApiError::Conflict("同じ名前のメンバーがいます".into()));
        }
        Ok(())
    }

    fn add_member(&mut self, name: String) -> Result<Member, ApiError> {
        if self.members.len() >= MAX_MEMBERS {
            return Err(ApiError::Validation("メンバーは最大100人です".into()));
        }
        self.member_name(&name, None)?;
        let member = Member { id: new_id(), name };
        self.members.push(member.clone());
        Ok(member)
    }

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

fn new_id() -> String {
    Uuid::now_v7().to_string()
}

pub fn decode_json<T>(body: Result<Json<T>, JsonRejection>) -> Result<T, ApiError> {
    body.map(|Json(data)| data)
        .map_err(|_| ApiError::Validation("入力の形式を確認してください".into()))
}

async fn edit_room(
    state: &AppState,
    id: &str,
) -> Result<(Transaction<'static, Sqlite>, Room), ApiError> {
    let mut tx = state.db.begin_with("BEGIN IMMEDIATE").await?;
    let room = Room::load(&mut tx, id).await?;
    Ok((tx, room))
}

#[utoipa::path(post, path = "/api/rooms", tag = "rooms", request_body = CreateRoom,
    responses((status = 201, body = RoomSession), (status = 400, body = ErrorBody), (status = 409, body = ErrorBody)))]
pub async fn create(
    State(state): State<AppState>,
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
    for name in input.members {
        room.add_member(name)?;
    }
    let hash = auth::hash_password(input.password).await?;
    let mut tx = state.db.begin_with("BEGIN IMMEDIATE").await?;
    loop {
        room.summary.id = custom_id
            .clone()
            .unwrap_or_else(|| format!("room-{}", &Uuid::now_v7().simple().to_string()[20..]));
        let result = sqlx::query("INSERT INTO rooms (id, password_hash, data) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING")
            .bind(&room.summary.id)
            .bind(&hash)
            .bind(serde_json::to_string(&room).map_err(anyhow::Error::from)?)
            .execute(&mut *tx)
            .await?;
        if result.rows_affected() == 1 {
            break;
        }
        if custom_id.is_some() {
            return Err(ApiError::Conflict(
                "この部屋IDは使用されています。別のIDを入力してください".into(),
            ));
        }
    }
    let (token, expires_at) = auth::new_session(&mut tx, &room.summary.id).await?;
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

#[utoipa::path(post, path = "/api/rooms/{room_id}/join", tag = "rooms",
    params(("room_id" = String, Path)), request_body = PasswordInput,
    responses((status = 200, body = RoomSession), (status = 401, body = ErrorBody)))]
pub async fn join(
    State(state): State<AppState>,
    Path(room_id): Path<String>,
    body: Result<Json<PasswordInput>, JsonRejection>,
) -> Result<Json<RoomSession>, ApiError> {
    let id = auth::normalize_room_id(&room_id)?;
    let input = decode_json(body)?;
    let password_hash: Option<String> =
        sqlx::query_scalar("SELECT password_hash FROM rooms WHERE id = ?")
            .bind(&id)
            .fetch_optional(&state.db)
            .await?;
    auth::verify_password(input.password, password_hash.clone()).await?;
    let (mut tx, room) = edit_room(&state, &id).await?;
    let current_hash: String = sqlx::query_scalar("SELECT password_hash FROM rooms WHERE id = ?")
        .bind(&id)
        .fetch_one(&mut *tx)
        .await?;
    if password_hash.as_deref() != Some(&current_hash) {
        return Err(ApiError::Unauthorized);
    }
    let (token, expires_at) = auth::new_session(&mut tx, &id).await?;
    tx.commit().await?;
    Ok(Json(RoomSession {
        room: room.summary,
        token,
        expires_at,
    }))
}

#[utoipa::path(post, path = "/api/rooms/{room_id}/session/renew", tag = "rooms",
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = SessionExpiry), (status = 401, body = ErrorBody)))]
pub async fn renew(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<Json<SessionExpiry>, ApiError> {
    Ok(Json(access.renew(&state).await?))
}

#[utoipa::path(get, path = "/api/rooms/{room_id}", tag = "rooms",
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RoomView), (status = 401, body = ErrorBody)))]
pub async fn get_room(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<Json<RoomView>, ApiError> {
    let room = Room::load(&mut *state.db.acquire().await?, &access.id).await?;
    let ledger = room.ledger()?;
    Ok(Json(RoomView {
        room: room.summary,
        members: room.members,
        records: room.records.into_iter().rev().collect(),
        archive_history: room.archive_history.into_iter().rev().collect(),
        ledger,
    }))
}

#[utoipa::path(get, path = "/api/rooms/{room_id}/summary", tag = "rooms",
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RoomSummary), (status = 401, body = ErrorBody)))]
pub async fn summary(
    State(state): State<AppState>,
    access: RoomAccess,
) -> Result<Json<RoomSummary>, ApiError> {
    let data: String =
        sqlx::query_scalar("SELECT json_extract(data, '$.summary') FROM rooms WHERE id = ?")
            .bind(&access.id)
            .fetch_one(&state.db)
            .await?;
    Ok(Json(
        serde_json::from_str(&data).map_err(anyhow::Error::from)?,
    ))
}

#[utoipa::path(put, path = "/api/rooms/{room_id}/settings", tag = "rooms", request_body = RoomSettings,
    params(("room_id" = String, Path)), security(("bearer" = [])),
    responses((status = 200, body = RoomSummary), (status = 409, body = ErrorBody)))]
pub async fn settings(
    State(state): State<AppState>,
    access: RoomAccess,
    body: Result<Json<RoomSettings>, JsonRejection>,
) -> Result<Json<RoomSummary>, ApiError> {
    let input = decode_json(body)?;
    ledger::validate_text(&input.name, "部屋名", 32, true, false)?;
    let hash = match input.password {
        Some(password) => Some(auth::hash_password(password).await?),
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

#[utoipa::path(put, path = "/api/rooms/{room_id}/archive", tag = "rooms", request_body = ArchiveInput,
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

#[utoipa::path(post, path = "/api/rooms/{room_id}/members", tag = "members", request_body = MemberInput,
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

#[utoipa::path(put, path = "/api/rooms/{room_id}/members/{entity_id}", tag = "members", request_body = MemberInput,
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

#[utoipa::path(delete, path = "/api/rooms/{room_id}/members/{entity_id}", tag = "members",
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

#[utoipa::path(post, path = "/api/rooms/{room_id}/records", tag = "records", request_body = RecordInput,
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

#[utoipa::path(put, path = "/api/rooms/{room_id}/records/{entity_id}", tag = "records", request_body = RecordInput,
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

#[utoipa::path(delete, path = "/api/rooms/{room_id}/records/{entity_id}", tag = "records",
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

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/api/rooms", post(create))
        .route("/api/rooms/{room_id}", get(get_room))
        .route("/api/rooms/{room_id}/join", post(join))
        .route("/api/rooms/{room_id}/session/renew", post(renew))
        .route("/api/rooms/{room_id}/summary", get(summary))
        .route("/api/rooms/{room_id}/settings", put(settings))
        .route("/api/rooms/{room_id}/archive", put(archive))
        .route("/api/rooms/{room_id}/members", post(add_member))
        .route(
            "/api/rooms/{room_id}/members/{entity_id}",
            put(update_member).delete(delete_member),
        )
        .route("/api/rooms/{room_id}/records", post(add_record))
        .route(
            "/api/rooms/{room_id}/records/{entity_id}",
            put(update_record).delete(delete_record),
        )
        .layer(middleware::from_fn(no_store))
}

async fn no_store(request: axum::extract::Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static("no-store"),
    );
    response
}
