use super::support::{add, add_record, create, member, server, settlement, traq_id, view};
use axum::http::StatusCode;
use serde_json::{Value, json};
use uuid::Uuid;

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
    let path = "/rooms/test-room/archive";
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
        .delete(&format!("/rooms/test-room/members/{a}"))
        .add_header("authorization", &token)
        .await
        .assert_status_conflict();
    server
        .post("/rooms/test-room/members")
        .add_header("authorization", &token)
        .json(&json!({ "traq_id": traq_id("C") }))
        .await
        .assert_status(StatusCode::CREATED);
    let path = format!("/rooms/test-room/records/{id}");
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
