use axum::http::StatusCode;
use axum_test::{TestResponse, TestServer};
use serde_json::{Value, json};
use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};
use starter_api::{AppState, app};
use uuid::Uuid;

async fn server() -> (TestServer, SqlitePool) {
    let db = SqlitePoolOptions::new()
        .max_connections(1)
        .connect("sqlite::memory:")
        .await
        .unwrap();
    sqlx::migrate!().run(&db).await.unwrap();
    let router = app(AppState { db: db.clone() }, "http://localhost:5173").unwrap();
    (TestServer::new(router), db)
}

async fn create(server: &TestServer, id: &str, names: &[&str]) -> String {
    let response = server
        .post("/api/rooms")
        .json(&json!({
            "id": id, "name": "旅行", "password": "Room_2026", "members": names
        }))
        .await;
    response.assert_status(StatusCode::CREATED);
    format!(
        "Bearer {}",
        response.json::<Value>()["token"].as_str().unwrap()
    )
}

async fn view(server: &TestServer, id: &str, auth: &str) -> Value {
    let response = server
        .get(&format!("/api/rooms/{id}"))
        .add_header("authorization", auth)
        .await;
    response.assert_status_ok();
    response.json()
}

fn member(view: &Value, index: usize) -> &str {
    view["members"][index]["id"].as_str().unwrap()
}

async fn add_record(server: &TestServer, auth: &str, key: &str, input: &Value) -> TestResponse {
    server
        .post("/api/rooms/test-room/records")
        .add_header("authorization", auth)
        .add_header("idempotency-key", key)
        .json(input)
        .await
}

async fn add(server: &TestServer, auth: &str, input: Value) -> Value {
    let response = add_record(server, auth, &Uuid::now_v7().to_string(), &input).await;
    response.assert_status(StatusCode::CREATED);
    response.json()
}

fn settlement(from: &str, to: &str, amount: i64) -> Value {
    json!({ "kind": "settlement", "from_id": from, "to_id": to, "amount": amount })
}

#[tokio::test]
async fn health_and_openapi_expose_room_operations() {
    let (server, _) = server().await;
    server
        .get("/api/health")
        .await
        .assert_json(&json!({ "status": "ok" }));
    let response = server.get("/api/openapi.json").await;
    response.assert_status_ok();
    let doc = response.json::<Value>();
    assert_eq!(doc["info"]["title"], "walican API");
    assert!(doc["components"]["securitySchemes"]["bearer"].is_object());
    assert!(doc["components"]["schemas"]["RecordInput"]["oneOf"].is_array());
    assert!(doc["components"]["schemas"]["Amount"].is_object());
    assert!(doc["paths"]["/api/rooms/{room_id}/records"]["post"].is_object());
    server.get("/swagger-ui/").await.assert_status_ok();
}

