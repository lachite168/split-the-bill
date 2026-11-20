use axum::http::StatusCode;
use axum_test::TestServer;
use serde_json::Value;
use starter_api::{AppState, app, database::Database};
use uuid::Uuid;

use super::support::{create, member, settlement, view};

#[tokio::test]
#[ignore = "requires the NeoShowcase environment variables and a disposable MariaDB database"]
async fn neoshowcase_migrations_and_persistence() {
    assert_eq!(
        std::env::var("WALICAN_DATABASE").as_deref(),
        Ok("neoshowcase")
    );
    let db = Database::from_env().await.unwrap();
    let server = TestServer::new(app(AppState { db }, "https://stb.trap.show").unwrap());
    let id = format!("test-{}", &Uuid::now_v7().simple().to_string()[..24]);
    let token = create(&server, &id, &["太郎", "花子"]).await;
    let initial = view(&server, &id, &token).await;
    let key = Uuid::now_v7().to_string();
    let data = settlement(member(&initial, 0), member(&initial, 1), 123);
    let path = format!("/rooms/{id}/records");
    let add = || {
        server
            .post(&path)
            .add_header("authorization", &token)
            .add_header("idempotency-key", &key)
            .json(&data)
    };
    let (first, second) = tokio::join!(async { add().await }, async { add().await });
    assert!(matches!(
        first.status_code(),
        StatusCode::CREATED | StatusCode::OK
    ));
    assert!(matches!(
        second.status_code(),
        StatusCode::CREATED | StatusCode::OK
    ));
    assert_ne!(first.status_code(), second.status_code());
    assert_eq!(first.json::<Value>(), second.json::<Value>());
    drop(server);

    let db = Database::from_env().await.unwrap();
    let server = TestServer::new(app(AppState { db }, "https://stb.trap.show").unwrap());
    let summary = server
        .get(&format!("/rooms/{id}/summary"))
        .add_header("authorization", &token)
        .await;
    summary.assert_status_ok();
    assert_eq!(summary.json::<Value>()["name"], "旅行");
    server
        .post(&format!("/rooms/{id}/session/renew"))
        .add_header("authorization", &token)
        .await
        .assert_status_ok();
    assert_eq!(
        view(&server, &id, &token).await["records"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
}
