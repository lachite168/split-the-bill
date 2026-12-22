# walican

旅行や食事の立替を共有する割り勘アプリです。部屋を作ってメンバーを登録し、招待リンクとパスワードで参加します。支出・返金・実際の送金を記録すると、各メンバーの残高と精算案を確認できます。

React / TypeScript / Material UI の Web アプリと Rust / Axum の API で構成しています。データベースはローカルでは SQLite、NeoShowcase では MariaDB を使用します。

## WSL2 / Ubuntu で起動

mise と Rust のビルドに必要なツール（C コンパイラ、CMake など）を用意し、リポジトリのルートで実行します。Node.js のバージョンは `.node-version`、Rust は `mise.toml` で管理しています。

```bash
mise run init
mise run dev
```

- [Web](http://localhost:5173)
- [Swagger UI](http://localhost:5173/swagger-ui/)
- [OpenAPI JSON](http://localhost:5173/api/openapi.json)
- [API ヘルスチェック](http://localhost:5173/api/health)

Node.js と Rust をセットアップ済みの場合は、`npm ci` と `npm run dev` でも起動できます。環境変数を変更するときは `.env.example` を `.env` にコピーしてください。既定の DB はルートの `app.db` です。起動時にマイグレーションを適用します。環境変数、個別起動、トラブルシューティングは [開発ガイド](docs/DEVELOPMENT.md) を参照してください。

## NeoShowcase へのデプロイ

Frontend と Backend を別々のアプリとして登録し、Backend に NeoShowcase の MariaDB を割り当てます。画面の各項目に入力する値は [NeoShowcase の設定手順](docs/NEOSHOWCASE.md) を参照してください。

## 基本操作

1. **部屋を作る** から部屋名、パスワード、メンバーを入力します。自動生成された部屋IDは変更できます。
2. **招待リンク** とパスワードを参加者に伝えます。参加者はトップ画面の **IDで入室** からも入れます。
3. **支出を追加** から支払った人と負担する人を選びます。均等・金額指定・整数比の配分を使えます。店などからの返金は **返金を追加** から登録します。
4. **精算** タブで送金案を確認します。実際に送金したら、案の **記録** または **精算を記録** から保存します。
5. **設定** で部屋情報やメンバーを編集できます。部屋をアーカイブすると閲覧専用になり、トップ画面の **アーカイブも表示** で開けます。

## API

公式画面と外部クライアントは同じ API を使います。OpenAPI 定義は Rust の型とルートから生成します。リクエストとレスポンスの形式は Swagger UI または OpenAPI JSON で確認できます。

開発時は Vite、Compose では nginx が `/api/` を受け付け、接頭辞を取り除いて Axum に転送します。たとえば Web の `/api/health` は、ポート3000の Axum の `/health` につながります。

| 操作                           | メソッドとパス                                          |
| ------------------------------ | ------------------------------------------------------- |
| 部屋を作成                     | `POST /api/rooms`                                       |
| パスワードで入室               | `POST /api/rooms/{room_id}/join`                        |
| 開き直した部屋の入室期限を延長 | `POST /api/rooms/{room_id}/session/renew`               |
| 部屋・記録・残高・精算案を取得 | `GET /api/rooms/{room_id}`                              |
| 部屋の概要を取得               | `GET /api/rooms/{room_id}/summary`                      |
| 部屋情報を保存                 | `PUT /api/rooms/{room_id}/settings`                     |
| アーカイブ・解除               | `PUT /api/rooms/{room_id}/archive`                      |
| メンバーを追加                 | `POST /api/rooms/{room_id}/members`                     |
| メンバーを編集・削除           | `PUT / DELETE /api/rooms/{room_id}/members/{entity_id}` |
| 金銭記録を追加                 | `POST /api/rooms/{room_id}/records`                     |
| 金銭記録を編集・削除           | `PUT / DELETE /api/rooms/{room_id}/records/{entity_id}` |

具体的なリクエスト例、エラーコード、再送時の挙動は [API 利用ガイド](docs/API.md) を参照してください。

作成・入室で受け取った `token` を `Authorization: Bearer <token>` で送信します。記録追加には操作ごとの UUID を `Idempotency-Key` として指定します。Web 画面で保存結果が未確認のときは、部屋の「保存結果を確認」から再送できます。

## 開発

| コマンド                        | 用途                             |
| ------------------------------- | -------------------------------- |
| `mise run check`                | 型・lint・整形・テストの一括確認 |
| `npm run type-check`            | TypeScript の型検査              |
| `npm run lint`                  | Oxlint と Clippy                 |
| `npm run format`                | Prettier と rustfmt              |
| `npm test`                      | Web テストと API 統合テスト      |
| `npm run test:web`              | Web のテストのみ                 |
| `npm run test:api`              | API の統合テストのみ             |
| `npm run build`                 | Web と API の本番ビルド          |
| `mise run up` / `mise run down` | Compose で起動・停止             |

Compose では [Web](http://localhost:8080) を nginx で配信し、SQLite を名前付きボリュームに保持します。ホストで直接起動した場合の `app.db` とは保存先が異なります。

| 場所                                | 役割                                           |
| ----------------------------------- | ---------------------------------------------- |
| `apps/web/src/pages/`               | 部屋の履歴、入室ルート                         |
| `apps/web/src/components/rooms/`    | 部屋の画面、入室・設定・メンバーのフォーム     |
| `apps/web/src/components/records/`  | 金銭記録の一覧・詳細と、配分を含む入力フォーム |
| `apps/web/src/components/ledger/`   | 残高と精算案の表示                             |
| `apps/api/src/rooms.rs`・`rooms/`   | 部屋 API のルートと操作別ハンドラ              |
| `apps/api/src/ledger.rs`・`ledger/` | 有理数の残高計算、入力検証、精算案             |

## ドキュメント

| 資料                                  | 内容                                       |
| ------------------------------------- | ------------------------------------------ |
| [仕様書](docs/specs.md)               | 機能要件、金銭計算、権限、将来の拡張       |
| [開発ガイド](docs/DEVELOPMENT.md)     | 環境変数、DB、テスト、起動時の調査         |
| [API 利用ガイド](docs/API.md)         | 認証、支出登録から精算までの実行例、エラー |
| [実装ガイド](docs/handoff_for_llm.md) | 実装の入口、データモデル、設計上の決定     |
| [NeoShowcase](docs/NEOSHOWCASE.md)    | デプロイの設定と確認手順                   |
| [GitHub](docs/GITHUB.md)              | CI、依存関係の更新、PR                     |

初期のプロジェクトひな形は [TEMPLATE_REQUIREMENTS.md](docs/TEMPLATE_REQUIREMENTS.md)、traQ 連携版の過去の作業記録は [HANDOFF_TRAQ.md](docs/HANDOFF_TRAQ.md) にあります。
