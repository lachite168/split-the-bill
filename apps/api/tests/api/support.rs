use axum::http::StatusCode;
use axum_test::{TestResponse, TestServer};
use serde_json::{Value, json};
use sqlx::AnyPool;
use uuid::Uuid;
use walican_api::{
    AppState, app,
    database::Database,
    traq::{TraqDirectory, TraqUser},
};

const USERS: &[(&str, &str)] = &[
    ("test-user", "Test"),
    ("other-user", "Other"),
    ("a", "A"),
    ("b", "B"),
    ("c", "C"),
    ("d", "D"),
    ("x", "X"),
    ("taro", "太郎"),
    ("hanako", "花子"),
];

pub(super) fn traq_id(label: &str) -> Uuid {
    Uuid::from_u128(
        USERS
            .iter()
            .position(|(_, display)| *display == label)
            .unwrap() as u128
            + 1,
    )
}

pub(super) async fn server() -> (TestServer, AnyPool) {
    let db = Database::connect("sqlite::memory:").await.unwrap();
    let pool = db.pool().clone();
    (authenticated_server(db, "http://localhost:5173"), pool)
}

pub(super) fn authenticated_server(db: Database, origin: &str) -> TestServer {
    let traq = TraqDirectory::fixed(
        USERS
            .iter()
            .map(|(name, label)| TraqUser {
                id: traq_id(label),
                name: (*name).into(),
                display_name: (*label).into(),
            })
            .collect(),
    );
    let mut server = TestServer::new(app(AppState { db, traq }, origin).unwrap());
    server.add_header("x-forwarded-user", "test-user");
    server
}

pub(super) async fn create(server: &TestServer, id: &str, names: &[&str]) -> String {
    let ids: Vec<_> = names.iter().map(|name| traq_id(name)).collect();
    let response = server
        .post("/rooms")
        .json(&json!({
            "id": id, "name": "旅行", "password": "Room_2026", "members": ids
        }))
        .await;
    response.assert_status(StatusCode::CREATED);
    format!(
        "Bearer {}",
        response.json::<Value>()["token"].as_str().unwrap()
    )
}

pub(super) async fn view(server: &TestServer, id: &str, auth: &str) -> Value {
    let response = server
        .get(&format!("/rooms/{id}"))
        .add_header("authorization", auth)
        .await;
    response.assert_status_ok();
    response.json()
}

pub(super) fn member(view: &Value, index: usize) -> &str {
    view["members"][index]["id"].as_str().unwrap()
}

pub(super) async fn add_record(
    server: &TestServer,
    auth: &str,
    key: &str,
    input: &Value,
) -> TestResponse {
    server
        .post("/rooms/test-room/records")
        .add_header("authorization", auth)
        .add_header("idempotency-key", key)
        .json(input)
        .await
}

pub(super) async fn add(server: &TestServer, auth: &str, input: Value) -> Value {
    let response = add_record(server, auth, &Uuid::now_v7().to_string(), &input).await;
    response.assert_status(StatusCode::CREATED);
    response.json()
}

pub(super) fn settlement(from: &str, to: &str, amount: i64) -> Value {
    json!({ "kind": "settlement", "from_id": from, "to_id": to, "amount": amount })
}
