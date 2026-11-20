pub mod entry;
pub mod members;
pub mod read;
pub mod records;
pub mod settings;
mod storage;

use crate::{AppState, error::ApiError};
use axum::{
    Json, Router,
    extract::rejection::JsonRejection,
    http::header,
    middleware::{self, Next},
    response::Response,
    routing::{get, post, put},
};

pub use records::IDEMPOTENCY_KEY;

fn decode_json<T>(body: Result<Json<T>, JsonRejection>) -> Result<T, ApiError> {
    body.map(|Json(data)| data)
        .map_err(|_| ApiError::Validation("入力の形式を確認してください".into()))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/rooms", post(entry::create))
        .route("/rooms/{room_id}", get(read::get_room))
        .route("/rooms/{room_id}/join", post(entry::join))
        .route("/rooms/{room_id}/session/renew", post(entry::renew))
        .route("/rooms/{room_id}/summary", get(read::summary))
        .route("/rooms/{room_id}/settings", put(settings::settings))
        .route("/rooms/{room_id}/archive", put(settings::archive))
        .route("/rooms/{room_id}/members", post(members::add_member))
        .route(
            "/rooms/{room_id}/members/{entity_id}",
            put(members::update_member).delete(members::delete_member),
        )
        .route("/rooms/{room_id}/records", post(records::add_record))
        .route(
            "/rooms/{room_id}/records/{entity_id}",
            put(records::update_record).delete(records::delete_record),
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