#[tokio::test]
async fn room_access_is_scoped_case_insensitive_and_renewable() {
    let (server, db) = server().await;
    let token = create(&server, "Trip_2026", &["A", "B"]).await;
    server
        .get("/api/rooms/trip_2026")
        .await
        .assert_status_unauthorized();
    assert_eq!(
        view(&server, "TRIP_2026", &token).await["room"]["id"],
        "trip_2026"
    );
    server
        .post("/api/rooms")
        .json(&json!({
            "id": "TRIP_2026", "name": "別の部屋", "password": "xxxx", "members": ["X"]
        }))
        .await
        .assert_status_conflict();

    let other = create(&server, "other-room", &["X"]).await;
    server
        .get("/api/rooms/trip_2026")
        .add_header("authorization", &other)
        .await
        .assert_status_unauthorized();
    server
        .post("/api/rooms/TRIP_2026/join")
        .json(&json!({ "password": "room_2026" }))
        .await
        .assert_status_unauthorized();
    let guest = server
        .post("/api/rooms/TRIP_2026/join")
        .json(&json!({ "password": "Room_2026" }))
        .await;
    guest.assert_status_ok();
    let guest_token = format!(
        "Bearer {}",
        guest.json::<Value>()["token"].as_str().unwrap()
    );
    server
        .put("/api/rooms/trip_2026/settings")
        .add_header("authorization", &guest_token)
        .json(&json!({ "name": "旅行2026", "password": "New_2026" }))
        .await
        .assert_status_ok();
    assert_eq!(
        view(&server, "trip_2026", &token).await["room"]["name"],
        "旅行2026"
    );
    server
        .post("/api/rooms/trip_2026/join")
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
        .get("/api/rooms/trip_2026/summary")
        .add_header("authorization", &token)
        .await
        .assert_status_ok();
    let short: i64 =
        sqlx::query_scalar("SELECT MAX(expires_at) FROM room_sessions WHERE room_id = 'trip_2026'")
            .fetch_one(&db)
            .await
            .unwrap();
    server
        .post("/api/rooms/TRIP_2026/session/renew")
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
        .get("/api/rooms/trip_2026")
        .add_header("authorization", &token)
        .await
        .assert_status_unauthorized();
    server
        .post("/api/rooms/trip_2026/session/renew")
        .add_header("authorization", &token)
        .await
        .assert_status_unauthorized();
    server
        .post("/api/rooms/trip_2026/join")
        .json(&json!({ "password": "New_2026" }))
        .await
        .assert_status_ok();
}

#[tokio::test]
async fn settlement_proposals_keep_exact_fractions_and_allow_large_transfers() {
    let (server, _) = server().await;
    let token = create(&server, "test-room", &["A", "B", "C"]).await;
    let initial = view(&server, "test-room", &token).await;
    assert_eq!(initial["ledger"]["status"], "empty");
    let (a, b, c) = (
        member(&initial, 0),
        member(&initial, 1),
        member(&initial, 2),
    );
    add(&server, &token, json!({
        "kind": "expense", "title": "夕食", "payer_id": a, "amount": 100,
        "allocation": { "mode": "equal", "shares": [{ "member_id": a }, { "member_id": b }, { "member_id": c }] }
    })).await;
    let before = view(&server, "test-room", &token).await;
    let ledger = &before["ledger"];
    assert_eq!(
        ledger["balances"][0]["amount"],
        json!({"whole": 66, "numerator": 2, "denominator": 3})
    );
    assert_eq!(
        ledger["transfers"],
        json!([
            { "from_id": b, "to_id": a, "amount": 33 },
            { "from_id": c, "to_id": a, "amount": 33 }
        ])
    );
    for transfer in ledger["transfers"].as_array().unwrap() {
        let mut input = transfer.clone();
        input["kind"] = json!("settlement");
        add(&server, &token, input).await;
    }
    let complete = view(&server, "test-room", &token).await;
    assert_eq!(complete["ledger"]["status"], "complete");
    assert_eq!(
        complete["ledger"]["balances"][0]["amount"],
        json!({"whole": 0, "numerator": 2, "denominator": 3})
    );
    assert_eq!(
        complete["ledger"]["balances"][1]["amount"],
        json!({"whole": 0, "numerator": -1, "denominator": 3})
    );

    add(&server, &token, settlement(a, b, 2_000_000_000)).await;
    let pending = view(&server, "test-room", &token).await;
    assert_eq!(pending["ledger"]["status"], "pending");
    assert_eq!(
        pending["ledger"]["transfers"][0]["amount"],
        2_000_000_000_i64
    );
    add(&server, &token, settlement(b, a, 2_000_000_000)).await;
    assert_eq!(
        view(&server, "test-room", &token).await["ledger"]["status"],
        "complete"
    );
}

