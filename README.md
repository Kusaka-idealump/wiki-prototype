# wiki-prototype（Notion風エディタ）

BlockNote を使った Notion 風記事エディタのフロントエンド試作です。  
バックエンド連携はこれから実装予定で、現状はローカル保存が中心です。

## セットアップ

```bash
npm install
npm run dev
```

起動後に開く: http://localhost:4000

## このリポジトリの内容
- BlockNote ベースのエディタ（ローカル自動保存）
- 記事一覧サイドバー（作成 / 選択 / 削除）
- Create / Update / Delete / Publish ボタン  
  （ログ出力 + 任意で API リクエスト送信）

## ローカル保存の仕様
記事は localStorage に保存されます。

キー:
- `wiki-prototype:articles:v1`
- `wiki-prototype:articles:current`

旧仕様（単一記事）からの移行も自動で行います:
- `wiki-prototype:article:v1`

## API シミュレーションと実リクエスト
ボタンを押すと **必ず console にリクエスト内容をログ出力**します。  
実際にバックエンドへ送信したい場合は、以下の環境変数を設定してください。

### 環境変数
`.env.local` を作成:
```
NEXT_PUBLIC_API_ENABLED=true
NEXT_PUBLIC_API_BASE_URL=https://your-api.example.com
```

### 想定 API コントラクト（概要）
- `POST /documents` 作成
- `PUT /documents/:id` 更新
- `DELETE /documents/:id` 削除
- `POST /documents/:id/publish` 公開

Payload:
```json
{
  "id": "uuid",
  "title": "Untitled",
  "content": [/* BlockNote JSON blocks */]
}
```

## バックエンド向け設計ドキュメント
- `docs/backend-report-ja.md`

## スクリプト
- `npm run dev`（ポート 4000）
- `npm run build`
- `npm run start`
