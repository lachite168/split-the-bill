# NeoShowcase へのデプロイ

同じリポジトリから Frontend と Backend を別々にデプロイします。公開ドメインは `stb.trap.show` とし、NeoShowcase のパス設定で振り分けます。

## General と Build

| 項目                 | Frontend                        | Backend                            |
| -------------------- | ------------------------------- | ---------------------------------- |
| Application Name     | `split-the-bill-web` を新規作成 | 設定済みの `split-the-bill` を使用 |
| Branch               | デプロイ設定を含むブランチ      | Frontend と同じブランチ            |
| Deploy Type          | Static                          | Runtime                            |
| Build Type           | Dockerfile                      | Dockerfile                         |
| Context              | `.`                             | `.`                                |
| Dockerfile Name      | `Dockerfile`                    | `Dockerfile.api`                   |
| Artifact Path        | `/usr/share/nginx/html`         | —                                  |
| SPA                  | 有効                            | —                                  |
| Use Database         | No                              | Yes、MariaDB                       |
| Entrypoint / Command | —                               | 空欄                               |

traQ連携版をデプロイするときは、Frontend と Backend の両方で traQ 連携のブランチを選択します。

## URLs

3つとも `https`、サブドメイン `stb`、ドメイン `.trap.show` を選びます。

| アプリ   | 公開パス      | パス欄の値   | 転送先       | 詳細の Strip Prefix |
| -------- | ------------- | ------------ | ------------ | ------------------- |
| Frontend | `/`           | 空欄         | 静的ファイル | 無効                |
| Backend  | `/api`        | `api`        | `3000/TCP`   | 有効                |
| Backend  | `/swagger-ui` | `swagger-ui` | `3000/TCP`   | 無効                |

既存の Backend がルートに割り当てられている場合は、先にそのパスを `api` に変更し、`swagger-ui` を追加します。その後 Frontend にルートを割り当てます。Port Forwarding は両方とも空欄にします。

`/api/health` はプロキシで `/health` に変換して Axum に転送されます。Swagger UI は `/swagger-ui/` で配信し、同じホストの `/api/openapi.json` を読み込みます。SPA を有効にすると、共有リンクの `/rooms/...` を直接開けます。

## traQログインを必須にする版

この版では、Frontend と Backend の両方で認証対応のブランチをデプロイします。
URL設定の「部員認証」は Frontend の `/`、Backend の `/api` と `/swagger-ui` をすべて **HARD** に設定します。

- 未認証で開くと NeoShowcase が traQ 認証に案内します。ログイン後は、開いていたページに戻ります。
- Axum は `X-Forwarded-User` が空のリクエストに `401` を返します。`/api/health` はヘルスチェック用です。
- Axum は NeoShowcase が付与するヘッダーを信頼します。Backend を外部に公開する経路は上記の認証付きのURLに限定し、Port Forwarding は空欄にします。
- 部屋の履歴は traQ ユーザーの UUID に紐づきます。同じURLで以前使っていたブラウザでは、ホームの「取り込む」から既存の履歴を移せます。旧トークンの確認ができない部屋も履歴には残り、開く際に部屋のパスワードを求めます。

## Backend の Environment Variables

| Key                | Value                                      |
| ------------------ | ------------------------------------------ |
| `WALICAN_DATABASE` | `neoshowcase`                              |
| `HOST`             | `0.0.0.0`                                  |
| `PORT`             | `3000`                                     |
| `CORS_ORIGIN`      | `https://stb.trap.show`                    |
| `TRAQ_BOT_TOKEN`   | ユーザー一覧取得用の traQ Bot Access Token |
| `RUST_LOG`         | `walican_api=info,tower_http=info`（任意） |

NeoShowcase が設定する `NS_MARIADB_HOSTNAME`、`NS_MARIADB_PORT`、`NS_MARIADB_DATABASE`、`NS_MARIADB_USER`、`NS_MARIADB_PASSWORD` をそのまま使います。起動時に MariaDB のマイグレーションを適用します。接続先が不足している場合は起動エラーになります。

NeoShowcase モードでは MariaDB の設定を優先します。traQ Bot Access Token は Backend の環境変数にだけ登録します。Bot は traQ のユーザー一覧を取得し、画像は traQ の公開アイコン API から表示します。Frontend の環境変数は空欄で構いません。

## 確認

- [画面](https://stb.trap.show/) で部屋を作成し、共有リンクから開けることを確認します。
- [API ヘルスチェック](https://stb.trap.show/api/health) が `{"status":"ok"}` を返すことを確認します。
- [Swagger UI](https://stb.trap.show/swagger-ui/) が [OpenAPI JSON](https://stb.trap.show/api/openapi.json) を読み込めることを確認します。
- Backend の再デプロイ後に作成済みの部屋を開けることを確認します。
- 同じtraQユーザーで別ブラウザからログインし、履歴が表示されることを確認します。

ローカル開発と既存の Compose は既定で SQLite を使用します。ローカルで MariaDB を使う場合は、`WALICAN_DATABASE` を設定せずに `DATABASE_URL` を `mysql://...` にできます。ローカルの SQLite にある部屋は別のデータベースに保存されています。
