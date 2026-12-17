# terraform-diff-viewer

Terraformのplanとapply結果を、集計からリソースごとの変更前後へドリルダウンして確認するビューワです。入力は `terraform show -json` の出力（JSONプラン）か、`terraform plan` / `terraform show` のテキスト出力です。

**デモ: <https://7474.github.io/terraform-diff-viewer/>**（plan・apply結果の各出力形式）

**npm: [terraform-diff-viewer](https://www.npmjs.com/package/terraform-diff-viewer)**（`npx terraform-diff-viewer` で実行、`npm install terraform-diff-viewer` で導入）

![単一HTML（interactive）の操作: 操作別フィルタ、アドレス検索、リソースの展開、全属性の表示、一括展開](demo/demo.gif)

[単一HTMLのデモ](https://7474.github.io/terraform-diff-viewer/interactive.html)での操作です。

## CLI

サポート期間中のNode.js LTS（現在は22・24・26）に対応しています。[npm](https://www.npmjs.com/package/terraform-diff-viewer)から `npx` でインストールせずに実行できます。

```sh
terraform plan -out=tfplan
terraform show -json tfplan | npx terraform-diff-viewer --format interactive -o plan.html
terraform show -json tfplan | npx terraform-diff-viewer --format markdown -o plan.md
terraform show -json tfplan | npx terraform-diff-viewer --format markdown-html -o plan.md
terraform show -json tfplan | npx terraform-diff-viewer --format static -o plan-fragment.html
terraform plan -no-color | npx terraform-diff-viewer --format markdown -o plan.md
```

プロジェクトに追加する場合は `npm install --save-dev terraform-diff-viewer` です。ソースから利用する場合は `npm ci && npm run build` の後、`npx terraform-diff-viewer` の代わりに `node dist/cli.js` を使います。

`npx` は実行のたびにその時点の版を取得します。CIなど認証情報のある環境では、lockfileで版を固定してください（[ビューワを認証情報から切り離す](#ビューワを認証情報から切り離す)）。

| 形式 | 用途 |
|---|---|
| `interactive`（既定） | 外部ファイル不要の単一HTML。アドレス検索、操作別フィルタ、全属性の表示切り替え、一括展開/折りたたみ |
| `markdown` | Pull RequestのコメントなどGitHub Flavored Markdown向け。リソースごとの `<details>` と `diff` コードブロック |
| `markdown-html` | `markdown` と同じ用途で、差分を `diff` コードブロックではなくHTMLの表（属性のパス、変更前、変更後）で示す。GitHubがMarkdown中で許可するHTML要素だけを使う |
| `static` | 他のHTMLに埋め込むためのHTML断片（`<style>` を含み、スクリプトは含まない） |

標準入力の代わりにファイルを末尾に指定できます。JSONかテキストかは内容から判定します。

### テキスト出力の入力

CIのログに残った `terraform plan` の出力など、JSONプランが手元にない場合に使います。

- 対応する出力
  - `terraform plan` と `terraform show <planfile>` の出力
  - 色付き（ANSIエスケープ）の出力とCRLF改行
- JSONプランとの違い
  - Terraformが `# (N unchanged attributes hidden)` などで省略した値は復元できないため、件数のみ表示します
  - 機密値はテキストに含まれないため、`(sensitive value)` としてだけ表示します
  - 値はTerraformが表示した形のまま扱います（たとえば型の違いは区別できません）
  - 出力の先頭に、テキストから変換したことを示す注記を表示します
- 確実な内容が必要な場合はJSONプランを使ってください
`-o` を省略すると標準出力に書き出します。

### apply結果の入力

`terraform apply` の出力を渡すと、プランではなくapplyの結果を表示します。

```sh
terraform show -json tfplan > plan.json
terraform apply -json tfplan > apply.jsonl
npx terraform-diff-viewer --plan plan.json -o apply.html apply.jsonl
```

- 対応する出力
  - `terraform apply -json` のログ（[machine-readable UI](https://developer.hashicorp.com/terraform/internals/machine-readable-ui)、1行1JSON）
  - `terraform apply` のテキスト出力（色付き・CRLF改行にも対応）
- 表示内容
  - 全体の結果（`Apply complete! ...`、失敗、ログの途中終了）
  - リソースごとの結果: 完了・失敗・未完了・未実行と所要時間、ID
  - エラー（`Error:` の要約、対象リソース、設定ファイルの位置、詳細）とプロビジョナーの出力
  - 適用後のoutputの値
  - 失敗・未実行のリソースは冒頭に一覧し、失敗したリソースだけ初期状態で展開
- 属性の差分の出どころ
  - `--plan` で渡したプラン（JSONまたはテキスト）
  - プランを表示する `terraform apply`（`-auto-approve` など）のテキスト出力では、そこに含まれるプラン
  - `terraform apply -json` のログだけの場合、各リソースの操作（作成・変更など）のみで属性値は表示しません
  - 保存済みプランを適用したテキスト出力だけの場合、開始されなかったリソースは表示できません
- `moved` やインポートなど状態だけを変える操作はログに進捗が出ないため、applyが成功した場合のみ「Applied」とします

## GitHub Actionsでの利用例

[examples/github-actions/terraform.yml](examples/github-actions/terraform.yml) は、Pull Requestでplanし、mainへのマージ後にapplyするワークフローの例です。plan・apply結果をジョブサマリにMarkdownで埋め込み、単一HTMLをアーティファクトとして添付します。applyするのは、マージしたPull Requestでレビューしたplanと同じ変更の場合だけです。

```mermaid
flowchart LR
  PR[Pull Request] --> P1[plan<br>読み取りロール]
  P1 --> R1[render-plan<br>認証情報なし]
  P1 --> ST1[status<br>コミットステータスに件数]
  R1 --> S1[サマリ: plan<br>アーティファクト: plan.html]
  M[mainへのマージ] --> L{{ロック<br>concurrency: terraform-main}}
  L --> P2[plan<br>読み取りロール]
  P2 --> R2[render-plan]
  P2 --> V{{review<br>PRのplanと指紋を照合}}
  V -->|一致| A{{承認<br>environment: production}}
  A --> AP[保存したplanをapply<br>書き込みロール]
  AP --> R3[render-apply<br>認証情報なし]
  R3 --> S2[サマリ: apply結果<br>アーティファクト: apply.html]
```

- Pull Request
  - `terraform plan` の結果をジョブサマリに表示し、`plan.html` を添付する
  - planの件数をコミットステータス（`terraform plan / <dir>`）に出す（下記）
  - 同じPRへの新しいpushで古いplanはキャンセルする
- mainへのマージ
  - ロック: `concurrency` でplanからapplyまでを1本ずつ実行する。後のマージは前の実行の完了（apply・失敗・却下）を待つ
    - GitHubは同じグループで待機中の実行を1つしか持たない（[Deploying with GitHub Actions](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/control-deployments)）。マージが重なると最新のものだけが残るが、最新のmainからplanする
  - 照合: マージ元のPRのplanと指紋が一致したときだけapplyに進む（下記）
  - 承認: applyジョブは `production` 環境で動く。Required reviewersを使える場合は承認を待つ（[Managing environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)）。30日承認されないと失敗する
  - applyはplanジョブで保存したプランファイルをそのまま適用する。plan後にstateが変わっていればTerraformが拒否する（"Saved plan is stale"）
  - apply結果は失敗しても表示し、`apply.html` を添付する
  - 変更がなければ（`-detailed-exitcode` が0）照合もapplyもしない
- 手動実行（`workflow_dispatch`）
  - 指紋を入力しなければplanだけ行う（ドリフトの確認にも使える）
  - 指紋を入力すると、そのrunのplanの指紋と一致したときだけapplyする
- 使う前に設定するもの
  - リポジトリ設定の **Environments** に `production` を作る
    - Deployment branches and tags を Selected branches の `main` に限定する
    - Required reviewers を設定する（使える場合。必要なら Prevent self-review も）
  - クラウドのロール2つ（下記）、`TF_DIR` と `paths`、デフォルトブランチ名、Terraformのバージョン
  - [examples/github-actions/tools](examples/github-actions/tools) を `.github/terraform-tools/` に置く
    - ビューワのバージョンを固定する `package.json` と `package-lock.json`
    - 指紋・変更一覧・件数を作るjqのスクリプト（`fingerprint.jq`、`changes.jq`、`counts.jq`）
  - ブランチ保護で "Require branches to be up to date before merging" を使う場合は、[examples/github-actions/terraform-fmt.yml](examples/github-actions/terraform-fmt.yml) も置いて必須チェックにする（下記）

- 注意
  - HTMLは `actions/upload-artifact` の `archive: false` でzipにせずそのまま添付する（v7以降。アーティファクト名はファイル名になり、1ファイルのみ）
  - プランファイルとJSONプランには機密値が平文で含まれ、アーティファクトはリポジトリを読める人なら誰でもダウンロードできる。例では保持期間を1日にしている
  - ジョブサマリは1ステップあたり1MiBまで（[Workflow commands](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary)）。超えるとサマリは表示されないが、HTMLのアーティファクトは残る
  - フォークからのPull RequestにはOIDCトークンやシークレットが渡らないため、planは失敗する
  - `hashicorp/setup-terraform` は `terraform_wrapper: false` にして、Terraformの出力をそのままファイルに書く

### プライベートリポジトリとRequired reviewers

プライベートリポジトリでは、GitHubのプランによってEnvironmentsの機能が制限されます（[Deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)）。

| プラン（プライベートリポジトリ） | Deployment branches | Required reviewers |
|---|---|---|
| Free | 使えない（Environment自体を作れない） | 使えない |
| Pro・Team | 使える | 使えない |
| Enterprise | 制限の記載なし | 制限の記載なし |

- ドキュメントの記載: "If you are on a GitHub Free, GitHub Pro, or GitHub Team plan, required reviewers are only available for public repositories."
- FreeでEnvironmentを作れないこと、TeamでRequired reviewersが表示されないことは、実際の画面でも確認した
- Required reviewersがないと、applyジョブは承認を待たずに進む。マージがapplyの承認になる
- この場合も、下記の指紋の照合で「レビューしたplanと同じ変更」だけをapplyする
- Deployment branchesを `main` に限る設定はTeamでも使え、PRからapplyロールを使われるのを防ぐにはこれで足りる

### レビューしたplanとapplyするplanの照合

PRでレビューしたplanと、マージ後にmainでplanし直した結果は、次のことがあると食い違います。

- PRのplanの後に、ほかのPRがマージされた
- 実際のリソースが変わった（コンソールでの操作など）
- data sourceの結果が変わった

そこで、planの変更内容をハッシュにした「指紋」で、両者が同じ変更かを確かめます。

- 指紋の対象（[fingerprint.jq](examples/github-actions/tools/fingerprint.jq)）
  - 変更・移動・インポートのあるリソースの、変更前後の値を含む `change`
  - outputの変更
  - これらをアドレス順に並べ、`jq -S` で正規化して `sha256sum` する
- `plan` ジョブは指紋と「操作 アドレス」の一覧（[changes.jq](examples/github-actions/tools/changes.jq)）を `fingerprint` アーティファクトとして90日保存する。値は含まない
- `review` ジョブ（mainへのpushのみ。権限は `actions: read` と `pull-requests: read`）
  - `GET /repos/{owner}/{repo}/commits/{sha}/pulls` でマージ元のPRを特定する
  - そのPRの最終コミットで最後に成功したこのワークフローの実行を探し、`actions/download-artifact` の `run-id` で指紋を取得する
  - mainのplanの指紋と比べ、一致しなければ失敗してapplyしない。サマリに新しい指紋と変更一覧の差分を出す
- 食い違ったときは、mainのplanを確認したうえで、その指紋を入力して手動実行するとapplyできる
- Pull Requestを経ずにmainへ直接pushした変更は、照合するplanがないためapplyしない。手動実行で指紋を指定してapplyする
- mainのplanからapplyまでのずれは、保存したプランファイルを使うためTerraform自身が防ぐ

### PRのチェック一覧にplanの件数を出す

ジョブの説明（"Successful in 34s"）は変えられないため、`status` ジョブ（権限は `statuses: write` のみ）がコミットステータスを付けます。

- 名前は `terraform plan / <dir>`、説明は `Add 0 / Change 3 / Destroy 0 / Drift 3` のように出す。何もなければ `No changes`
- 数え方（[counts.jq](examples/github-actions/tools/counts.jq)）
  - Terraformの "Plan: ..." に合わせ、置換は追加と削除の両方に数える
  - ドリフトは、Terraformが表示するもの（設定が参照する属性に関わるもの。`relevant_attributes` で判定）だけを数える

### 必須チェックと "Require branches to be up to date"

- 例のワークフローは `paths` で絞っているため、planを必須のステータスチェックにすると、関係のないPRがマージできなくなる
- 一方、"Require branches to be up to date before merging" は必須のチェックが1つ以上ないと効かない
- どのPRでも動く `terraform fmt -check -recursive` だけのワークフロー（[terraform-fmt.yml](examples/github-actions/terraform-fmt.yml)）を必須にすると、PRは最新のmainの上でplanされてからマージされる。ほかのPRのマージによる指紋の食い違いを減らせる

### ルートモジュールが複数ある場合

- 例を再利用ワークフロー（`workflow_call`）にし、ディレクトリごとの呼び出し側ワークフローから呼ぶ（`paths` と `concurrency` のグループはディレクトリごとに分ける）
- アーティファクト名とファイル名にディレクトリを含める
  - `archive: false` ではファイル名がアーティファクト名になるので、`plan-<dir>.html` のようにする
  - `plan`、`fingerprint`、`apply-log` も `plan-<dir>` のように分ける
- 再利用ワークフローの中の `GITHUB_WORKFLOW_REF` は呼び出し側のワークフローを指す。`review` ジョブでPRの実行を探すときにそのまま使える
- 呼び出し側のジョブの `permissions` に、呼ばれる側が使う権限（`id-token: write`、`actions: read`、`pull-requests: read`、`statuses: write`）をすべて書く

### ビューワを認証情報から切り離す

ワークフローの中で実行するサードパーティのコードは、そのジョブの認証情報を使えます。この例ではterraform-diff-viewerを、クラウドの認証情報がないジョブだけで実行します。

- planとapplyのジョブはTerraformだけを実行し、JSONプランとapplyのログをアーティファクトに渡す
- `render-plan` と `render-apply` のジョブがビューワでMarkdownとHTMLを作る
  - 権限は `contents: read` のみで、`id-token` もシークレットも渡さない
  - リポジトリは `.github/terraform-tools/` だけを取得し、Gitの認証情報を残さない（`persist-credentials: false`）
- `npx` で実行時に取得せず、`package-lock.json` で固定した版を `npm ci --ignore-scripts` で入れる
  - lockfileのintegrityハッシュと一致しないものは入らない。インストールスクリプトも実行しない
  - `npm audit signatures` でレジストリの署名とprovenanceを検証する（[npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit)）
  - 0.1.0は手元から公開したためprovenanceがない。0.1.1以降はGitHub Actionsから公開するため付く
  - バージョンを上げるときは `npm install terraform-diff-viewer@<version>` でlockfileを更新してレビューする（Dependabotの対象にもできる）

### planとapplyのロールの分離

Pull Requestのジョブが書き込み権限のあるロールを引き受けられないよう、ロールを分け、クラウド側の信頼ポリシーをOIDCトークンの `sub` で絞ります（[OpenID Connect reference](https://docs.github.com/en/actions/reference/security/oidc)、[Configuring OpenID Connect in AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)）。

| ロール | 権限 | 引き受けられるジョブ | 信頼ポリシーの `sub` |
|---|---|---|---|
| `terraform-plan` | 読み取りとstateのロック | PRのplan、mainのplan | `repo:OWNER/REPO:pull_request`、`repo:OWNER/REPO:ref:refs/heads/main` |
| `terraform-apply` | リソースの変更 | `production` 環境のジョブのみ | `repo:OWNER/REPO:environment:production` |

- `environment` を指定したジョブの `sub` は、イベントやブランチによらず `environment:NAME` の形になる
  - そのため信頼ポリシーだけでは、PRがワークフローを書き換えて `environment: production` を指定するのを防げない
  - 環境の Deployment branches を `main` に限ると、PR（`GITHUB_REF` が `refs/pull/N/merge`）は環境のジョブを実行できない
- `id-token: write` は認証するジョブにだけ付け、ワークフロー全体は `contents: read` にする
- planロールにもstateのロックへの書き込みが要る
  - S3のネイティブロック（`use_lockfile`）では、`<key>.tflock` に対する `s3:PutObject` と `s3:DeleteObject`。読み取り権限（例: `ReadOnlyAccess`）にこの2つを足す
  - PRのplanを `-lock=false` で実行してロック権限も外す方法もあるが、apply中のstateを読む可能性がある
- 2026年7月15日以降に作られたリポジトリは、`sub` が `repo:OWNER@OWNER-ID/REPO@REPO-ID:...` の形になる（変更できないIDを含む形式）。信頼ポリシーはGitHubのドキュメントで確認した形式に合わせる

AWSの信頼ポリシーの例（`terraform-apply`）:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Federated": "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com" },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:OWNER/REPO:environment:production"
        }
      }
    }
  ]
}
```

`terraform-plan` は `sub` を `["repo:OWNER/REPO:pull_request", "repo:OWNER/REPO:ref:refs/heads/main"]` の配列にします。`StringLike` で `repo:OWNER/REPO:*` のように広く許可すると、PRからも引き受けられてしまいます。

## 表示内容

差分は `terraform plan` のテキスト出力と同じ記法で、属性単位に表示します。

- 記号と色
  - `+` 作成（緑）、`-` 削除（赤）、`~` 変更（黄）、`-/+` `+/-` 置換、`<=` 読み取り、`.` 管理対象からの除外（forget）
  - 文字列の変更は、変わった部分だけを強調（例: `"t3.medium" -> "t3.large"` の `medium` と `large`）
- 省略
  - 変更のない属性・ブロックは `# (N unchanged attributes hidden)` に畳み、`id`・`name`・`tags` は文脈として常に表示
  - 削除されるリソースは `arn`・`id`・`name` だけを表示
  - 省略された属性は、`interactive` の「Show all attributes」で表示
- 値の種類ごとの表示
  - ネストしたブロック（`root_block_device` など）は `name { ... }` 形式
  - JSON文字列（IAMポリシー、ECSのコンテナ定義など）は `jsonencode(...)` として構造を比較
  - 複数行の文字列（スクリプトなど）は `<<-EOT` の行単位で比較し、変更箇所の前後2行を表示
  - セット・リストは要素の対応を取り、似た要素はその場の変更、それ以外は削除と追加として表示
- 理由と注記
  - `replace_paths` に含まれる属性に `# forces replacement` を表示
  - `action_reason`（tainted、countの範囲外、for_eachのキーなし、モジュールの削除など）を文章で表示
  - `moved` ブロックによるアドレス変更、`import` ブロックによるインポート
- 全体
  - `Plan: N to import, N to add, N to change, N to destroy.` の要約と、削除・置換されるリソースの一覧
  - リソースは既定で折りたたみ、見出しに操作・アドレス・変更される属性名（置換の原因は赤）を表示
  - 出力値の変更（`output_changes`）と、Terraform外で行われた変更（`resource_drift`）
    - Terraform外での変更は、`terraform plan` と同じく、planが依存する属性（`relevant_attributes`）の変更だけを表示
    - `relevant_attributes` のない古いプラン（JSON形式1.0以前）と、refresh-onlyのプランでは全件を表示

## React

```sh
npm install terraform-diff-viewer react react-dom
```

```js
import React from "react";
import { TerraformDiffViewer } from "terraform-diff-viewer";

// plan は terraform show -json のパース済みオブジェクト
const view = React.createElement(TerraformDiffViewer, { plan });
// apply結果: apply は terraform apply -json またはテキストの出力（文字列）
const result = React.createElement(TerraformDiffViewer, { plan, apply });
```

`interactive={false}` で検索・フィルタを省略できます。スタイルはコンポーネントが `<style>` として出力し、すべて `.tfdv` 配下に限定しています。ダークモード（`prefers-color-scheme`）にも対応します。Node.jsでは `terraform-diff-viewer/html` の `renderStaticHtml(plan)`、`renderInteractiveHtml(plan)`、`renderMarkdown(plan)`、`renderMarkdownHtml(plan)` も利用できます。apply結果は第1引数にapplyの出力、第2引数に `{ plan }` を渡します。`renderInteractiveHtml` はビルド済みのブラウザ用バンドルを必要とします。

TypeScriptの型定義を同梱しています。`Plan`（`terraform show -json` の入力）、`PreparedData`（表示用に整形したデータ）などの型も `terraform-diff-viewer` からimportできます。

## 差分の例とデモ

たとえば、EC2インスタンスの変更は `markdown` 形式で次のように表示されます。

```diff
    # aws_instance.web will be updated in-place
! ~ resource "aws_instance" "web" {
        id            = "i-0a1b2c3d4e5f60718"
!     ~ instance_type = "t3.medium" -> "t3.large"
!     ~ tags          = {
+         + Backup = "daily"
            # (1 unchanged attribute hidden)
        }
!     ~ tags_all      = {
+         + Backup = "daily"
            # (4 unchanged attributes hidden)
        }
!     ~ metadata_options {
!         ~ http_tokens = "optional" -> "required"
            # (4 unchanged attributes hidden)
        }
!     ~ root_block_device {
!         ~ volume_size = 20 -> 40
            # (10 unchanged attributes hidden)
        }
        # (25 unchanged attributes hidden)
        # (5 unchanged blocks hidden)
    }
```

サンプルプランは、AWS上の本番Webサービス（hashicorp/aws v6、Terraform 1.17）を想定しています。

- 変更: EC2のインスタンスタイプ・IMDSv2・ボリュームサイズ、RDSのバージョンとパスワード（sensitive）、ECSサービスのタスク数、Lambdaのメモリと環境変数、IAMポリシー（JSON）、セキュリティグループのルール（セット）、CloudFront Functionのコード（複数行）
- 置換: ECSタスク定義のイメージ更新、`create_before_destroy` のターゲットグループ、taintedなEC2
- 作成: S3バケットと関連設定、`for_each` で追加するモジュール内のサブネット
- 削除: 設定から外したロググループ、`count` を減らしたEC2、削除したモジュール内のElastiCache
- その他: `import`、`moved`、`removed`（forget）、apply時に読み取るデータソース、出力値の変更、Terraform外での変更（drift）

`demo/` に生成済みの各出力があります。

- [GitHub Pagesのデモ一覧](https://7474.github.io/terraform-diff-viewer/)
- [単一HTML](demo/interactive.html) — 検索・操作フィルタ付き。ダウンロードしてブラウザで開けます
- Markdown — Pull Requestのコメント向け出力。GitHubでの表示を再現したページと、元のMarkdown
  - `diff` コードブロック版: [表示](https://7474.github.io/terraform-diff-viewer/markdown.html)、[Markdown](demo/plan.md)
  - HTMLの表版: [表示](https://7474.github.io/terraform-diff-viewer/markdown-html.html)、[Markdown](demo/plan-html.md)
- [静的HTML断片](demo/static.html) — 他のHTMLへの埋め込み向け出力
- [Reactコンポーネントの表示例](demo/react.html) — Reactのサーバーレンダリング出力
- [Reactでの利用例](demo/react-example.jsx)
- [入力サンプルプラン](demo/terraform-plan.json) — [demo/sample-plan.ts](demo/sample-plan.ts) で生成。ビューワが使わない `prior_state` と `configuration` は省略しています
- [apply結果の単一HTML](demo/apply.html)と[Markdown](demo/apply.md) — サンプルプランの適用中にS3バケット作成が失敗した例
- [入力サンプルapplyログ](demo/terraform-apply.jsonl) — `terraform apply -json` 形式。[demo/sample-apply.ts](demo/sample-apply.ts) で生成

デモを再生成するには、リポジトリのルートで次を実行します。

```sh
npm ci
npm run build
npm run demo
```

## 開発

ソースはTypeScriptで、`npm run build` で `dist/` にJavaScriptと型定義を出力します。テストとデモのスクリプトは、Node.jsの型除去（[Type stripping](https://nodejs.org/api/typescript.html#type-stripping)）で `.ts` をそのまま実行するため、Node.js 22.18以降が必要です。

- `npm run typecheck` — 型検査（`tsc`）
- `npm test` — 型検査、ビルド、テスト
- `npm run demo` — デモの再生成
- `npm run demo:gif` — READMEのGIFアニメ（`demo/demo.gif`）の再生成。[Playwright](https://playwright.dev/docs/intro)（Chromium）とffmpegが別途必要

GitHub Pagesは `main` へのpush時に `demo/` を自動デプロイします。初回はリポジトリ設定の **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にしてください。

## 集計と機密情報

作成、変更、削除、置換、インポート、移動（`moved`）、除外（Terraformの `forget`）、読み取りをリソース単位で集計します。置換は作成・削除と置換のそれぞれに、インポートや移動を伴う変更はそれぞれの操作に計上されます。変更のないリソースはインポートと移動を除き表示しません。

Terraformの `before_sensitive` / `after_sensitive` でマークされた値は、生成HTMLや表示に含めず `(sensitive value)` と表示します。`after_unknown` の値は `(known after apply)` と表示します。ただしTerraformが機密とマークしない値はそのまま表示されるため、HTMLを共有する前に必ず内容を確認してください。JSONプランやプランファイル自体にも機密情報が含まれる可能性があります。

## リリース

`v<package.jsonのversion>` のタグでGitHubのリリースを公開すると、[.github/workflows/publish.yml](.github/workflows/publish.yml) がテストの後にnpmへ公開します。npmへの認証は[trusted publishing](https://docs.npmjs.com/trusted-publishers)（OIDC）で、npmのトークンは保存しません。この方法で公開した版にはprovenance（どのワークフローでビルドしたかの証明）が自動で付きます。

- リリース手順
  - `npm version <major|minor|patch>` でversionを上げてpushする
  - そのタグ（例: `v1.0.1`）でGitHubのリリースを作成・公開する
- 初回の設定
  - trusted publishingはnpmに存在するパッケージにしか設定できないため、最初の版はメンテナが手元で公開する（`npm login` の後に `npm publish`）。この版にはprovenanceが付かない
  - npmjs.comのパッケージ設定の **Trusted Publisher** でGitHub Actionsを選び、Organization or user `7474`、Repository `terraform-diff-viewer`、Workflow filename `publish.yml`、Environment `npm` を登録する
  - 公開はGitHub Actionsの `npm` 環境で動くため、リポジトリ設定の **Environments** で承認者などの保護ルールを付けられる

