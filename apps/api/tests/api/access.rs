use super::support::{add, add_record, create, member, server, settlement, traq_id, view};
use axum::http::{StatusCode, header};
use axum_test::TestServer;
use serde_json::{Value, json};
use uuid::Uuid;
use walican_api::{AppState, app, database::Database, traq::TraqDirectory};

#[tokio::test]
async fn missing_traq_config_keeps_health_available_and_blocks_rooms() {
    let db = Database::connect("sqlite::memory:").await.unwrap();
    let state = AppState {
        db,
        traq: TraqDirectory::unconfigured(),
    };
    let server = TestServer::new(app(state, "http://localhost:8080").unwrap());
    server.get("/health").await.assert_status_ok();
    server
        .get("/auth/session")
        .await
        .assert_status(StatusCode::SERVICE_UNAVAILABLE)
        .assert_json_contains(&json!({ "code": "traq_not_configured" }));
    server
        .get("/rooms/example-room")
        .add_header("x-forwarded-user", "test-user")
        .await
        .assert_status(StatusCode::SERVICE_UNAVAILABLE);
}

#[tokio::test]
async fn health_and_openapi_expose_room_operations() {
    let (server, _) = server().await;
    server
        .get("/health")
        .await
        .assert_json(&json!({ "status": "ok" }));
    let response = server.get("/openapi.json").await;
    response.assert_status_ok();
    let doc = response.json::<Value>();
    assert_eq!(doc["info"]["title"], "walican API");
    assert_eq!(doc["servers"][0]["url"], "/api");
    assert!(doc["components"]["securitySchemes"]["bearer"].is_object());
    assert!(doc["components"]["schemas"]["RecordInput"]["oneOf"].is_array());
    assert!(doc["components"]["schemas"]["Amount"].is_object());
    assert!(doc["paths"]["/rooms/{room_id}/records"]["post"].is_object());
    server.get("/swagger-ui/").await.assert_status_ok();
    let config = server.get("/swagger-ui/swagger-initializer.js").await;
    config.assert_status_ok();
    assert!(config.text().contains("/api/openapi.json"));
    server.get("/api/health").await.assert_status_not_found();
}

