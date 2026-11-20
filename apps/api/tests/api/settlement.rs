use super::support::{add, add_record, create, member, server, settlement, view};
use axum::http::StatusCode;
use serde_json::{Value, json};
use uuid::Uuid;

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
        "/rooms/test-room/records/{}",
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
