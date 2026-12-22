# 開発ガイド

## セットアップと起動

コマンドはリポジトリのルートで実行する。Node.js / npm の対応バージョンは [package.json](../package.json) と [.node-version](../.node-version)、Rust の設定は [mise.toml](../mise.toml) を参照。

Ubuntu / WSL2 では Rust の依存クレートのビルドに必要な C/C++ コンパイラと CMake を用意する。

```bash
sudo apt update
sudo apt install build-essential cmake
mise run init
mise run dev
```

Web は [localhost:5173](http://localhost:5173/)、API は `127.0.0.1:3000` で待ち受ける。初回は Rust のビルドに時間がかかることがある。API ログに `API ready` が表示されてから画面を操作する。

API と Web のログを個別に確認したい場合は、別々のターミナルで以下を実行する。

```bash
npm run dev:api
npm run dev:web
```

本番向けの Web をローカルで確認する場合は `npm run build:web` の後に `npm run preview` を実行する。プレビューのポートは 4173 で、別途 API を起動しておく。

## 環境変数

設定を変える場合は [.env.example](../.env.example) を参考に、ルートの `.env` に値を設定する。API は起動時、Vite は開発・プレビューサーバーの起動時に読み込む。

| 変数               | ローカルの既定値          | 用途                                                                            |
| ------------------ | ------------------------- | ------------------------------------------------------------------------------- |
| `HOST`             | `127.0.0.1`               | API の待ち受けアドレス                                                          |
| `PORT`             | `3000`                    | API のポート                                                                    |
| `DATABASE_URL`     | `sqlite://app.db`         | DB 接続先。MariaDB は `mysql://...` を指定                                      |
| `API_PROXY_TARGET` | `http://127.0.0.1:<PORT>` | Vite が API を転送する先                                                        |
| `CORS_ORIGIN`      | `http://localhost:5173`   | ブラウザからのクロスオリジンアクセスを許可するオリジン                          |
| `RUST_LOG`         | `info`                    | Rust のログレベル。例では `walican_api=debug,tower_http=info`                   |
| `WALICAN_DATABASE` | 未設定                    | `neoshowcase` を指定すると NeoShowcase の DB 設定を優先。その他の値は起動エラー |

NeoShowcase で使用する `NS_MARIADB_*` の5変数は [デプロイ手順](NEOSHOWCASE.md#backend-の-environment-variables) を参照する。

## データの保存先

| 実行環境       | DB                                                             |
| -------------- | -------------------------------------------------------------- |
| `mise run dev` | ルートの `app.db`                                              |
| `mise run up`  | Compose の名前付きボリューム `sqlite-data` 内の `/data/app.db` |
| NeoShowcase    | 割り当てられた管理 MariaDB                                     |

SQLite と MariaDB は接続時に対応する SQL マイグレーション（[`migrations/`](../apps/api/migrations/)・[`migrations-mariadb/`](../apps/api/migrations-mariadb/)）を適用する。適用済みの SQL を編集する場合、既存 DB ではチェックサムの不一致で起動できなくなるため、スキーマの変更は新規マイグレーションとして追加する。

Compose の起動・停止・ログ確認は以下のコマンドで行う。

```bash
mise run up
docker compose ps
docker compose logs -f api
mise run down
```

`mise run down` はデータボリュームを保持する。`docker compose down -v` はボリューム内の部屋・記録を削除する。SQLite は WAL モードを使うため、DB ファイルのバックアップは SQLite のバックアップ機能を使うか、API を停止した状態で関連ファイルも含めて行う。

## 検証

変更後は以下で CI の主要なチェックを実行できる。

```bash
mise run check
mise run build
```

| テスト             | 確認する内容                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `npm run test:web` | 金額・文字列の処理、テーマ、ブラウザの部屋履歴、API の再送処理                                           |
| `npm run test:api` | 部屋ごとの認証・期限・試行制限、入力検証、記録とアーカイブ、端数・精算案、オーバーフロー時のロールバック |

API の通常の統合テストはインメモリ SQLite を使う。開発中の部屋と分離されている。MariaDB のテストは外部 DB が必要なため通常のテストではスキップされる。

### MariaDB の統合テスト

検証専用の MariaDB 11.4 を Docker で起動し、NeoShowcase と同じ環境変数で永続化と並行再送を確認できる。

```bash
docker run --rm -d --name walican-test-db \
  -p 127.0.0.1:3307:3306 \
  -e MARIADB_DATABASE=walican_test \
  -e MARIADB_USER=walican \
  -e MARIADB_PASSWORD=walican_test_password \
  -e MARIADB_RANDOM_ROOT_PASSWORD=1 \
  mariadb:11.4
```

`docker exec walican-test-db healthcheck.sh --connect --innodb_initialized` が成功したらテストを実行する。

```bash
WALICAN_DATABASE=neoshowcase \
NS_MARIADB_HOSTNAME=127.0.0.1 \
NS_MARIADB_PORT=3307 \
NS_MARIADB_DATABASE=walican_test \
NS_MARIADB_USER=walican \
NS_MARIADB_PASSWORD=walican_test_password \
cargo test --locked -p walican-api --test api neoshowcase_migrations_and_persistence -- --ignored
```

テストは部屋・記録を作成するので検証用の DB に対して実行する。終了後は `docker stop walican-test-db` でテスト用コンテナを停止する。

## トラブルシューティング

| 症状                                         | 確認すること                                                                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Vite が `ECONNREFUSED 127.0.0.1:3000` を出す | API の起動ログと `PORT` / `API_PROXY_TARGET` を確認。まず `curl -f http://127.0.0.1:3000/health` で DB 接続まで確認する |
| 5173 または 3000 が使用中                    | 既存の開発サーバーや Compose の起動状況を確認する。Vite は 5173 が使用中の場合は起動エラーになる                        |
| DB のマイグレーションに失敗する              | 接続先・書き込み権限・エラーログと適用済みマイグレーションを確認する                                                    |
| 部屋が履歴に表示されない                     | ブラウザとオリジン（`localhost` / `127.0.0.1`、ポート）の違い、アーカイブ表示の切り替えを確認する                       |
| 入室状態が切れた                             | 現在の部屋パスワードで入り直す。既存の部屋履歴はブラウザに残る                                                          |
| 記録の保存結果が未確認                       | 部屋の「保存結果を確認」から同じ操作を再送する                                                                          |

API のヘルスチェックを直接確認できる場合は、次に Web 経由の `http://localhost:5173/api/health` を確認するとプロキシの問題を切り分けられる。
