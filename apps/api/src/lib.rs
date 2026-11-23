mod auth;
pub mod database;
pub mod error;
mod ledger;
mod rooms;
pub mod traq;
mod traq_auth;
use axum::{
    Extension, Json, Router,
    http::{HeaderValue, Method},
    routing::get,
};
use database::Database;
use serde::Serialize;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use utoipa::{OpenApi, ToSchema};
use utoipa_swagger_ui::{Config, SwaggerUi};
#[derive(Clone)]
pub struct AppState {
    pub db: Database,
    pub traq: traq::TraqDirectory,
}
#[derive(Serialize, ToSchema)]
pub struct Health {
    status: String,
}
#[utoipa::path(get, path = "/health", responses((status = 200, body = Health)), tag = "system")]
async fn health(
    axum::extract::State(state): axum::extract::State<AppState>,
) -> Result<Json<Health>, error::ApiError> {
    sqlx::query("SELECT 1").execute(state.db.pool()).await?;
    Ok(Json(Health {
        status: "ok".into(),
    }))
}
#[derive(OpenApi)]
#[openapi(
    info(title = "walican API", description = "Room-scoped access for shared expenses, refunds, and settlements."),
    servers((url = "/api")),
    paths(
        health, traq_auth::session, traq::list, rooms::entry::create, rooms::entry::join, rooms::entry::renew, rooms::read::get_room, rooms::read::summary,
        rooms::settings::settings, rooms::settings::archive, rooms::members::add_member, rooms::members::update_member, rooms::members::delete_member,
        rooms::history::list, rooms::history::import,
        rooms::records::add_record, rooms::records::update_record, rooms::records::delete_record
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
        .route("/auth/session", get(traq_auth::session))
        .route("/traq/users", get(traq::list))
        .merge(rooms::routes())
        .merge(
            SwaggerUi::new("/swagger-ui")
                .url("/openapi.json", ApiDoc::openapi())
                .config(Config::new(["/api/openapi.json"])),
        )
        .layer(axum::middleware::from_fn_with_state(
            state.clone(),
            traq_auth::require_login,
        ))
        .route("/health", get(health))
        .layer(
            CorsLayer::new()
                .allow_origin(origin.parse::<HeaderValue>()?)
                .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE])
                .allow_headers([
                    axum::http::header::CONTENT_TYPE,
                    axum::http::header::AUTHORIZATION,
                    rooms::IDEMPOTENCY_KEY,
                ])
                .expose_headers([axum::http::header::RETRY_AFTER]),
        )
        .layer(TraceLayer::new_for_http())
        .layer(Extension(auth::PasswordLimits::default()))
        .with_state(state))
}
