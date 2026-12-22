# walican 実装ガイド

機能要件は [specs.md](specs.md)、起動方法と API の入口は [README.md](../README.md) を参照してください。

## 初期版

- 部屋の作成、共有、パスワードでの入室、ブラウザ内の部屋の履歴を実装。
- 支出・返金・精算とメンバーの追加、編集、削除を実装。支出・返金には均等、金額指定、整数比の配分がある。
- 残高、精算案、精算完了、アーカイブ・解除とその操作履歴を実装。
- 直接の貸付は初期版の範囲外。金銭記録の訂正・削除履歴と専用の計算根拠画面は保留。現行記録の配分内訳と端数付き残高は確認できる。
- 日本語のレスポンシブ画面を実装。NeoShowcase のデプロイ手順も用意している。

## 実装で選んだ方式

| 項目     | 方式                                                                                                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 認証     | Argon2id で部屋パスワードをハッシュ化する。部屋に紐付くランダムな Bearer トークンを発行し、DB にその SHA-256 ハッシュと有効期限を保存する。画面では部屋履歴とトークンを localStorage に保存する。 |
| 有効期限 | 部屋を開くときに延長専用 API を呼ぶ。閲覧中のポーリングとトップ画面での概要の取得は期限を延長しない。                                                                                             |
| DB       | 部屋の内容は部屋単位の JSON として保持する。セッションと記録追加の操作キーは別テーブル。SQLite では `BEGIN IMMEDIATE`、MariaDB では部屋行の `SELECT ... FOR UPDATE` により書き込みを直列化する。  |
| 金額     | サーバーの途中計算では多倍長の有理数を使う。正規化後に整数部分・分子・分母を安全整数の範囲で検証し、範囲外の変更はトランザクションを取り消す。                                                    |
| 精算案   | 残高の整数部分を切り出し、差額があれば端数の大きい順に1円ずつ補う。送金額・受取額の大きい順に相手を組み合わせ、同額ではメンバーの登録順で決める。                                                 |
| 自動反映 | 開いている部屋は4秒間隔、トップ画面の認証済みの部屋概要は5秒間隔で取得する。編集フォームは開いたときの入力値を保持する。                                                                          |
| 再送     | 部屋ごとに `Idempotency-Key` の UUID と入力・保存結果を保持する。再送は保存済みの結果を返し、違う入力でのキー再利用は `409`。初期版ではキーの自動削除を行わない。                                 |
| メンバー | 部屋に1〜100人を登録する。名前の前後の空白を保存し、空白だけの名前は入力エラーにする。                                                                                                            |

ひな形の SQLite マイグレーションは既存 DB との整合性のため維持している。部屋用テーブルは `0002_rooms.sql` で追加する。

NeoShowcase では [設定手順](NEOSHOWCASE.md) に沿って Frontend と Backend を分け、管理 MariaDB を使う。MariaDB 用のマイグレーションは `apps/api/migrations-mariadb/` にあり、部屋の書き込みは `SELECT ... FOR UPDATE` で直列化する。

## 実装を変更する際の入口

| 領域                       | 主なファイル                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 画面遷移・テーマ           | [App.tsx](../apps/web/src/App.tsx)、[theme.ts](../apps/web/src/theme.ts)                                                                             |
| 部屋の表示・再取得         | [AuthorizedRoom.tsx](../apps/web/src/components/rooms/AuthorizedRoom.tsx)、[RoomHistory.tsx](../apps/web/src/components/rooms/RoomHistory.tsx)       |
| 記録の入力と再送           | [useRecordDraft.ts](../apps/web/src/components/records/useRecordDraft.ts)、[recordOperations.ts](../apps/web/src/lib/recordOperations.ts)            |
| Web の API 型と通信        | [types.ts](../apps/web/src/api/types.ts)、[api.ts](../apps/web/src/api.ts)                                                                           |
| 部屋のアクセス制御         | [auth.rs](../apps/api/src/auth.rs)、[limits.rs](../apps/api/src/auth/limits.rs)                                                                      |
| API の入口と OpenAPI       | [lib.rs](../apps/api/src/lib.rs)、[rooms.rs](../apps/api/src/rooms.rs)                                                                               |
| DB 接続・トランザクション  | [database.rs](../apps/api/src/database.rs)、[storage.rs](../apps/api/src/rooms/storage.rs)                                                           |
| 記録・配分の検証と残高計算 | [validation.rs](../apps/api/src/ledger/validation.rs)、[ledger.rs](../apps/api/src/ledger.rs)、[settlement.rs](../apps/api/src/ledger/settlement.rs) |

## 永続化

| テーブル            | 内容                                                                              |
| ------------------- | --------------------------------------------------------------------------------- |
| `rooms`             | 部屋ID、パスワードのハッシュ、部屋情報・メンバー・金銭記録・アーカイブ履歴の JSON |
| `room_sessions`     | トークンの SHA-256 ハッシュ、対象の部屋、有効期限（Unix 秒）                      |
| `record_operations` | 部屋と操作 UUID の組、登録時の入力とレスポンスの JSON                             |

残高・精算案は現在のメンバーと記録から取得時に計算する。記録の変更ではトランザクション内で入力検証と再計算を行い、成功した場合に部屋を保存する。記録追加時は操作 UUID とレスポンスも同じトランザクションで保存する。

Web は部屋の履歴とトークンを `walican-rooms-v1`、ライト・ダークの設定を `walican-preferences`、保存結果が未確認の記録を `walican-pending-record-v1:<部屋ID>:<操作UUID>` という localStorage のキーで管理する。

API の入力やレスポンスを変更するときは Rust 側の型と OpenAPI、Web 側の型・クライアント、関連する検証とテストを一緒に確認する。DB スキーマの変更は SQLite と MariaDB の両方のマイグレーションを確認する。