#[tokio::test]
async fn settlement_proposals_correct_integer_imbalance_near_the_limit() {
    let (server, _) = server().await;
    let token = create(&server, "test-room", &["A", "B", "C", "D"]).await;
    let initial = view(&server, "test-room", &token).await;
    let (a, b, c, d) = (
        member(&initial, 0),
        member(&initial, 1),
        member(&initial, 2),
        member(&initial, 3),
    );
    let max = 9_007_199_254_740_991_i64;
    add(&server, &token, settlement(a, c, max)).await;
    add(&server, &token, settlement(b, d, 1)).await;
    add(&server, &token, json!({
        "kind": "expense", "title": "負担", "payer_id": a, "amount": 1,
        "allocation": { "mode": "ratio", "shares": [
            { "member_id": a, "value": 1 }, { "member_id": b, "value": 2 }, { "member_id": c, "value": 2 }
        ]}
    })).await;
    let proposed = view(&server, "test-room", &token).await;
    assert_eq!(
        proposed["ledger"]["transfers"],
        json!([
            { "from_id": c, "to_id": a, "amount": max }, { "from_id": d, "to_id": a, "amount": 1 }
        ])
    );
    add(&server, &token, settlement(d, a, 1)).await;
    add(&server, &token, settlement(c, a, max)).await;
    assert_eq!(
        view(&server, "test-room", &token).await["ledger"]["status"],
        "complete"
    );
}

