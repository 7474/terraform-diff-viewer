// Generates demo/terraform-apply.jsonl: a sample `terraform apply -json` log of
// applying demo/terraform-plan.json, in the machine-readable UI format
// (https://developer.hashicorp.com/terraform/internals/machine-readable-ui).
//
// The S3 bucket name is taken, so the bucket and what depends on it are not
// applied; the database modification takes a few minutes. Values are fictitious.
import { readFileSync, writeFileSync } from "node:fs";
import type { Plan, ResourceChange } from "../src/types.ts";

// The sample plan always has these.
type SampleResource = ResourceChange & { address: string; change: { actions: string[] } };

const plan: Omit<Plan, "resource_changes"> & { resource_changes: SampleResource[] } = JSON.parse(readFileSync(new URL("./terraform-plan.json", import.meta.url), "utf8"));
const start = Date.parse("2026-12-15T01:23:45.000Z");
let clock = 0;
const lines: string[] = [];

function emit(type: string, message: string, fields: Record<string, unknown> = {}, level = "info") {
  lines.push(JSON.stringify({
    "@level": level,
    "@message": message,
    "@module": "terraform.ui",
    "@timestamp": new Date(start + clock * 1000).toISOString().replace("Z", "000Z"),
    ...fields,
    type,
  }));
}

function resourceOf(rc: SampleResource) {
  return {
    addr: rc.address,
    module: rc.module_address ?? "",
    resource: rc.address.slice(rc.module_address ? rc.module_address.length + 1 : 0),
    implied_provider: "aws",
    resource_type: rc.type,
    resource_name: rc.name,
    resource_key: rc.index ?? null,
  };
}

const byAddress = new Map<string, SampleResource>(plan.resource_changes.map((rc: SampleResource) => [rc.address, rc]));
const planned: Record<string, string> = { create: "create", update: "update", delete: "delete", read: "read" };
const reasons: Record<string, string> = {
  replace_because_tainted: "tainted",
  replace_because_cannot_update: "cannot_update",
  replace_by_request: "requested",
};

emit("version", `Terraform ${plan.terraform_version}`, { terraform: plan.terraform_version, ui: "1.3" });
for (const rc of plan.resource_changes) {
  const actions = rc.change.actions;
  const action = actions.length === 2 ? "replace" : planned[actions[0]!];
  if (!action) continue;
  const reason = (rc.action_reason && reasons[rc.action_reason]) ?? rc.action_reason;
  emit("planned_change", `${rc.address}: Plan to ${action}`, {
    change: { resource: resourceOf(rc), action, ...(reason ? { reason } : {}) },
  });
}

const verbs: Record<string, [string, string, string, string]> = {
  create: ["Creating...", "Creation complete", "Creation errored", "Still creating..."],
  update: ["Modifying...", "Modifications complete", "Modifications errored", "Still modifying..."],
  delete: ["Destroying...", "Destruction complete", "Destruction errored", "Still destroying..."],
  read: ["Reading...", "Read complete", "Read errored", "Still reading..."],
};
const idOf = (rc: SampleResource, after = false): string | null => (after ? rc.change.after?.id : rc.change.before?.id) ?? null;
const freshIds: Record<string, string> = {
  "aws_ecs_task_definition.app": "shop-app",
  "aws_instance.bastion": "i-07f3e2d1c0b9a8f76",
  "aws_lb_target_group.app": "arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:targetgroup/shop-app-20261215/1f2e3d4c5b6a7980",
  'module.vpc.aws_subnet.private["ap-northeast-1d"]': "subnet-0d4e5f6a7b8c9d0e1",
  'module.vpc.aws_route_table_association.private["ap-northeast-1d"]': "rtbassoc-0a9b8c7d6e5f40312",
};

