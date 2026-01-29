# バックエンド向け：BlockNote（Notion風エディタ）保存設計とAPIコントラクト案

バックエンドチーム向けに、フロント（BlockNote利用）と整合する保存方針・データモデル・APIコントラクトを共有します。実装は不要で、設計と入出力仕様の合意が目的です。

## 1. 前提 / 目的
- フロントは BlockNote（Notion風エディタ） を利用
- 本文（テキスト＋スタイル＋絵文字＋埋め込みブロック）を PostgreSQL に永続化したい
- 画像/動画はDBにバイナリ保存せず、S3等のオブジェクトストレージを前提にする  
  （音声・その他ファイルは今回は対象外。将来拡張できる形にする）

---

## 2. 基本方針（最重要）

BlockNoteのドキュメントは “そのままJSON” を JSONB として保存する。
- BlockNoteが返すドキュメント（ブロック配列）には  
  テキスト・スタイル・絵文字・画像/動画ブロック等の情報がすべて含まれる
- DB側で過度に正規化・変換すると壊れやすいので、丸ごと保存が安全で柔軟
- 一覧表示や検索のために、必要なら title / plain_text 等の補助カラムを持つ

---

## 3. データモデル（例）

### documents（記事本体）
- content に BlockNote JSON（ブロック配列）をそのまま JSONB 保存
- title はUIのタイトル入力を保存（未入力ならUntitledでもOK）

```sql
create table documents (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Untitled',
  content jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index documents_updated_at_idx on documents (updated_at desc);
```

将来的に author_id / version / visibility などの追加も可能

### assets（画像/動画メタデータ：推奨）
- DBに実体は置かず、URLまたは asset_id で参照
- 画像は width/height、動画は duration_sec を持てる

```sql
create table assets (
  id uuid primary key default gen_random_uuid(),
  type text not null,      -- "image" | "video"
  url text not null,       -- CDN or object storage URL
  mime_type text,
  width int,
  height int,
  duration_sec numeric,
  size_bytes bigint,
  created_at timestamptz not null default now()
);
```

---

## 4. スタイル付きテキスト / 絵文字の扱い
- スタイル（太字/斜体/下線/色など）はBlockNote JSON内に含まれるため、DB側で変換不要
- 絵文字は基本 Unicode文字として本文内に含まれるので追加処理不要
- 例: `"text": "こんにちは😊"`
- DBはUTF-8前提でOK

---

## 5. 画像 / 動画の扱い（BlockNote JSONとの連携）
- 実体：S3等に保存
- DB：assets にメタデータを保存
- 本文：documents.content 内の画像/動画ブロックに url / assetId 等を持たせて参照

例（イメージ）：

```json
{
  "type": "image",
  "props": {
    "url": "https://cdn.example.com/xxx.jpg",
    "assetId": "uuid-of-asset",
    "caption": "サンプル画像"
  }
}
```

重要な合意点
- 本文の正は BlockNote JSON
- メディアは「assetsに実体/メタ情報」「documents.contentで参照」という 二層構造

---

## 6. APIコントラクト（叩き台）

フロントが必要とする「保存/取得」の最小コントラクト案です。

### Document

取得
- GET /documents/:id
- Response（例）

```json
{
  "id": "uuid",
  "title": "Untitled",
  "content": [/* BlockNote blocks JSON */],
  "createdAt": "2026-01-29T00:00:00Z",
  "updatedAt": "2026-01-29T00:00:00Z"
}
```

作成
- POST /documents
- Request

```json
{
  "title": "My doc",
  "content": [/* BlockNote blocks JSON */]
}
```

更新（推奨：全文置き換え）
- PUT /documents/:id
- Request

```json
{
  "title": "Updated title",
  "content": [/* BlockNote blocks JSON */]
}
```

JSONの部分更新（PATCH）は複雑化しやすいので、まずは 全文置き換えで合意が楽です。

### Asset（画像/動画）

アップロードフロー（推奨：署名付きURL）
- POST /assets/presign
- Request: `{ "type": "image", "mimeType": "image/webp" }`
- Response: `{ "assetId": "...", "uploadUrl": "...", "publicUrl": "..." }`

登録（または presign で同時登録）
- POST /assets
- Request: `{ "type": "image", "url": "...", "width": 1200, "height": 630, ... }`
