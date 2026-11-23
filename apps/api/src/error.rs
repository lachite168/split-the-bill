use axum::{
    Json,
    http::{StatusCode, header},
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
    #[error("アクセスが集中しています。時間をおいてもう一度お試しください")]
    TooManyRequests { retry_after: u64 },
    #[error("traQアカウントでログインしてください")]
    TraqLoginRequired,
    #[error("traQ連携が未設定です。APIにTRAQ_BOT_TOKENを設定してください")]
    TraqNotConfigured,
    #[error("traQのユーザー情報を取得できません。時間をおいてもう一度お試しください")]
    TraqUnavailable,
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
            Self::TooManyRequests { .. } => (StatusCode::TOO_MANY_REQUESTS, "too_many_requests"),
            Self::TraqLoginRequired => (StatusCode::UNAUTHORIZED, "traq_login_required"),
            Self::TraqNotConfigured => (StatusCode::SERVICE_UNAVAILABLE, "traq_not_configured"),
            Self::TraqUnavailable => (StatusCode::SERVICE_UNAVAILABLE, "traq_unavailable"),
            Self::NotFound => (StatusCode::NOT_FOUND, "not_found"),
            Self::Conflict(_) => (StatusCode::CONFLICT, "conflict"),
            Self::Archived => (StatusCode::CONFLICT, "room_archived"),
            Self::Overflow => (StatusCode::UNPROCESSABLE_ENTITY, "overflow"),
            Self::Database(_) | Self::Internal(_) => {
                (StatusCode::INTERNAL_SERVER_ERROR, "internal_error")
            }
        };
        let message = if status == StatusCode::INTERNAL_SERVER_ERROR {
            tracing::error!(error = ?self, "Request failed");
            "サーバーエラーが発生しました".into()
        } else {
            self.to_string()
        };
        let mut response = (
            status,
            Json(ErrorBody {
                code: code.into(),
                message,
            }),
        )
            .into_response();
        if let Self::TooManyRequests { retry_after } = self {
            response
                .headers_mut()
                .insert(header::RETRY_AFTER, header::HeaderValue::from(retry_after));
        }
        response
    }
}
