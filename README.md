# walican

旅行や食事の立替を共有する割り勘アプリの部内版です。traQアカウントでログインし、traQユーザーを部屋のメンバーに登録します。参加には共有リンクと部屋のパスワードを使えます。traQアカウントが不要な一般版は `main` ブランチです。

## WSL2 / Ubuntu で起動

リポジトリのルートで実行します。

```bash
mise run init
mise run dev
```

- [Web](http://127.0.0.1:5173)
- [Swagger UI](http://127.0.0.1:5173/swagger-ui/)
- [OpenAPI JSON](http://127.0.0.1:5173/api/openapi.json)
- [API ヘルスチェック](http://127.0.0.1:5173/api/health)

Node.js と Rust をセットアップ済みの場合は、`npm ci` と `npm run dev` でも起動できます。環境変数を変更するときは `.env.example` を `.env` にコピーしてください。部内版の既定の DB はルートの `app-traq.db` です。起動時にマイグレーションを適用します。

同じ作業ディレクトリで一般版と部内版を切り替える場合は、`.env` の `DATABASE_URL` に各ブランチ用の DB を指定してください。既定では一般版が `app.db`、部内版が `app-traq.db` を使います。

### ローカルで traQ にログインする

1. [traQ Bot Console](https://bot-console.trap.jp/clients) で OAuth Client を登録します。リダイレクト先 URL は `http://127.0.0.1:5173/auth/traq/callback`、スコープは **ユーザーID取得 (`openid`)** と **プロフィール取得 (`profile`)** です。
2. プロジェクト直下の `.env` に `TRAQ_CLIENT_ID` と `TRAQ_CLIENT_SECRET` を設定します。メンバー候補とアカウントの照合に使う `TRAQ_BOT_TOKEN` と `curl` も必要です。
3. `mise run dev` を起動し直し、[ローカルの Web](http://127.0.0.1:5173/) で **traQ でログイン** を押します。

開発サーバーを再起動するとログインセッションが切れます。NeoShowcase ではプラットフォームの HARD 認証を使います。

## NeoShowcase へのデプロイ

Frontend と Backend を別々のアプリとして登録し、Backend に NeoShowcase の MariaDB を割り当てます。画面の各項目に入力する値は [NeoShowcase の設定手順](docs/NEOSHOWCASE.md) を参照してください。

## 基本操作

1. **部屋を作る** から部屋名とパスワードを入力し、traQユーザーをメンバーに選びます。自動生成された部屋IDは変更できます。
2. **共有リンク** とパスワードを参加者に伝えます。参加者はトップ画面の **IDで入室** からも入れます。
3. **支出を追加** から支払った人と負担する人を選びます。均等・金額指定・整数比の配分を使えます。店などからの返金は **返金を追加** から登録します。
4. **精算** タブで送金案を確認します。実際に送金したら、案の **記録** または **精算を記録** から保存します。
5. **設定** で部屋情報やメンバーを編集できます。部屋をアーカイブすると閲覧専用になり、トップ画面の **アーカイブも表示** で開けます。

部屋の履歴はtraQアカウントに保存されます。以前と同じブラウザであれば、ホームの **取り込む** から旧履歴を移せます。旧入室期限が切れている場合、履歴から開く際に部屋のパスワードを入力します。

## API

公式画面と外部クライアントは同じ API を使います。OpenAPI 定義は Rust の型とルートから生成します。リクエストとレスポンスの形式は Swagger UI または OpenAPI JSON で確認できます。

開発時は Vite、Compose では nginx が `/api/` を受け付け、接頭辞を取り除いて Axum に転送します。たとえば Web の `/api/health` は、ポート3000の Axum の `/health` につながります。

| 操作                           | メソッドとパス                                          |
| ------------------------------ | ------------------------------------------------------- |
| ログイン中のtraQユーザーを取得 | `GET /api/auth/session`                                 |
| traQユーザー候補を取得         | `GET /api/traq/users`                                   |
| 自分の部屋履歴を取得           | `GET /api/me/rooms`                                     |
| 旧ブラウザ履歴を取り込む       | `POST /api/me/rooms/import`                             |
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

部屋への入室権限はログイン中のtraQユーザーに紐づきます。開き直したときに期限を延長すると、そこから30日間有効です。作成・入室で返る部屋トークンを使うAPIクライアントにも、同じユーザーでの認証が必要です。

入室試行は API プロセスごとに1分間で1部屋あたり30回、接続元 IP あたり120回までです。パスワードのハッシュ化と照合は合計4件まで同時に実行します。制限に達した場合は `429` と、再試行までの秒数を示す `Retry-After` を返します。API は接続元 IP に直接の接続相手を使うため、リバースプロキシ配下では同じプロキシを経由する利用者が IP 単位の枠を共有します。Compose の nginx では入室試行に利用者の接続元別の制限も適用します。

記録追加では `Idempotency-Key` に UUID を指定します。通信切断時は同じキーと入力を再送してください。保存済みの操作は元のレスポンスを `200` で返します。同じ内容を別の記録として追加する場合は、新しいキーを指定します。

Web 画面では結果が未確認の記録の入力をブラウザに一時保存します。ダイアログを閉じたりページを再読み込みしたりした後も、部屋の「保存結果を確認」から同じ操作を再送できます。

残高の `whole` は整数部分、`numerator` と `denominator` は約分済みの符号付き端数です。正の残高は受け取り、負の残高は支払いを表します。計算結果が許容範囲を超える変更は `422` で取り消されます。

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

Compose では [Web](http://localhost:8080) を nginx で配信し、SQLite を部内版専用の `traq-sqlite-data` ボリュームに保持します。

| 場所                                | 役割                                           |
| ----------------------------------- | ---------------------------------------------- |
| `apps/web/src/pages/`               | 部屋の履歴、入室ルート                         |
| `apps/web/src/components/rooms/`    | 部屋の画面、入室・設定・メンバーのフォーム     |
| `apps/web/src/components/records/`  | 金銭記録の一覧・詳細と、配分を含む入力フォーム |
| `apps/web/src/components/ledger/`   | 残高と精算案の表示                             |
| `apps/api/src/rooms.rs`・`rooms/`   | 部屋 API のルートと操作別ハンドラ              |
| `apps/api/src/ledger.rs`・`ledger/` | 有理数の残高計算、入力検証、精算案             |

仕様は [docs/specs.md](docs/specs.md)、実装時に選んだ方式は [docs/handoff_for_llm.md](docs/handoff_for_llm.md)、CI は [docs/GITHUB.md](docs/GITHUB.md) を参照してください。