// One step of one resource: start, progress every 10 seconds, then the outcome.
function step(address: string, action: string, seconds: number, { error = false }: { error?: boolean } = {}) {
  const rc = byAddress.get(address)!;
  const resource = resourceOf(rc);
  const [startVerb, doneVerb, erroredVerb, stillVerb] = verbs[action]!;
  const startId = action === "create" || action === "read" ? null : idOf(rc);
  emit("apply_start", `${address}: ${startVerb}${startId ? ` [id=${startId}]` : ""}`, {
    hook: { resource, action, ...(startId ? { id_key: "id", id_value: startId } : {}) },
  });
  const begin = clock;
  for (let elapsed = 10; elapsed < seconds; elapsed += 10) {
    clock = begin + elapsed;
    emit("apply_progress", `${address}: ${stillVerb} [${String(Math.floor(elapsed / 60)).padStart(2, "0")}m${String(elapsed % 60).padStart(2, "0")}s elapsed]`, {
      hook: { resource, action, elapsed_seconds: elapsed },
    });
  }
  clock = begin + seconds;
  if (error) {
    emit("apply_errored", `${address}: ${erroredVerb} after ${seconds}s`, { hook: { resource, action, elapsed_seconds: seconds } });
    return;
  }
  const id = action === "delete" ? null : freshIds[address] ?? idOf(rc, true) ?? idOf(rc);
  emit("apply_complete", `${address}: ${doneVerb} after ${seconds}s${id ? ` [id=${id}]` : ""}`, {
    hook: { resource, action, ...(id ? { id_key: "id", id_value: id } : {}), elapsed_seconds: seconds },
  });
}

const steps: [string, string, number, { error?: boolean }?][] = [
  ["aws_instance.worker[2]", "delete", 41],
  ["module.legacy_cache.aws_elasticache_cluster.this", "delete", 312],
  ["aws_cloudwatch_log_group.batch", "delete", 1],
  ["aws_lb_target_group.app", "create", 2],
  ["aws_instance.bastion", "delete", 61],
  ["aws_instance.bastion", "create", 13],
  ["aws_s3_bucket.assets", "create", 1, { error: true }],
  ['module.vpc.aws_subnet.private["ap-northeast-1d"]', "create", 11],
  ['module.vpc.aws_route_table_association.private["ap-northeast-1d"]', "create", 1],
  ["aws_security_group.web", "update", 2],
  ["aws_instance.web", "update", 33],
  ["aws_ecs_task_definition.app", "delete", 0],
  ["aws_ecs_task_definition.app", "create", 1],
  ["aws_ecs_service.app", "update", 2],
  ["aws_lb_target_group.app", "delete", 1],
  ["aws_cloudfront_function.rewrite", "update", 3],
  ["aws_lambda_function.thumbnail", "update", 18],
  ["aws_db_instance.main", "update", 254],
];
for (const [address, action, seconds, options] of steps) step(address, action, seconds, options);

clock += 1;
emit("diagnostic", "Error: creating S3 Bucket (shop-prod-assets): operation error S3: CreateBucket, https response error StatusCode: 409, RequestID: 7XQ2M9KDF4B8R1ZP, HostID: f0Vh3kq9sL2xW8pZ+eR4tY6uI1oP5aS7dF9gH0jK2lQ=, BucketAlreadyExists: ", {
  diagnostic: {
    severity: "error",
    summary: "creating S3 Bucket (shop-prod-assets): operation error S3: CreateBucket, https response error StatusCode: 409, RequestID: 7XQ2M9KDF4B8R1ZP, HostID: f0Vh3kq9sL2xW8pZ+eR4tY6uI1oP5aS7dF9gH0jK2lQ=, BucketAlreadyExists: ",
    detail: "",
    address: "aws_s3_bucket.assets",
    range: { filename: "storage.tf", start: { line: 1, column: 1, byte: 0 }, end: { line: 1, column: 33, byte: 32 } },
    snippet: {
      context: null,
      code: 'resource "aws_s3_bucket" "assets" {',
      start_line: 1,
      highlight_start_offset: 0,
      highlight_end_offset: 32,
      values: [],
    },
  },
}, "error");

writeFileSync(new URL("./terraform-apply.jsonl", import.meta.url), `${lines.join("\n")}\n`);
console.log("Generated demo/terraform-apply.jsonl");
