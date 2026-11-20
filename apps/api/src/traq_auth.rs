use crate::{
    AppState,
    error::{ApiError, ErrorBody},
    traq::TraqUser,
};
use axum::{
    Extension, Json,
    extract::{Request, State},
    http::{HeaderValue, header::CACHE_CONTROL},
    middleware::Next,
    response::{IntoResponse, Response},
};

#[utoipa::path(
    get, path = "/auth/session",
    responses(
        (status = 200, body = TraqUser),
        (status = 401, body = ErrorBody),
        (status = 503, body = ErrorBody),
    ),
    tag = "system"
)]
pub async fn session(Extension(user): Extension<TraqUser>) -> Json<TraqUser> {
    Json(user)
}

pub async fn require_login(
    State(state): State<AppState>,
    mut request: Request,
    next: Next,
) -> Response {
    // The public API must be reached through NeoShowcase, which replaces this header.
    let name = request
        .headers()
        .get("x-forwarded-user")
        .and_then(|value| value.to_str().ok())
        .filter(|user| !user.trim().is_empty());
    let user = match name {
        Some(name) => state.traq.users().await.and_then(|users| {
            users
                .iter()
                .find(|user| user.name == name)
                .cloned()
                .ok_or(ApiError::TraqLoginRequired)
        }),
        None if !state.traq.is_configured() => Err(ApiError::TraqNotConfigured),
        None => Err(ApiError::TraqLoginRequired),
    };
    let mut response = match user {
        Ok(user) => {
            request.extensions_mut().insert(user);
            next.run(request).await
        }
        Err(error) => error.into_response(),
    };
    response
        .headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}
