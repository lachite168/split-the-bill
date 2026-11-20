use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use utoipa::ToSchema;
#[derive(Debug, thiserror::Error)]
pub enum ApiError {
    #[error("{0}")]
    Validation(String),
    #[error("部屋IDまたはパスワードを確認してください。入室状態が切れた場合は入り直してください")]
    Unauthorized,
    #[error("対象が見つかりません")]
    NotFound,
    #[error("{0}")]
    Conflict(String),
    #[error("この部屋はアーカイブされています。編集するにはアーカイブを解除してください")]
    Archived,
    #[error("オーバーフローしました")]
    Overflow,
    #[error(transparent)]
    Database(#[from] sqlx::Error),
    #[error(transparent)]
    Internal(#[from] anyhow::Error),
}
#[derive(Serialize, ToSchema)]
pub struct ErrorBody {
    pub code: String,
    pub message: String,
}
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, code) = match &self {
            Self::Validation(_) => (StatusCode::BAD_REQUEST, "validation_error"),
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "unauthorized"),
            Self::NotFound => (StatusCode::NOT_FOUND, "not_found"),
            Self::Conflict(_) => (StatusCode::CONFLICT, "conflict"),
            Self::Archived => (StatusCode::CONFLICT, "room_archived"),
            Self::Overflow => (StatusCode::UNPROCESSABLE_ENTITY, "overflow"),
            Self::Database(_) | Self::Internal(_) => {
                (StatusCode::INTERNAL_SERVER_ERROR, "internal_error")
            }
        };
        let message = if status.is_server_error() {
            tracing::error!(error = ?self, "Request failed");
            "サーバーエラーが発生しました".into()
        } else {
            self.to_string()
        };
        (
            status,
            Json(ErrorBody {
                code: code.into(),
                message,
            }),
        )
            .into_response()
    }
}
