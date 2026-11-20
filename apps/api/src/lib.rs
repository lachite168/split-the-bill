mod auth;
pub mod error;
mod ledger;
mod rooms;
use axum::{
    Json, Router,
    http::{HeaderValue, Method},
    routing::get,
};
use serde::Serialize;
use sqlx::SqlitePool;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use utoipa::{OpenApi, ToSchema};
use utoipa_swagger_ui::SwaggerUi;
#[derive(Clone)]
pub struct AppState {
    pub db: SqlitePool,
}
#[derive(Serialize, ToSchema)]
pub struct Health {
    status: String,
}
#[utoipa::path(get, path = "/api/health", responses((status = 200, body = Health)), tag = "system")]
async fn health(
    axum::extract::State(state): axum::extract::State<AppState>,
) -> Result<Json<Health>, error::ApiError> {
    sqlx::query("SELECT 1").execute(&state.db).await?;
    Ok(Json(Health {
        status: "ok".into(),
    }))
}
#[derive(OpenApi)]
#[openapi(
    info(title = "walican API", description = "Room-scoped access for shared expenses, refunds, and settlements."),
    paths(
        health, rooms::create, rooms::join, rooms::renew, rooms::get_room, rooms::summary,
        rooms::settings, rooms::archive, rooms::add_member, rooms::update_member, rooms::delete_member,
        rooms::add_record, rooms::update_record, rooms::delete_record
    ),
    components(schemas(Health, error::ErrorBody)),
    modifiers(&Security)
)]
pub struct ApiDoc;
struct Security;
impl utoipa::Modify for Security {
    fn modify(&self, doc: &mut utoipa::openapi::OpenApi) {
        if let Some(components) = doc.components.as_mut() {
            components.add_security_scheme(
                "bearer",
                utoipa::openapi::security::SecurityScheme::Http(
                    utoipa::openapi::security::Http::new(
                        utoipa::openapi::security::HttpAuthScheme::Bearer,
                    ),
                ),
            );
        }
    }
}
pub fn app(state: AppState, origin: &str) -> anyhow::Result<Router> {
    Ok(Router::new()
        .route("/api/health", get(health))
        .merge(rooms::routes())
        .merge(SwaggerUi::new("/swagger-ui").url("/api/openapi.json", ApiDoc::openapi()))
        .layer(
            CorsLayer::new()
                .allow_origin(origin.parse::<HeaderValue>()?)
                .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE])
                .allow_headers([
                    axum::http::header::CONTENT_TYPE,
                    axum::http::header::AUTHORIZATION,
                    rooms::IDEMPOTENCY_KEY,
                ]),
        )
        .layer(TraceLayer::new_for_http())
        .with_state(state))
}
