# おみくじ

スマホを振って (またはタップで) 引く、 静的配信のおみくじ Web アプリ。 ログイン・DB・実行時 AI なし。

```bash
npm install
npm run dev          # 開発
npm run build        # out/ に静的書き出し
npm start            # out/ を確認 (npx serve)
npm run fonts        # UI 文言やデータを変えたらフォントのサブセットを作り直す
npm run typecheck && npm test
npm run build && npm run test:e2e   # Playwright (out/ を配信して実行)
npm run build && node scripts/serve.mjs & npm run size   # 転送量 / LCP / CLS 計測
```

- 公開 URL は環境変数 `NEXT_PUBLIC_SITE_URL` (共有文と保存画像に入る)。 未設定時は開いている URL。
- 文言はすべて `lib/strings.ts`。 変更後は `npm run fonts` を実行 (テストが収録漏れを検出します)。
- 振る判定の実機確認は [docs/SHAKE_QA.md](docs/SHAKE_QA.md)。

## 構成

| パス | 役割 |
|---|---|
| `data/*.json` | 同梱データ (運勢・五句・伝統 15 項目・オリジナル 8 項目・守護動物・ミッション/称号) |
| `lib/draw.ts` / `lib/random.ts` | 抽選 (`crypto.getRandomValues` + 棄却法で偏りなし、 結果は凍結) |
| `lib/shake.ts` / `lib/useShake.ts` | シェイク判定 (重力除去・ヒステリシス・デバウンス・3 秒内 3 回) |
| `lib/renderImage.ts` | 結果モデルから Canvas で縦長 PNG (780px 幅) を描く |
| `lib/share.ts` | Web Share (画像付き) / 非対応時はダウンロード + リンクコピー |
| `scripts/subset_fonts.py` | Google Fonts 公式リポジトリの OFL フォントを WOFF2 にサブセット化 |

フォント: Mochiy Pop One / Yomogi (SIL Open Font License 1.1、 `public/licenses/`)。
