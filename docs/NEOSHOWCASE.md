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

`main` に変更を取り込んでからデプロイする場合は、両方の Branch を `main` にします。別ブランチで先に試す場合は、そのブランチをリモートに push してから両方で選択します。

## URLs

3つとも `https`、サブドメイン `stb`、ドメイン `.trap.show` を選びます。

| アプリ   | 公開パス      | パス欄の値   | 転送先       | 詳細の Strip Prefix |
| -------- | ------------- | ------------ | ------------ | ------------------- |
| Frontend | `/`           | 空欄         | 静的ファイル | 無効                |
| Backend  | `/api`        | `api`        | `3000/TCP`   | 有効                |
| Backend  | `/swagger-ui` | `swagger-ui` | `3000/TCP`   | 無効                |

既存の Backend がルートに割り当てられている場合は、先にそのパスを `api` に変更し、`swagger-ui` を追加します。その後 Frontend にルートを割り当てます。Port Forwarding は両方とも空欄にします。

`/api/health` はプロキシで `/health` に変換して Axum に転送されます。Swagger UI は `/swagger-ui/` で配信し、同じホストの `/api/openapi.json` を読み込みます。SPA を有効にすると、共有リンクの `/rooms/...` を直接開けます。

## Backend の Environment Variables

| Key                | Value                                      |
| ------------------ | ------------------------------------------ |
| `WALICAN_DATABASE` | `neoshowcase`                              |
| `HOST`             | `0.0.0.0`                                  |
| `PORT`             | `3000`                                     |
| `CORS_ORIGIN`      | `https://stb.trap.show`                    |
| `RUST_LOG`         | `walican_api=info,tower_http=info`（任意） |

NeoShowcase が設定する `NS_MARIADB_HOSTNAME`、`NS_MARIADB_PORT`、`NS_MARIADB_DATABASE`、`NS_MARIADB_USER`、`NS_MARIADB_PASSWORD` をそのまま使います。起動時に MariaDB のマイグレーションを適用します。接続先が不足している場合は起動エラーになります。

画面に残っている `DATABASE_URL` と `JWT_SECRET` は削除できます。NeoShowcase モードでは MariaDB の設定を優先し、セッションは既存のランダムな部屋トークンで管理します。Frontend の環境変数は空欄で構いません。

## 確認

- [画面](https://stb.trap.show/) で部屋を作成し、共有リンクから開けることを確認します。
- [API ヘルスチェック](https://stb.trap.show/api/health) が `{"status":"ok"}` を返すことを確認します。
- [Swagger UI](https://stb.trap.show/swagger-ui/) が [OpenAPI JSON](https://stb.trap.show/api/openapi.json) を読み込めることを確認します。
- Backend の再デプロイ後に作成済みの部屋を開けることを確認します。

ローカル開発と既存の Compose は既定で SQLite を使用します。ローカルで MariaDB を使う場合は、`WALICAN_DATABASE` を設定せずに `DATABASE_URL` を `mysql://...` にできます。ローカルの SQLite にある部屋は別のデータベースに保存されています。
