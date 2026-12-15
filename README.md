# terraform-diff-viewer

Terraformのplanを、操作別の集計からリソースごとの変更前後へドリルダウンして確認するビューワです。入力は `terraform show -json` の出力です（Terraformのテキスト形式の出力は入力できません）。

## CLI

Node.js 18以降が必要です。ソースから利用する場合:

```sh
npm ci
npm run build
terraform plan -out=tfplan
terraform show -json tfplan | node src/cli.js --format interactive -o plan.html
terraform show -json tfplan | node src/cli.js --format static -o plan-fragment.html
```

`interactive`（既定）は検索・操作別フィルタを備えた、外部ファイル不要のHTMLを生成します。`static` はMarkdownに貼り付けられるHTML断片を生成します（表示や折りたたみの可否はMarkdownレンダラに依存します）。標準入力の代わりにJSONファイルを末尾に指定できます。`-o` を省略すると標準出力に書き出します。

apply後の内容を確認する場合も、保存済みのプランファイルから `terraform show -json tfplan` を使用してください。プランは適用前の予定であり、実際の適用結果そのものではありません。

## React

```js
import React from "react";
import { TerraformDiffViewer } from "terraform-diff-viewer";

// plan は terraform show -json のパース済みオブジェクト
const view = React.createElement(TerraformDiffViewer, { plan });
```

`interactive={false}` で検索・フィルタを省略できます。Node.jsでは `terraform-diff-viewer/html` の `renderStaticHtml(plan)`、`renderInteractiveHtml(plan)` も利用できます。後者はビルド済みのブラウザ用バンドルを必要とします。

## 差分の例とデモ

たとえば、EC2インスタンスのサイズ変更は次のように表示されます。

```diff
aws_instance.web
  instance_type:
-   "t3.micro"
+   "t3.small"
```

このほか、サンプルプランには作成、削除、インポート、リムーブ、読み取りも含まれます。実際に生成した各出力を `demo/` に用意しました。

- [GitHub Pagesのデモ一覧](https://7474.github.io/terraform-diff-viewer/)
- [静的HTML断片](demo/static.html) — Markdownに貼り付ける出力
- [単一HTML](demo/interactive.html) — 検索・操作フィルタ付き。ダウンロードしてブラウザで開けます
- [Reactコンポーネントの表示例](demo/react.html) — Reactのサーバーレンダリング出力
- [Reactでの利用例](demo/react-example.jsx)
- [入力サンプルプラン](demo/terraform-plan.json)

デモを再生成するには、リポジトリのルートで次を実行します。

```sh
npm ci
npm run build
npm run demo
```

GitHub Pagesは `main` へのpush時に `demo/` を自動デプロイします。初回はリポジトリ設定の **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にしてください。

## 集計と機密情報

作成、変更、削除、インポート、リムーブ（Terraformの `forget`）、置換、読み取りをリソース単位で集計します。置換は作成・削除と置換のそれぞれに、インポートを伴う変更はインポートとその操作のそれぞれに計上されます。変更のないリソースはインポートを除き表示しません。

Terraformの `before_sensitive` / `after_sensitive` でマークされた値は、生成HTMLや表示に含めず `(sensitive value)` と表示します。`after_unknown` の値は `(known after apply)` と表示します。ただしTerraformが機密とマークしない値はそのまま表示されるため、HTMLを共有する前に必ず内容を確認してください。JSONプランやプランファイル自体にも機密情報が含まれる可能性があります。
