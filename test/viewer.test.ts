import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { prepare, preparePlan } from "../src/index.ts";
import { renderInteractiveHtml, renderMarkdown, renderMarkdownHtml, renderStaticHtml } from "../src/html.ts";
import { lineText, outputLines, resourceBodyLines, resourceLines } from "../src/lines.ts";
import type { Change, LineOptions, Plan, PreparedData, ResourceChange, ResourceEntry } from "../src/types.ts";

const resource = (address: string, actions: string[], extra: Change = {}): ResourceChange => ({
  address, type: "t", name: "n", change: { actions, before: null, after: {}, ...extra },
});
const body = (change: Change, options?: LineOptions) => resourceBodyLines(preparePlan({ resource_changes: [resource("t.n", ["update"], change)] })
  .resources[0]!.diff, options).map(lineText).join("\n");
// The resource of `data` at `address`; fails the test when it is missing.
const find = (data: PreparedData, address: string): ResourceEntry => {
  const entry = data.resources.find((r) => r.address === address);
  assert.ok(entry, `${address} is missing`);
  return entry;
};
const applyOf = (data: PreparedData) => {
  assert.ok(data.apply, "not an apply");
  return data.apply;
};
const realPlan = JSON.parse(readFileSync(new URL("./fixtures/terraform-data-plan.json", import.meta.url), "utf8"));
const samplePlan = JSON.parse(readFileSync(new URL("../demo/terraform-plan.json", import.meta.url), "utf8"));

test("counts changes, including imports, moves, removals and replacements", () => {
  const data = preparePlan({ resource_changes: [
    resource("create", ["create"]),
    resource("update", ["update"]),
    resource("delete", ["delete"]),
    resource("import", ["no-op"], { importing: { id: "id" } }),
    { ...resource("moved", ["no-op"]), previous_address: "old" },
    resource("remove", ["forget"]),
    resource("replacement", ["delete", "create"]),
    resource("unchanged", ["no-op"]),
    resource("read", ["read"]),
  ] });
  assert.deepEqual(data.counts, { create: 2, update: 1, delete: 2, replace: 1, import: 1, move: 1, forget: 1, read: 1 });
  assert.equal(data.resources.length, 8);
  assert.equal(find(data, "replacement").marker, "-/+");
  assert.throws(() => preparePlan({ resource_changes: {} } as unknown as Plan), /resource_changes/);
});

