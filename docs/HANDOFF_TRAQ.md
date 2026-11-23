# walican の traQ 連携を Codex に引き継ぐ

2026-11-23 時点。対象は `split-the-bill` の traQ 連携版です。一般版は [README.md](../README.md)、初期版の設計は [handoff_for_llm.md](handoff_for_llm.md) を参照してください。

## 作業ブランチ

| ブランチ・参照         | 確認時のコミット | 内容                                                                   |
| ---------------------- | ---------------- | ---------------------------------------------------------------------- |
| `main` / `origin/main` | `b52cb55`        | 確認時のチェックアウト先。一般版の割り勘アプリです。                   |
| ローカルの `traq`      | `b52cb55`        | `origin/traq` より2コミット前です。                                    |
| `origin/traq`          | `1e401a5`        | PR #7 で traQ 連携を取り込んだブランチです。ここから作業を再開します。 |
| `feat/traq`            | `e9c006b`        | PR #7 の実装コミットです。                                             |
| `hero-ui`              | `8ed6807`        | HeroUI と Tailwind CSS の移行を行った独立ブランチです。                |

traQ 連携は `traq` ブランチ専用です。修正や PR の取り込み先も `traq` にしてください。HeroUI の作業は `hero-ui` で扱ってください。

同じ WSL ワークスペースで再開する場合は、変更状況を確認してから `traq` を進めます。

```bash
git status --short --branch
git fetch origin
git switch traq
git merge --ff-only origin/traq
```

## 仕様と実装の入口

- traQ ログインを必須にします。NeoShowcase では Frontend の `/` と Backend の `/api`、`/swagger-ui` に **HARD** を設定します。Axum の `apps/api/src/traq_auth.rs` が、認証プロキシから受け取ったユーザー名を traQ ユーザー一覧に照合します。運用設定は `traq` ブランチの [NEOSHOWCASE.md](NEOSHOWCASE.md) を参照してください。
- 部屋の作成・入室履歴を traQ ユーザーの UUID に紐づけます。`GET /api/me/rooms` で履歴を読み込み、以前と同じブラウザかつ同じオリジンに残っている旧履歴は、ホームの「取り込む」から移行できます。旧トークンが使えない部屋は再度パスワードが必要です。サーバー側は `apps/api/src/rooms/history.rs`、ブラウザ側は `apps/web/src/lib/legacyRooms.ts` が入口です。
- 部屋のメンバーは traQ のユーザー一覧から選択します。`apps/api/src/traq.rs` が `TRAQ_BOT_TOKEN` で一覧を取得し、Web は `TraqUserPicker.tsx` で候補を表示します。`TraqAvatar.tsx` は `https://q.trap.jp/api/v3/public/icon/{username}` からアイコンを表示します。

## ローカルでの再開手順

1. `traq` に切り替えた後、必要に応じて `mise run init` を実行します。
2. プロジェクト直下の `.env` で `TRAQ_CLIENT_ID`、`TRAQ_CLIENT_SECRET`、`TRAQ_BOT_TOKEN` を設定します。確認時は3項目とも値が入っていました。別のチェックアウトで再開する場合は既存の開発用 Client と Bot の設定を使ってください。
3. traQ Bot Console の OAuth Client でリダイレクト先を **`http://127.0.0.1:5173/auth/traq/callback`** に設定します。スコープは `openid` と `profile` です。
4. `mise run dev` を実行し、[ローカルのアプリ](http://127.0.0.1:5173/) で「traQ でログイン」を押します。API の既定アドレスは `127.0.0.1:3000` です。

ローカルの認証処理は `apps/web/dev.traq-auth.ts` にあります。未ログインの `/api/auth/session` は Vite が `200` と `null` を返し、Web がログインボタンを表示します。認証完了後は元のページに戻ります。開発サーバーを再起動するとログインセッションが切れます。NeoShowcase ではプラットフォームが認証を担当し、Backend の `TRAQ_BOT_TOKEN` を設定します。

## 直近の障害と確認状況

- `ECONNREFUSED 127.0.0.1:3000` は、API の起動待ちや起動失敗時に Vite が出していました。直近の利用ログでは `API ready` まで到達しています。再発時は API 側のログと `/api/health` を先に確認してください。
- `migration 3 was previously applied but has been modified` への互換処理は `apps/api/src/database.rs` にあります。既知の改訂版マイグレーション3は、当時のSQLを `revised_user_room_history.sql` で照合したうえで起動時に扱います。既存の `app.db` や Compose のボリュームを残した状態で調査してください。
- `origin/traq` のコミットから OAuth、API クライアント、旧履歴移行のテストを実行し、4件が通過しました。この引き継ぎ時は WSL の起動が `Wsl/E_ACCESSDENIED` だったため、`mise run dev` の通し起動と実際の traQ へのログインは未確認です。

## 最初に確認すること

1. 未ログインのブラウザでログインボタンが表示され、traQ で認可した後に元のページへ戻って自分のアカウントで利用できるか確認します。
2. traQ ユーザーを選んで部屋を作成し、アイコンが表示されることと、同じアカウントで別ブラウザにログインした際に部屋の履歴が出ることを確認します。旧履歴が残っている環境では「取り込む」も確認します。
3. NeoShowcase を検証する場合は、両アプリのデプロイブランチ、対象URLの HARD 設定、既存の MariaDB を確認します。公開環境を更新したかどうかは、この引き継ぎでは確認していません。
