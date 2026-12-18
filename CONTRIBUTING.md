# 開発とリリース

terraform-diff-viewer の開発者・メンテナ向けの情報です。使い方は [README.md](README.md) を参照してください。

## 開発

ソースはTypeScriptで、`npm run build` で `dist/` にJavaScriptと型定義を出力します。テストとデモのスクリプトは、Node.jsの型除去（[Type stripping](https://nodejs.org/api/typescript.html#type-stripping)）で `.ts` をそのまま実行するため、Node.js 22.18以降が必要です。

```sh
npm ci
npm test
```

- `npm run typecheck` — 型検査（`tsc`）
- `npm run build` — `dist/` へのビルド
- `npm test` — 型検査、ビルド、テスト
- `npm run demo` — デモの再生成
- `npm run demo:gif` — READMEのGIFアニメ（`demo/demo.gif`）の再生成。[Playwright](https://playwright.dev/docs/intro)（Chromium）とffmpegが別途必要

ビルドしたCLIは `npx terraform-diff-viewer` の代わりに `node dist/cli.js` で実行できます。

### テストデータ

`test/fixtures/` は実際のTerraformの出力です。内容と作り方は [test/fixtures/README.md](test/fixtures/README.md) にあります。

### デモ

`demo/` の出力はコミットしています。ソースを変えたら再生成してコミットしてください。CIは、再生成した結果とコミット済みの `demo/` に差分がないことを確認します。

```sh
npm ci
npm run build
npm run demo
```

- [demo/sample-plan.ts](demo/sample-plan.ts) — サンプルプラン（`demo/terraform-plan.json`）を生成する
- [demo/sample-apply.ts](demo/sample-apply.ts) — サンプルapplyログ（`demo/terraform-apply.jsonl`）を生成する
- [demo/generate.ts](demo/generate.ts) — 各形式の出力を生成する

## CIとGitHub Pages

- [.github/workflows/ci.yml](.github/workflows/ci.yml) — Pull Requestと `main` へのpushで、サポート中のNode.js LTSすべてでテストする
- [.github/workflows/pages.yml](.github/workflows/pages.yml) — `main` へのpush時に `demo/` をGitHub Pagesへデプロイする
  - 初回はリポジトリ設定の **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にする
- 使うアクションは [.github/workflows/actions.lock](.github/workflows/actions.lock) で固定している。ワークフローを変えたら `gh actions-lock` で更新する（[Workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles)）

## リリース

`v<package.jsonのversion>` のタグでGitHubのリリースを公開すると、[.github/workflows/publish.yml](.github/workflows/publish.yml) がテストの後にnpmへ公開します。npmへの認証は[trusted publishing](https://docs.npmjs.com/trusted-publishers)（OIDC）で、npmのトークンは保存しません。この方法で公開した版にはprovenance（どのワークフローでビルドしたかの証明）が自動で付きます。

- リリース手順
  - `npm version <major|minor|patch>` でversionを上げてpushする
  - そのタグ（例: `v1.0.1`）でGitHubのリリースを作成・公開する
- 初回の設定
  - trusted publishingはnpmに存在するパッケージにしか設定できないため、最初の版はメンテナが手元で公開する（`npm login` の後に `npm publish`）。この版にはprovenanceが付かない
  - npmjs.comのパッケージ設定の **Trusted Publisher** でGitHub Actionsを選び、Organization or user `7474`、Repository `terraform-diff-viewer`、Workflow filename `publish.yml`、Environment `npm` を登録する
  - 公開はGitHub Actionsの `npm` 環境で動くため、リポジトリ設定の **Environments** で承認者などの保護ルールを付けられる