#[tokio::test]
async fn repeat_creation_is_idempotent_and_archiving_blocks_changes() {
    let (server, _) = server().await;
    let token = create(&server, "test-room", &["A", "B"]).await;
    let initial = view(&server, "test-room", &token).await;
    let input = settlement(member(&initial, 0), member(&initial, 1), 1);
    let key = Uuid::now_v7().to_string();
    let (one, two) = tokio::join!(
        add_record(&server, &token, &key, &input),
        add_record(&server, &token, &key, &input)
    );
    let statuses = [one.status_code(), two.status_code()];
    assert!(statuses.contains(&StatusCode::CREATED));
    assert!(statuses.contains(&StatusCode::OK));
    assert_eq!(one.json::<Value>(), two.json::<Value>());
    let mut changed = input.clone();
    changed["amount"] = json!(2);
    add_record(&server, &token, &key, &changed)
        .await
        .assert_status_conflict();
    let path = "/api/rooms/test-room/archive";
    server
        .put(path)
        .add_header("authorization", &token)
        .json(&json!({ "archived": true }))
        .await
        .assert_status_conflict();
    server
        .put(path)
        .add_header("authorization", &token)
        .json(&json!({ "archived": true, "confirm_unsettled": true }))
        .await
        .assert_status_ok();
    let archived = view(&server, "test-room", &token).await;
    assert_eq!(archived["archive_history"].as_array().unwrap().len(), 1);
    assert!(archived["room"]["archived_at"].is_string());
    assert_eq!(archived["records"].as_array().unwrap().len(), 1);
    assert_eq!(archived["ledger"]["status"], "pending");
    add_record(&server, &token, &Uuid::now_v7().to_string(), &input)
        .await
        .assert_status_conflict();
    add_record(&server, &token, &key, &input)
        .await
        .assert_status_ok();
    server
        .put(path)
        .add_header("authorization", &token)
        .json(&json!({ "archived": false }))
        .await
        .assert_status_ok();
    add(&server, &token, input).await;
    let after = view(&server, "test-room", &token).await;
    assert!(after["room"]["archived_at"].is_null());
    assert_eq!(after["archive_history"][0]["archived"], false);
    assert_eq!(after["records"].as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn refunds_retain_their_allocations_and_detach_from_deleted_expenses() {
    let (server, _) = server().await;
    let token = create(&server, "test-room", &["A", "B"]).await;
    let initial = view(&server, "test-room", &token).await;
    let (a, b) = (member(&initial, 0), member(&initial, 1));
    let expense = json!({
        "kind": "expense", "title": "食事", "payer_id": a, "amount": 100,
        "allocation": { "mode": "fixed", "shares": [{ "member_id": a, "value": 25 }, { "member_id": b, "value": 75 }] }
    });
    let created = add(&server, &token, expense.clone()).await;
    let id = created["record"]["id"].as_str().unwrap();
    let refund = json!({
        "kind": "refund", "recipient_id": b, "amount": 101, "expense_id": id,
        "allocation": { "mode": "ratio", "shares": [{ "member_id": a, "value": 1 }, { "member_id": b, "value": 2 }] }
    });
    let result = add(&server, &token, refund.clone()).await;
    assert_eq!(result["warnings"].as_array().unwrap().len(), 1);
    server
        .delete(&format!("/api/rooms/test-room/members/{a}"))
        .add_header("authorization", &token)
        .await
        .assert_status_conflict();
    server
        .post("/api/rooms/test-room/members")
        .add_header("authorization", &token)
        .json(&json!({ "name": "C" }))
        .await
        .assert_status(StatusCode::CREATED);
    let path = format!("/api/rooms/test-room/records/{id}");
    let mut changed = expense;
    changed["memo"] = json!("訂正");
    let edited = server
        .put(&path)
        .add_header("authorization", &token)
        .json(&changed)
        .await;
    edited.assert_status_ok();
    assert_eq!(
        edited.json::<Value>()["record"]["created_at"],
        created["record"]["created_at"]
    );
    let before = view(&server, "test-room", &token).await;
    assert_eq!(
        before["records"][0]["input"]["allocation"],
        refund["allocation"]
    );
    server
        .delete(&path)
        .add_header("authorization", &token)
        .await
        .assert_status(StatusCode::NO_CONTENT);
    let after = view(&server, "test-room", &token).await;
    assert_eq!(after["ledger"]["refund_total"], 101);
    assert!(after["records"][0]["input"]["expense_id"].is_null());
    assert_eq!(after["records"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn integer_and_fraction_overflow_roll_back_every_record_mutation() {
    let (server, _) = server().await;
    let token = create(&server, "test-room", &["A", "B"]).await;
    let initial = view(&server, "test-room", &token).await;
    let (a, b) = (member(&initial, 0), member(&initial, 1));
    let max = 9_007_199_254_740_991_i64;
    add(&server, &token, settlement(a, b, max)).await;
    let offset = add(&server, &token, settlement(b, a, max)).await;
    add(&server, &token, settlement(a, b, max)).await;
    let path = format!(
        "/api/rooms/test-room/records/{}",
        offset["record"]["id"].as_str().unwrap()
    );
    let before = view(&server, "test-room", &token).await;
    let create = add_record(
        &server,
        &token,
        &Uuid::now_v7().to_string(),
        &settlement(a, b, 1),
    )
    .await;
    create.assert_status(StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(create.json::<Value>()["code"], "overflow");
    server
        .put(&path)
        .add_header("authorization", &token)
        .json(&settlement(b, a, 1))
        .await
        .assert_status(StatusCode::UNPROCESSABLE_ENTITY);
    server
        .delete(&path)
        .add_header("authorization", &token)
        .await
        .assert_status(StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(view(&server, "test-room", &token).await, before);
    add(&server, &token, settlement(b, a, max)).await;
    let ratio = |denominator: i64| {
        json!({
            "kind": "expense", "title": "端数", "payer_id": a, "amount": 1,
            "allocation": { "mode": "ratio", "shares": [{ "member_id": a, "value": 9_999 }, { "member_id": b, "value": denominator - 9_999 }] }
        })
    };
    for divisor in [10_007, 10_009, 10_037] {
        add(&server, &token, ratio(divisor)).await;
    }
    let before = view(&server, "test-room", &token).await;
    add_record(&server, &token, &Uuid::now_v7().to_string(), &ratio(10_039))
        .await
        .assert_status(StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(view(&server, "test-room", &token).await, before);
}

#[tokio::test]
async fn validation_applies_grapheme_limits_and_allows_self_settlements() {
    let (server, _) = server().await;
    let valid_name = "👩‍👩‍👧‍👦".repeat(32);
    let token = create(&server, "test-room", &[&valid_name]).await;
    let initial = view(&server, "test-room", &token).await;
    let a = member(&initial, 0);
    assert_eq!(initial["members"][0]["name"], valid_name);
    for name in ["e\u{301}".repeat(33), "1\n2".into()] {
        server
            .post("/api/rooms/test-room/members")
            .add_header("authorization", &token)
            .json(&json!({ "name": name }))
            .await
            .assert_status_bad_request();
    }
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
