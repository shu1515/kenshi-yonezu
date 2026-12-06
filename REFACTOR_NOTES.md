# 運用メモ（リファクタ後の構成）

2026-12-07 のリファクタで、単一HTML手書き運用から「ソース分割＋ビルドで単一HTML生成」に移行した。
ルール本体は `~/CODING_RULES.md`（リポジトリ外、ユーザーのコーディングルール）。

## 構成

- `src/template.html` — HTML構造。`<style>` 内と `<script>` 内はプレースホルダ（`/*__CSS__*/` / `/*__DATA__*/` / `/*__MAIN__*/`）
- `src/css/` — base / player / views / effects / gacha / quiz / collection（結合順は build.mjs の CSS_FILES が正。CSSカスケード順序を変えないこと）
- `src/data/songs.js` — SONGS / FEATURED / RELEASE_DATE / ALBUM_NOTE / DETAILS（データはここだけ）
- `src/js/` — storage（永続データ集約）/ core / views / player / dj / ui / gacha / quiz / main（init）。結合順は build.mjs の JS_FILES が正
- `build.mjs` — 依存なしのNodeスクリプト。`node build.mjs` で `index.html` を生成
- `index.html` — 生成物。GitHub Pages の配信物。**手で編集しない**

## 作業手順

1. `src/` 以下を編集する（機能追加・修正はモジュール単位で）
2. `node build.mjs` で `index.html` を再生成
3. `node scripts/smoke.mjs` でスモークテスト（ビルド再現性・構文・119曲・主要要素・storage集約チェック）
4. 項目単位で1コミットずつプッシュする（メッセージに `by Muse` を含める）
5. Pages が新版を配信していることをバイトサイズ／マーカーで確認する

## 注意

- 永続データ（localStorage / sessionStorage）は `src/js/storage.js` 経由でのみ読み書きする。キーと保存形式（`ky-*-v1`）は互換維持が前提で、形式を変えるときは移行処理を書く
- 整形は `.prettierrc.json`、静的検査は `eslint.config.js`（`npx eslint src build.mjs scripts`、要ネット接続・未導入時は設定のみ）
- 状態の単一 state 化は未実施（既存のグローバル＋一部 state オブジェクトのまま）。触る場合は振る舞いを変えない範囲で段階的に
