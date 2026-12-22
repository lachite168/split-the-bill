# API 利用ガイド

公式 Web 画面と独自クライアントは同じ API を使用する。エンドポイントの一覧は [README](../README.md#api)、各リクエスト・レスポンスの型は稼働中の Swagger UI と OpenAPI JSON で確認できる。

| 環境        | API ベース URL              | Swagger UI                                      |
| ----------- | --------------------------- | ----------------------------------------------- |
| 開発        | `http://localhost:5173/api` | [Swagger UI](http://localhost:5173/swagger-ui/) |
| Compose     | `http://localhost:8080/api` | [Swagger UI](http://localhost:8080/swagger-ui/) |
| NeoShowcase | `https://stb.trap.show/api` | [Swagger UI](https://stb.trap.show/swagger-ui/) |

OpenAPI JSON は各ベース URL の `/openapi.json` から取得する。Axum に直接アクセスする場合のベース URL は `http://127.0.0.1:3000` になる。

## 部屋単位の認証

`POST /rooms`（作成）と `POST /rooms/{room_id}/join`（入室）は、部屋概要 `room`、Bearer トークン `token`、有効期限 `expires_at` を返す。以降は対象の部屋のトークンを `Authorization: Bearer <token>` に指定する。

- 部屋IDは大文字・小文字を区別しない。API から返る正規化済みの `room.id` を利用できる。
- トークンは発行から30日間有効で、有効な間に `POST /rooms/{room_id}/session/renew` を呼ぶと期限を延長できる。読み取り API の呼び出しでは期限は延長されない。
- パスワードを変更しても発行済みの有効なトークンは利用できる。期限切れの場合は現在のパスワードで入室し直す。
- トークンを持つ利用者は対象の部屋を閲覧・編集できるため、パスワードと同様に取り扱う。

### 入室試行とパスワード処理の制限

入室試行は API プロセスごとに1分間で1部屋あたり30回、接続元 IP あたり120回、全体で4,096回までです。パスワードのハッシュ化と照合は合計4件まで同時に実行します。制限に達した場合は `429` と、再試行までの秒数を示す `Retry-After` を返します。API は接続元 IP に直接の接続相手を使うため、リバースプロキシ配下では同じプロキシを経由する利用者が IP 単位の枠を共有します。Compose の nginx では入室試行に利用者の接続元別の制限も適用します。

## 利用例

開発サーバーを起動した状態で、Bash または zsh から実行する。以下では `curl`、`jq`、`uuidgen` を使う。UUID はクライアントで操作ごとに生成する。

### 1. 部屋の作成とメンバーIDの取得

```bash
BASE=http://localhost:5173/api
SESSION=$(curl -fsS -X POST "$BASE/rooms" \
  -H 'Content-Type: application/json' \
  -d '{"name":"旅行","password":"Demo_2026","members":["太郎","花子"]}')
ROOM_ID=$(jq -r '.room.id' <<< "$SESSION")
TOKEN=$(jq -r '.token' <<< "$SESSION")

ROOM_URL="$BASE/rooms/$ROOM_ID"
VIEW=$(curl -fsS "$ROOM_URL" -H "Authorization: Bearer $TOKEN")
TARO=$(jq -r '.members[0].id' <<< "$VIEW")
HANAKO=$(jq -r '.members[1].id' <<< "$VIEW")
```

部屋IDを指定しない場合は API が生成する。既存の部屋に入室する場合は `POST /rooms/{room_id}/join` に `{"password":"Demo_2026"}` を送る。金銭記録の入力には名前ではなく `members[].id` を使う。

### 2. 太郎が1,001円を立て替え、2人で均等に負担する

```bash
OPERATION=$(uuidgen)
EXPENSE=$(jq -n --arg taro "$TARO" --arg hanako "$HANAKO" '{
  kind: "expense",
  title: "昼食",
  payer_id: $taro,
  amount: 1001,
  allocation: {
    mode: "equal",
    shares: [{member_id: $taro}, {member_id: $hanako}]
  }
}')

curl -fsS -X POST "$ROOM_URL/records" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $OPERATION" \
  -d "$EXPENSE" | jq
```

支出の登録が成功すると `201 Created` と `record`、`warnings` を返す。結果が不明な場合は同じ `OPERATION` と `EXPENSE` で再送する。

### 3. 残高と精算案を見る

```bash
curl -fsS "$ROOM_URL" \
  -H "Authorization: Bearer $TOKEN" | jq '.ledger'
```

残高は `whole + numerator / denominator` で表す。分母は正の整数で、端数は約分済み。正の残高が受け取り、負の残高が支払いを表す。例では太郎が正の500と1/2円、花子が負の500と1/2円になる。精算案は整数円なので、花子から太郎への500円が提示される。

### 4. 精算を記録する

実際に送金した後、以下のように精算記録を追加する。

```bash
SETTLEMENT_OPERATION=$(uuidgen)
SETTLEMENT=$(jq -n --arg from "$HANAKO" --arg to "$TARO" '{
  kind: "settlement",
  from_id: $from,
  to_id: $to,
  amount: 500,
  method: "cash"
}')

curl -fsS -X POST "$ROOM_URL/records" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: $SETTLEMENT_OPERATION" \
  -d "$SETTLEMENT" | jq

curl -fsS "$ROOM_URL" \
  -H "Authorization: Bearer $TOKEN" | jq '.ledger.status'
```

全員の残高の絶対値が1円未満になり、状態が `complete` となる。残った端数は次回の計算でも使われる。精算も再送する場合は、最初に送った操作 UUID を使う。

## 金銭記録の型

各記録は `kind` で種類を指定する。金額は整数円で、メモ `memo` は省略可能。

| `kind`       | 入力                                                             |
| ------------ | ---------------------------------------------------------------- |
| `expense`    | `title`、`payer_id`、`amount`、`allocation`                      |
| `refund`     | `recipient_id`、`amount`、`allocation`、任意の `expense_id`      |
| `settlement` | `from_id`、`to_id`、`amount`、任意の `method` と `method_detail` |

`allocation` には `mode` と `shares`（配分対象の配列）を指定する。全方式で、対象には部屋内の異なるメンバーIDを1人以上指定する。

| `mode`  | 各 `shares` 要素の `value`                        |
| ------- | ------------------------------------------------- |
| `equal` | 省略または null                                   |
| `fixed` | 0以上の整数円。全員の合計は記録の金額と一致させる |
| `ratio` | 1〜10,000の整数の重み                             |

精算の `method` は `cash`、`paypay`、`bank_transfer`、`other` のいずれか。`method_detail` を指定できるのは `other` の場合。支出・返金の金額は1〜999,999,999円、精算は1〜9,007,199,254,740,991円。

記録はサーバーで `id` と `created_at` が付与される。編集は `PUT /rooms/{room_id}/records/{entity_id}` に記録の入力全体を送る。削除は同じパスへの `DELETE` で、成功時は `204 No Content` を返す。

## 再送とエラー

`POST /rooms/{room_id}/records` は `Idempotency-Key` ヘッダーに操作ごとの UUID を要求する。部屋内で同じキーと入力が再送された場合、初回の保存済みレスポンスを `200 OK` で返す。既に保存した記録がその後に編集・削除された場合でも、再送の結果は初回のレスポンスになる。現在の状態は部屋の取得 API で確認する。

同じキーで入力を変更すると `409 Conflict` を返す。別の記録を作るときは新しいキーを生成する。

Web 画面は結果が未確認の入力と操作キーをブラウザに一時保存する。ダイアログを閉じたりページを再読み込みしたりした後も、部屋の「保存結果を確認」から同じ操作を再送できる。

API のエラーは通常、`code` と `message` を含む JSON で返る。

| HTTP ステータス | `code`              | 内容                                                           |
| --------------- | ------------------- | -------------------------------------------------------------- |
| 400             | `validation_error`  | 入力の形式・値が不正                                           |
| 401             | `unauthorized`      | パスワード・部屋トークンが不正または期限切れ                   |
| 404             | `not_found`         | 操作対象の記録・メンバーなどが存在しない                       |
| 409             | `conflict`          | 部屋IDや名前の重複、使用中のメンバー削除、操作キーの再利用など |
| 409             | `room_archived`     | アーカイブ中の部屋への変更                                     |
| 422             | `overflow`          | 計算結果が許容範囲を超え、保存が取り消された                   |
| 429             | `too_many_requests` | 入室試行またはパスワード処理の制限                             |
| 500             | `internal_error`    | サーバー内部エラー                                             |

429 の場合は `Retry-After` ヘッダーの秒数を待つ。通信エラーやサーバーエラーで記録作成の成否を確認できなかった場合は、操作キーと入力を保持し、再試行する。401 を受けた場合は再入室してから同じキーで確認できる。

なお、開発中の API であり、安定版としての互換性保証は未定義。