test("renders a real Terraform plan like terraform show", () => {
  const data = preparePlan(realPlan);
  const text = (address: string) => resourceLines(find(data, address)).map(lineText).join("\n");
  assert.equal(text("terraform_data.a"), [
    "  # terraform_data.a will be updated in-place",
    '  ~ resource "terraform_data" "a" {',
    '        id     = "b7fce51d-e5e9-71d7-8efc-fffcdb7e2c92"',
    "      ~ input  = {",
    '          ~ name = "a" -> "b"',
    "          ~ tags = {",
    '              ~ Env  = "dev" -> "prd"',
    '              + Team = "x"',
    "            }",
    "        }",
    "      ~ output = {",
    '          - name = "a"',
    "          - tags = {",
    '              - Env = "dev"',
    "            }",
    "        } -> (known after apply)",
    "    }",
  ].join("\n"));
  assert.match(text("terraform_data.b"), /-\/\+ resource "terraform_data" "b"/);
  assert.match(text("terraform_data.b"), /~ triggers_replace = "a" -> "b" # forces replacement/);
  assert.match(text("terraform_data.c2"), /terraform_data\.c has moved to terraform_data\.c2/);
  assert.match(text("terraform_data.d"), /will no longer be managed by Terraform, but will not be destroyed/);
  assert.doesNotMatch(text("terraform_data.d"), /-> null/);
  assert.equal(outputLines(data.outputs).map(lineText).at(-1), "  ~ s = (sensitive value)");
});

test("shows only changed attributes, with identifying ones as context", () => {
  const text = body({
    before: { id: "i-1", ami: "ami-1", instance_type: "t3.micro", monitoring: true, tags: { Name: "web" } },
    after: { id: "i-1", ami: "ami-1", instance_type: "t3.small", monitoring: true, tags: { Name: "web", Env: "prod" } },
  });
  assert.match(text, /^ {4}id {12}= "i-1"$/m);
  assert.match(text, /~ instance_type = "t3.micro" -> "t3.small"/);
  assert.match(text, /\+ Env  = "prod"/);
  assert.match(text, /# \(2 unchanged attributes hidden\)/);
  assert.doesNotMatch(text, /ami-1/);
  assert.match(body({ before: { a: 1, b: 2 }, after: { a: 1, b: 3 } }, { showUnchanged: true }), /a = 1/);
});

test("renders nested blocks, sets, JSON strings and multi-line strings readably", () => {
  const rule = (port: number, cidr: string) => ({ from_port: port, to_port: port, protocol: "tcp", cidr_blocks: [cidr] });
  const sg = body({
    before: { ingress: [rule(22, "203.0.113.0/24"), rule(443, "0.0.0.0/0")] },
    after: { ingress: [rule(443, "0.0.0.0/0"), rule(80, "0.0.0.0/0")] },
  });
  assert.match(sg, /- ingress \{\n.*- cidr_blocks/);
  assert.match(sg, /\+ ingress \{/);
  assert.match(sg, /# \(1 unchanged block hidden\)/);

  const policy = (actions: string[]) => JSON.stringify({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: actions }] });
  const json = body({ before: { policy: policy(["s3:GetObject"]) }, after: { policy: policy(["s3:GetObject", "s3:PutObject"]) } });
  assert.match(json, /~ policy = jsonencode\(/);
  assert.match(json, /\+ "s3:PutObject",/);

  const heredoc = body({ before: { code: "a\nb\nc\n" }, after: { code: "a\nB\nc\n" } });
  assert.match(heredoc, /~ code = <<-EOT\n\s+a\n\s+- b\n\s+\+ B\n\s+c/);

  const typeChange = body({ before: { r: JSON.stringify({ Resource: "x" }) }, after: { r: JSON.stringify({ Resource: ["x", "y"] }) } });
  assert.match(typeChange, /~ Resource = "x" -> \[\n\s+\+ "x",\n\s+\+ "y",/);
});

test("marks attributes that force replacement and summarizes destroyed resources", () => {
  const data = preparePlan({ resource_changes: [
    { ...resource("aws_instance.a", ["delete", "create"], {
      before: { ami: "ami-1", id: "i-1" }, after: { ami: "ami-2" }, after_unknown: { id: true },
      replace_paths: [["ami"]],
    }), action_reason: "replace_because_cannot_update" },
    { ...resource("aws_instance.b[2]", ["delete"], {
      before: { arn: "arn:b", id: "i-2", ami: "ami-1", ebs_block_device: [{ size: 1 }] }, after: null,
    }), index: 2, action_reason: "delete_because_count_index" },
  ] });
  const [replaced, deleted] = data.resources;
  assert.match(resourceBodyLines(replaced.diff).map(lineText).join("\n"), /~ ami = "ami-1" -> "ami-2" # forces replacement/);
  assert.deepEqual(deleted.notes, ["because index [2] is out of range for count"]);
  const compact = resourceBodyLines(deleted.diff).map(lineText).join("\n");
  assert.match(compact, /- id {2}= "i-2" -> null/);
  assert.match(compact, /# \(1 other attribute hidden\)\n.*# \(1 other block hidden\)/);
  assert.match(resourceBodyLines(deleted.diff, { showUnchanged: true }).map(lineText).join("\n"), /- ami\s+= "ami-1" -> null/);
});

test("masks sensitive values and includes nested unknown values", () => {
  const plan = { resource_changes: [resource("test", ["update"], {
    before: { secret: "before-secret", nested: [{ password: "array-secret" }] },
    before_sensitive: { secret: true, nested: [{ password: true }] },
    after: { secret: "after-secret", nested: [{ value: "visible" }] },
    after_sensitive: { secret: true },
    after_unknown: { nested: [{ id: true }], later: true },
  })] };
  for (const output of [renderStaticHtml(plan), renderInteractiveHtml(plan), renderMarkdown(plan), renderMarkdownHtml(plan),
    renderMarkdownHtml(samplePlan), renderMarkdownHtml(samplePlan, { showUnchanged: true }),
    renderMarkdown(plan, { showUnchanged: true }), renderStaticHtml(realPlan), renderMarkdown(samplePlan)]) {
    for (const secret of ["before-secret", "array-secret", "after-secret", "secret2", "not-shown", "shop_admin:new"]) {
      assert.ok(!output.includes(secret), secret);
    }
    assert.match(output, /sensitive value/);
  }
  assert.match(renderMarkdown(plan), /\+ later\s+= \(known after apply\)/);
  assert.match(renderMarkdown(plan), /\+ id\s+= \(known after apply\)/);
});

test("escapes untrusted addresses and values in all formats", () => {
  const attack = "</script><script>alert(1)</script>";
  const plan = { resource_changes: [resource(attack, ["create"], { after: { value: attack } })] };
  for (const html of [renderStaticHtml(plan), renderInteractiveHtml(plan)]) {
    assert.ok(!html.includes(attack));
    assert.match(html, /&lt;\/script&gt;/);
  }
  const markdown = renderMarkdown(plan);
  assert.ok(!markdown.includes(`<summary><code>+</code> ${attack}`));
  assert.match(markdown, /<code>&lt;\/script&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/code> will be created/);
});

test("supports system and forced themes in HTML renderers and the CLI", () => {
  const plan = { resource_changes: [] };
  const system = renderInteractiveHtml(plan);
  assert.match(system, /data-initial-theme="system"/);
  assert.doesNotMatch(system, /<section class="tfdv" data-theme=/);
  assert.match(system, /aria-label="Theme"/);

  for (const theme of ["light", "dark"] as const) {
    assert.match(renderStaticHtml(plan, { theme }), new RegExp(`data-theme="${theme}"`));
    assert.match(renderInteractiveHtml(plan, { theme }), new RegExp(`data-initial-theme="${theme}"`));
  }

  const output = execFileSync(process.execPath, ["src/cli.ts", "--format", "static", "--theme", "dark"], {
    input: JSON.stringify(plan), encoding: "utf8",
  });
  assert.match(output, /data-theme="dark"/);
  assert.throws(() => execFileSync(process.execPath, ["src/cli.ts", "--format", "markdown", "--theme", "dark"], {
    input: JSON.stringify(plan), encoding: "utf8", stdio: "pipe",
  }), (error: unknown) =>
    error instanceof Error && "stderr" in error && String(error.stderr).includes("--theme is only supported"));
});

test("Markdown output uses diff blocks that GitHub highlights", () => {
  const markdown = renderMarkdown(samplePlan);
  assert.match(markdown, /\*\*Plan: 1 to import, 8 to add, 7 to change, 6 to destroy, 1 to forget\.\*\*/);
  assert.match(markdown, /> \[!WARNING\]\n> \*\*6 resources will be destroyed or replaced\*\*/);
  assert.match(markdown, /```diff\n {3}# aws_instance\.web will be updated in-place\n! {2}~ resource "aws_instance" "web" \{/);
  assert.match(markdown, /^! {6}~ instance_type += "t3\.medium" -> "t3\.large"$/m);
  assert.match(markdown, /^!-\/\+ resource "aws_ecs_task_definition" "app" \{$/m);
});

test("reads the text output of terraform plan like its JSON", () => {
  const text = readFileSync(new URL("./fixtures/text-plan.txt", import.meta.url), "utf8");
  const json = JSON.parse(readFileSync(new URL("./fixtures/text-plan.json", import.meta.url), "utf8"));
  const fromText = preparePlan(text);
  const fromJson = preparePlan(json);
  assert.equal(fromText.meta.fromText, true);
  assert.deepEqual(fromText.counts, fromJson.counts);
  const render = (data: PreparedData) => data.resources.map((r) => resourceLines(r).map(lineText).join("\n")).join("\n");
  // Identical, except where the text does not say what the JSON does.
  assert.equal(render(fromText), render(fromJson));
  assert.deepEqual(
    fromText.resources.map((r) => [r.address, r.action, r.notes, r.previousAddress]),
    fromJson.resources.map((r) => [r.address, r.action, r.notes, r.previousAddress]),
  );
  assert.match(render(fromText), /~ length += 16 -> 24 # forces replacement/);
  assert.match(render(fromText), /- yum install -y httpd\n\s+\+ yum install -y nginx/);
  assert.match(render(fromText), /\+ "s3:PutObject",/);
  // ANSI colors and CRLF line endings are accepted.
  const colored = text.replace(/^( *)~/gm, "$1\x1b[33m~\x1b[0m").replace(/\n/g, "\r\n");
  assert.equal(render(preparePlan(colored)), render(fromText));
  // Sensitive values stay hidden; the text never contains them anyway.
  assert.match(renderMarkdown(text), /> \[!NOTE\]\n> Converted from the text output of terraform plan/);
  assert.match(outputLines(fromText.outputs).map(lineText).join("\n"), /~ password = \(sensitive value\)/);
});

test("HTML-table Markdown lists changed values by path", () => {
  const markdown = renderMarkdownHtml(samplePlan);
  assert.doesNotMatch(markdown, /```/);
  assert.match(markdown, /<tr><td>🟡<\/td><td><code>instance_type<\/code><\/td><td><code>"t3\.<b>medium<\/b>"<\/code><\/td><td><code>"t3\.<b>large<\/b>"<\/code><\/td><\/tr>/);
  assert.match(markdown, /<code>root_block_device\[0\]\.volume_size<\/code>/);
  assert.match(markdown, /<code>container_definitions\[0\]\.image<\/code><br><b>⚠️ forces replacement<\/b>/);
  assert.match(markdown, /<code>policy\.Statement\[1\]\.Action\[0\]<\/code><\/td><td><\/td><td><code>"s3:DeleteObject"<\/code>/);
  assert.match(markdown, /<td colspan="2"><pre>\+ {3}if \(request\.headers\.host &amp;&amp;/);
  assert.match(markdown, /<code>worker_instance_ids\[2\]<\/code>/);
  assert.doesNotMatch(markdown, /style=|class=/);
});

test("shows only the drift that the plan depends on, like terraform plan", () => {
  const role = {
    address: "aws_iam_role.example",
    mode: "managed",
    type: "aws_iam_role",
    name: "example",
    change: {
      actions: ["update"],
      before: { id: "example", managed_policy_arns: [], tags: null, tags_all: { System: "rev" }, max_session_duration: 3600 },
      after: { id: "example", managed_policy_arns: ["arn:aws:iam::aws:policy/AdministratorAccess"], tags: {},
        tags_all: { System: "rev", Owner: "x" }, max_session_duration: 7200 },
      after_unknown: {},
      before_sensitive: { managed_policy_arns: [], tags_all: {} },
      after_sensitive: { managed_policy_arns: [false], tags: {}, tags_all: {} },
    },
  };
  // Extra or replaced fields of the plan, malformed ones included.
  type Extra = Partial<Record<keyof Plan, unknown>>;
  const plan = (extra: Extra) => ({
    format_version: "1.2",
    resource_changes: [resource("terraform_data.changed", ["update"], { before: { input: "a" }, after: { input: "b" } })],
    resource_drift: [role],
    ...extra,
  }) as Plan;
  const drift = (extra: Extra) => preparePlan(plan(extra)).drift;
  const first = (extra: Extra) => {
    const [entry] = drift(extra);
    assert.ok(entry, "no drift");
    return entry;
  };
  const lines = (entry: ResourceEntry) => resourceLines(entry).map(lineText).join("\n");

  // The plan of issue #14: no attribute of the drifted resource is relevant.
  assert.deepEqual(drift({ relevant_attributes: [] }), []);
  assert.deepEqual(drift({}), []);
  assert.doesNotMatch(renderMarkdown(plan({ relevant_attributes: [] })), /changed outside of Terraform/);
  assert.deepEqual(drift({ relevant_attributes: [{ resource: "aws_iam_role.other", attribute: ["arn"] }] }), []);
  // A relevant attribute that did not change hides the resource too.
  assert.deepEqual(drift({ relevant_attributes: [{ resource: "aws_iam_role.example", attribute: ["id"] }] }), []);

  const entry = first({ relevant_attributes: [
    { resource: "aws_iam_role.example", attribute: ["max_session_duration"] },
    { resource: "aws_iam_role.example", attribute: ["tags_all", "Owner"] },
  ] });
  assert.equal(entry.changed, 2);
  assert.deepEqual(entry.changedKeys.map(({ key }) => key), ["max_session_duration", "tags_all"]);
  assert.match(lines(entry), /~ max_session_duration = 3600 -> 7200/);
  assert.match(lines(entry), /\+ Owner\s+= "x"/);
  assert.doesNotMatch(lines(entry), /AdministratorAccess/);

  // Malformed entries are ignored, and masks of irrelevant attributes follow the before values.
  const masked = first({
    resource_drift: [{ ...role, change: { ...role.change, after_unknown: { stray: true } } }],
    relevant_attributes: [null, { resource: "aws_iam_role.example", attribute: ["max_session_duration"] }],
  });
  assert.equal(masked.changed, 1);
  assert.doesNotMatch(lines(masked), /stray|known after apply/);

  // A path that ends at an attribute covers everything below it.
  assert.equal(first({ relevant_attributes: [{ resource: "aws_iam_role.example", attribute: ["managed_policy_arns"] }] }).changed, 1);

  // Plans before JSON format 1.1 (Terraform 1.2) do not record relevant attributes.
  assert.equal(first({ format_version: "1.0" }).changed, 4);
  // A refresh-only plan has no resource changes and shows all of the drift.
  assert.equal(first({ resource_changes: [], relevant_attributes: [] }).changed, 4);
  // A plan with nothing to do does not list drift.
  assert.deepEqual(drift({
    resource_changes: [resource("terraform_data.same", ["no-op"])],
    relevant_attributes: [{ resource: "aws_iam_role.example", attribute: ["max_session_duration"] }],
  }), []);
});

test("collapses resources by default and lists changed attributes", () => {
  const html = renderStaticHtml(samplePlan);
  assert.doesNotMatch(html, /<details class="tfdv-res[^"]*"[^>]*open/);
  const web = find(preparePlan(samplePlan), "aws_lb_target_group.app");
  assert.deepEqual(web.changedKeys[0], { key: "port", replace: true });
});

test("CLI reads standard input and emits each format", () => {
  const input = JSON.stringify({ resource_changes: [resource("example", ["create"], { after: { a: 1 } })] });
  const run = (format: string) => execFileSync(process.execPath, ["src/cli.ts", "--format", format], { input, encoding: "utf8" });
  const html = run("static");
  assert.match(html, /example/);
  assert.doesNotMatch(html, /<script/);
  assert.match(run("markdown"), /\+ {2}\+ resource "t" "n" \{\n\+ {6}\+ a = 1/);
  assert.match(run("interactive"), /^<!doctype html>/);
  const text = execFileSync(process.execPath, ["src/cli.ts", "--format", "markdown", "test/fixtures/text-plan.txt"], { encoding: "utf8" });
  assert.match(text, /# terraform_data\.worker\[0\] is tainted, so must be replaced/);
  assert.match(run("markdown-html"), /<td>🟢<\/td><td><code>a<\/code><\/td><td><code>1<\/code><\/td>/);
});

test("reads the output of terraform apply, as JSON lines or text", () => {
  const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
  const results = (data: PreparedData) => Object.fromEntries(data.resources.map((r) => [r.address, r.result?.status]));

  // A failed apply: a provisioner error, and a resource that depends on it.
  const json = prepare(fixture("apply-failed.jsonl"), { plan: fixture("apply-failed.plan.json") });
  const text = prepare(fixture("apply-failed.txt"));
  for (const data of [json, text]) {
    const apply = applyOf(data);
    assert.equal(apply.status, "failed");
    assert.equal(apply.planSource, data === json ? "plan" : "log");
    assert.deepEqual(apply.statuses, { complete: 10, errored: 1, started: 0, pending: 1, unknown: 1 });
    assert.equal(results(data)["terraform_data.migrate[0]"], "errored");
    assert.equal(results(data)["terraform_data.after_migrate[0]"], "pending");
    assert.equal(results(data)["terraform_data.moved_one"], "unknown");
    const migrate = find(data, "terraform_data.migrate[0]").result;
    assert.ok(migrate);
    const [diagnostic] = migrate.diagnostics;
    assert.equal(migrate.diagnostics.length, 1);
    assert.equal(diagnostic?.summary, "local-exec provisioner error");
    assert.equal(diagnostic?.location, "main.tf line 80");
    assert.match(diagnostic?.detail ?? "", /ERROR: relation "users" already exists/);
    assert.deepEqual(migrate.provisioners.map((p) => [p.name, p.status]), [["local-exec", "errored"]]);
    assert.equal(find(data, "terraform_data.warmup[0]").result?.text, "Creation complete after 11s");
    assert.ok(data.resources.every((r) => r.diff));
    assert.equal(apply.diagnostics.length, 0);
  }
  assert.deepEqual(json.resources.map((r) => [r.address, r.action]), text.resources.map((r) => [r.address, r.action]));

  // Without the plan, the JSON log still names each planned action.
  const bare = prepare(fixture("apply-failed.jsonl"));
  assert.equal(applyOf(bare).attributes, false);
  assert.equal(results(bare)["terraform_data.after_migrate[0]"], "pending");
  assert.equal(bare.counts.replace, 3);
  // The colored text of applying a saved plan has only the progress lines.
  const colored = prepare(fixture("apply-failed-color.txt"));
  assert.equal(applyOf(colored).planSource, "progress");
  assert.equal(results(colored)["terraform_data.migrate[0]"], "errored");
  assert.equal(find(colored, "random_id.suffix").action, "replace");

  // A successful apply, with its outputs.
  for (const name of ["apply.jsonl", "apply.txt"]) {
    const data = prepare(fixture(name));
    const apply = applyOf(data);
    assert.equal(apply.status, "succeeded");
    assert.equal(apply.summary?.text, "Apply complete! Resources: 7 added, 2 changed, 5 destroyed.");
    assert.deepEqual([apply.summary?.add, apply.summary?.change, apply.summary?.remove], [7, 2, 5]);
    assert.deepEqual(apply.outputs?.map((o) => [o.name, o.sensitive]), [["password", true], ["suffix", false], ["zones", false]]);
  }
  assert.deepEqual(applyOf(prepare(fixture("apply.jsonl"))).outputs?.[2]?.value, ["a", "c", "d"]);
  assert.equal(applyOf(prepare(fixture("apply.txt"))).outputs?.[2]?.text, 'tolist([\n  "a",\n  "c",\n  "d",\n])');

  const html = renderStaticHtml(fixture("apply-failed.jsonl"), { plan: fixture("apply-failed.plan.json") });
  assert.match(html, /<h2>Terraform apply<\/h2>/);
  assert.match(html, /Apply failed: 1 resource failed, 1 not applied\./);
  assert.match(html, /local-exec provisioner error/);
  const markdown = renderMarkdown(fixture("apply.txt"));
  assert.match(markdown, /> \[!TIP\]\n> \*\*Apply complete! Resources: 7 added, 2 changed, 5 destroyed\.\*\*/);
  assert.match(markdown, /### Outputs\n\n```hcl\npassword = \(sensitive value\)\nsuffix = "[0-9a-f]{8}"/);
  // A plan is still read as a plan.
  assert.equal(prepare(fixture("text-plan.txt")).apply, undefined);
});

test("CLI combines an apply log with its plan", () => {
  const markdown = execFileSync(process.execPath, ["src/cli.ts", "--format", "markdown",
    "--plan", "test/fixtures/apply-failed.plan.json", "test/fixtures/apply-failed.jsonl"], { encoding: "utf8" });
  assert.match(markdown, /> - ❌ `terraform_data\.migrate\[0\]` Creation errored after 1s\n> - ⏸️ `terraform_data\.after_migrate\[0\]` Not applied/);
  assert.match(markdown, /<details open><summary>❌ <code>\+<\/code> <code>terraform_data\.migrate\[0\]<\/code>/);
});