#[tokio::test]
async fn join_attempts_share_the_limit_across_room_id_casing() {
    let (server, _) = server().await;
    let invalid = json!({ "password": "x" });
    for _ in 0..30 {
        server
            .post("/rooms/trip-2026/join")
            .json(&invalid)
            .await
            .assert_status_bad_request();
    }
    let response = server.post("/rooms/TRIP-2026/join").json(&invalid).await;
    response.assert_status(StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(response.json::<Value>()["code"], "too_many_requests");
    let retry_after: u64 = response
        .header(header::RETRY_AFTER)
        .to_str()
        .unwrap()
        .parse()
        .unwrap();
    assert!((1..=60).contains(&retry_after));
    server
        .post("/rooms/other-room/join")
        .json(&invalid)
        .await
        .assert_status_bad_request();
}

#[tokio::test]
async fn traq_login_is_required_even_with_a_room_token() {
    let (mut server, _) = server().await;
    server
        .get("/auth/session")
        .await
        .assert_json_contains(&json!({ "id": traq_id("Test"), "name": "test-user" }));
    let token = create(&server, "traq-room", &["A", "B"]).await;

    server.clear_headers();
    let session = server.get("/auth/session").await;
    session.assert_status_unauthorized();
    session.assert_json_contains(&json!({ "code": "traq_login_required" }));
    server
        .get("/auth/session")
        .add_header("x-forwarded-user", "")
        .await
        .assert_status_unauthorized();
    server
        .get("/auth/session")
        .add_header("x-forwarded-user", "unknown-user")
        .await
        .assert_status_unauthorized()
        .assert_json_contains(&json!({ "code": "traq_login_required" }));
    server.post("/rooms").await.assert_status_unauthorized();
    server
        .post("/rooms/traq-room/join")
        .json(&json!({ "password": "Room_2026" }))
        .await
        .assert_status_unauthorized();
    server
        .get("/rooms/traq-room")
        .add_header("authorization", &token)
        .await
        .assert_status_unauthorized();
    server
        .get("/openapi.json")
        .await
        .assert_status_unauthorized();
    server.get("/health").await.assert_status_ok();
}

#[tokio::test]
async fn room_history_is_private_and_legacy_import_does_not_grant_unverified_access() {
    let (mut server, db) = server().await;
    let bearer = create(&server, "legacy-room", &["A", "B"]).await;
    server.get("/me/rooms").await.assert_status_ok();
    sqlx::query("UPDATE room_sessions SET traq_user_id = NULL WHERE room_id = 'legacy-room'")
        .execute(&db)
        .await
        .unwrap();
    sqlx::query("DELETE FROM user_room_history WHERE room_id = 'legacy-room'")
        .execute(&db)
        .await
        .unwrap();
    let room = json!({
        "id": "legacy-room", "name": "以前の部屋名",
        "created_at": "2026-01-01T00:00:00Z", "archived_at": null
    });
    let entry = json!({
        "room_id": "legacy-room", "room": room,
        "last_opened": "2026-01-02T00:00:00Z", "token": bearer.strip_prefix("Bearer ")
    });
    server
        .post("/me/rooms/import")
        .json(&json!({ "user_id": traq_id("Test"), "entries": [entry.clone()] }))
        .await
        .assert_json(&json!({ "room_ids": ["legacy-room"], "requires_password": 0 }));
    server.get("/rooms/legacy-room").await.assert_status_ok();
    let history = server.get("/me/rooms").await.json::<Value>();
    assert_eq!(history[0]["room"]["name"], "旅行");

    server.clear_headers();
    server.add_header("x-forwarded-user", "other-user");
    server.get("/me/rooms").await.assert_json(&json!([]));
    server
        .get("/rooms/legacy-room")
        .add_header("authorization", &bearer)
        .await
        .assert_status_unauthorized();
    server
        .post("/me/rooms/import")
        .json(&json!({ "user_id": traq_id("Test"), "entries": [entry.clone()] }))
        .await
        .assert_status_conflict();
    server.get("/me/rooms").await.assert_json(&json!([]));
    server
        .post("/me/rooms/import")
        .json(&json!({ "user_id": traq_id("Other"), "entries": [entry] }))
        .await
        .assert_json(&json!({ "room_ids": ["legacy-room"], "requires_password": 1 }));
    server
        .get("/rooms/legacy-room")
        .await
        .assert_status_unauthorized();
    let history = server.get("/me/rooms").await.json::<Value>();
    assert_eq!(history[0]["room"]["name"], "以前の部屋名");
}

#[tokio::test]
async fn room_access_is_scoped_case_insensitive_and_renewable() {
    let (server, db) = server().await;
    let token = create(&server, "Trip_2026", &["A", "B"]).await;
    server.get("/rooms/trip_2026").await.assert_status_ok();
    assert_eq!(
        view(&server, "TRIP_2026", &token).await["room"]["id"],
        "trip_2026"
    );
    server
        .post("/rooms")
        .json(&json!({
            "id": "TRIP_2026", "name": "別の部屋", "password": "xxxx", "members": [traq_id("X")]
        }))
        .await
        .assert_status_conflict();

    let other = create(&server, "other-room", &["X"]).await;
    server
        .get("/rooms/trip_2026")
        .add_header("authorization", &other)
        .await
        .assert_status_unauthorized();
    server
        .post("/rooms/TRIP_2026/join")
        .json(&json!({ "password": "room_2026" }))
        .await
        .assert_status_unauthorized();
    let guest = server
        .post("/rooms/TRIP_2026/join")
        .json(&json!({ "password": "Room_2026" }))
        .await;
    guest.assert_status_ok();
    let guest_token = format!(
        "Bearer {}",
        guest.json::<Value>()["token"].as_str().unwrap()
    );
    server
        .put("/rooms/trip_2026/settings")
        .add_header("authorization", &guest_token)
        .json(&json!({ "name": "旅行2026", "password": "New_2026" }))
        .await
        .assert_status_ok();
    assert_eq!(
        view(&server, "trip_2026", &token).await["room"]["name"],
        "旅行2026"
    );
    server
        .post("/rooms/trip_2026/join")
        .json(&json!({ "password": "Room_2026" }))
        .await
        .assert_status_unauthorized();

    sqlx::query(
        "UPDATE room_sessions SET expires_at = unixepoch() + 60 WHERE room_id = 'trip_2026'",
    )
    .execute(&db)
    .await
    .unwrap();
    server
        .get("/rooms/trip_2026/summary")
        .add_header("authorization", &token)
        .await
        .assert_status_ok();
    let short: i64 =
        sqlx::query_scalar("SELECT MAX(expires_at) FROM room_sessions WHERE room_id = 'trip_2026'")
            .fetch_one(&db)
            .await
            .unwrap();
    server
        .post("/rooms/TRIP_2026/session/renew")
        .add_header("authorization", &token)
        .await
        .assert_status_ok();
    let extended: i64 =
        sqlx::query_scalar("SELECT MAX(expires_at) FROM room_sessions WHERE room_id = 'trip_2026'")
            .fetch_one(&db)
            .await
            .unwrap();
    assert!(extended - short > 29 * 86_400);
    sqlx::query("UPDATE room_sessions SET expires_at = 0 WHERE room_id = 'trip_2026'")
        .execute(&db)
        .await
        .unwrap();
    server
        .get("/rooms/trip_2026")
        .add_header("authorization", &token)
        .await
        .assert_status_unauthorized();
    server
        .post("/rooms/trip_2026/session/renew")
        .add_header("authorization", &token)
        .await
        .assert_status_unauthorized();
    server
        .post("/rooms/trip_2026/join")
        .json(&json!({ "password": "New_2026" }))
        .await
        .assert_status_ok();
}

#[tokio::test]
async fn validation_requires_traq_ids_and_allows_self_settlements() {
    let (server, _) = server().await;
    let token = create(&server, "test-room", &["A"]).await;
    let initial = view(&server, "test-room", &token).await;
    let a = member(&initial, 0);
    assert_eq!(initial["members"][0]["traq_id"], json!(traq_id("A")));
    for body in [json!({ "name": "C" }), json!({ "traq_id": Uuid::nil() })] {
        server
            .post("/rooms/test-room/members")
            .add_header("authorization", &token)
            .json(&body)
            .await
            .assert_status_bad_request();
    }
    server
        .post("/rooms/test-room/members")
        .add_header("authorization", &token)
        .json(&json!({ "traq_id": traq_id("A") }))
        .await
        .assert_status_conflict();
    add_record(
        &server,
        &token,
        &Uuid::now_v7().to_string(),
        &settlement(a, a, 0),
    )
    .await
    .assert_status_bad_request();
    add(&server, &token, settlement(a, a, 9_007_199_254_740_991)).await;
    let room = view(&server, "test-room", &token).await;
    assert_eq!(room["ledger"]["status"], "complete");
    assert_eq!(room["records"].as_array().unwrap().len(), 1);
}
