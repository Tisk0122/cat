# 猫の体重記録 - Cat Weight Tracker

愛猫の体重を記録して、AI が変化をわかりやすく分析するアプリです。

- Next.js 16 / React 19 / Tailwind CSS 4 / shadcn/ui
- Firebase Auth（Google ログイン）+ Cloud Firestore
- Gemini API（AI 健康分析）

## セットアップ

### 1. 依存関係をインストール

```bash
npm install
```

### 2. 環境変数を設定

`.env.example` をコピーして `.env.local` を作り、値を入力します。

```bash
cp .env.example .env.local
```

| 変数名 | 必須 | 内容 |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` など `NEXT_PUBLIC_FIREBASE_*` | はい | Firebase コンソール > プロジェクトの設定 > マイアプリ の値 |
| `GEMINI_API_KEY` | はい | AI 分析で使う Gemini API キー（サーバー専用） |
| `GEMINI_MODEL` | いいえ | 既定は `gemini-2.5-flash` |
| `NEXT_PUBLIC_SITE_URL` | いいえ | OGP に使う公開 URL（既定は `http://localhost:3000`） |

`GEMINI_API_KEY` には `NEXT_PUBLIC_` を付けないでください。付けるとブラウザへ公開されます。

### 3. Firestore のルールとインデックスを反映

Firebase CLI で次を実行します。

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

Firebase コンソールから手動で反映する場合は `firestore.rules` と `firestore.indexes.json` をコピーします。

### 4. 開発サーバーを起動

```bash
npm run dev
```

## しくみ

- **猫**: `cats/{catId}`。`ownerId`、`collaboratorIds`、`shareToken`、最新体重 `lastWeight` を持ちます。
- **体重記録**: `weights/{weightId}`。`catId` と `date` を持ちます。
- **ユーザー**: `users/{uid}`。共同編集の招待でメールアドレス検索に使います。
- **共有リンク**: `shares/{token}` に、共有ページに出す公開情報（`catId`・猫の名前・品種・目標体重）だけを保存します。オーナーIDや共同編集者の情報は含めません。トークンは 128 ビットの乱数（16 進 32 文字）です。共有ページはログインなしで閲覧でき、`cats` ドキュメントは読みません。オーナーは共有の停止（ドキュメント削除）と再発行（旧トークン削除＋新トークン作成）ができます。猫の情報や目標体重を変えると共有ドキュメントも更新されます。
- **AI 分析**: `/api/analyze-weight` は Firebase の ID トークンを確認し、ユーザーごとに回数を制限します。

## スクリプト

```bash
npm run dev     # 開発サーバー
npm run build   # 本番ビルド
npm run lint    # ESLint
npm run test    # 単体テスト
npm run typecheck # 型チェック
```
