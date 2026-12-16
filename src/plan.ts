import { changedKeys, changedLeafCount, diffValue } from "./diff.ts";
import { isPlanText, parsePlanText } from "./text.ts";
import { isApplyLog, parseApplyLog, resultOf, type Results } from "./apply.ts";
import type {
  ApplyInfo, Change, Diagnostic, EntryAction, JsonValue, Operation, OutputEntry, Plan, PrepareOptions, PreparedData,
  RelevantAttribute, ResourceChange, ResourceEntry, ResultStatus,
} from "./types.ts";

export const operations: Operation[] = ["create", "update", "delete", "replace", "import", "move", "forget", "read"];

const deleteReasons: Record<string, (rc: ResourceChange) => string> = {
  delete_because_no_resource_config: (rc) => `because ${rc.address} is not in configuration`,
  delete_because_no_module: (rc) => `because ${rc.module_address ?? "its module"} is not in configuration`,
  delete_because_wrong_repetition: () => "because the resource's count / for_each setting no longer matches this instance key",
  delete_because_count_index: (rc) => `because index [${rc.index}] is out of range for count`,
  delete_because_each_key: (rc) => `because key [${JSON.stringify(rc.index)}] is not in for_each map`,
  delete_because_no_move_target: (rc) => `because ${rc.previous_address ?? rc.address} was moved to ${rc.address}, which is not in configuration`,
};

const readReasons: Record<string, string> = {
  read_because_config_unknown: "config refers to values not yet known",
  read_because_dependency_pending: "depends on a resource or a module with changes pending",
  read_because_check_nested: "the data source is used in a check block",
};

interface Description {
  action: EntryAction;
  marker: string;
  sentence: string;
  notes: string[];
}

function describe(rc: ResourceChange, actions: string[]): Description {
  const reason = rc.action_reason;
  const notes: string[] = [];
  let marker = " ";
  let action: EntryAction = "noop";
  let sentence: string;
  if (actions.includes("create") && actions.includes("delete")) {
    action = "replace";
    marker = actions[0] === "create" ? "+/-" : "-/+";
    sentence = reason === "replace_because_tainted" ? "is tainted, so must be replaced" :
      reason === "replace_by_request" ? "will be replaced, as requested" : "must be replaced";
    notes.push(actions[0] === "create" ? "create replacement and then destroy" : "destroy and then create replacement");
  } else if (actions.includes("create")) {
    action = "create"; marker = "+"; sentence = "will be created";
  } else if (actions.includes("update")) {
    action = "update"; marker = "~"; sentence = "will be updated in-place";
  } else if (actions.includes("delete")) {
    action = "delete"; marker = "-"; sentence = "will be destroyed";
    if (reason && deleteReasons[reason]) notes.push(deleteReasons[reason](rc));
  } else if (actions.includes("read")) {
    action = "read"; marker = "<="; sentence = "will be read during apply";
    if (reason && readReasons[reason]) notes.push(readReasons[reason]);
  } else if (actions.includes("forget")) {
    action = "forget"; marker = "."; sentence = "will no longer be managed by Terraform, but will not be destroyed";
  } else if (rc.change?.importing) {
    action = "import"; sentence = "will be imported";
  } else if (rc.previous_address && rc.previous_address !== rc.address) {
    action = "move"; sentence = `has moved to ${rc.address}`;
  } else {
    sentence = "has no changes";
  }

  if (rc.change?.importing && action !== "import") {
    notes.push(`imported from ${JSON.stringify(rc.change.importing.id ?? rc.change.importing.identity ?? "")}`);
  }
  if (rc.previous_address && rc.previous_address !== rc.address && action !== "move") {
    notes.push(`moved from ${rc.previous_address}`);
  }
  if (rc.deposed) notes.unshift(`deposed object ${rc.deposed}`);
  return { action, marker, sentence, notes };
}

function kindsOf(change: Change, actions: string[], rc: ResourceChange): Operation[] {
  const kinds: Operation[] = [];
  if (actions.includes("create")) kinds.push("create");
  if (actions.includes("update")) kinds.push("update");
  if (actions.includes("delete")) kinds.push("delete");
  if (actions.includes("create") && actions.includes("delete")) kinds.push("replace");
  if (change.importing != null) kinds.push("import");
  if (rc.previous_address && rc.previous_address !== rc.address) kinds.push("move");
  if (actions.includes("forget")) kinds.push("forget");
  if (actions.includes("read")) kinds.push("read");
  return kinds;
}

function diffChange(key: string | null, change: Change) {
  return diffValue(key, change.before, change.after, {
    beforeSensitive: change.before_sensitive,
    afterSensitive: change.after_sensitive,
    afterUnknown: change.after_unknown,
    replacePaths: new Set((change.replace_paths ?? []).map((path) => JSON.stringify(path))),
    hiddenCounts: change.text_hidden_counts,
  });
}

function resourceEntry(rc: ResourceChange, id: string): ResourceEntry | null {
  const change: Change = rc.change ?? {};
  const actions = Array.isArray(change.actions) ? change.actions : [];
  const kinds = kindsOf(change, actions, rc);
  if (!kinds.length) return null;
  const description = describe(rc, actions);
  // A forgotten object stays as it is, so show it unchanged instead of deleted.
  // The apply log names the planned action but not the attribute values.
  const diff = change.attributes_unknown ? null : diffChange(null, description.action === "forget" ?
    { ...change, after: change.before, after_sensitive: change.before_sensitive, after_unknown: {} } : change);
  return {
    id,
    address: rc.address ?? "(unknown resource)",
    ...(rc.previous_address ? { previousAddress: rc.previous_address } : {}),
    mode: rc.mode ?? "managed",
    type: rc.type ?? "",
    name: rc.name ?? "",
    kinds,
    ...description,
    changed: diff ? changedLeafCount(diff) : 0,
    changedKeys: diff ? changedKeys(diff) : [],
    diff,
  };
}

const isObject = (value: JsonValue): boolean => value !== null && typeof value === "object" && !Array.isArray(value);
const maskChild = (mask: JsonValue, key: string): JsonValue => (isObject(mask) ? mask[key] : mask === true ? true : undefined);

// Keeps the drift only where `paths` (attribute paths from relevant_attributes)
// lead, as Terraform does when it renders a plan: other attributes are shown
// as unchanged. A path that ends at an attribute covers everything below it,
// and so does any path into a list or set, as in Terraform's renderer.
interface Part {
  after: JsonValue;
  afterSensitive: JsonValue;
  afterUnknown: JsonValue;
}

function relevantPart(before: JsonValue, after: JsonValue, beforeSensitive: JsonValue, afterSensitive: JsonValue,
  afterUnknown: JsonValue, paths: (string | number)[][]): Part {
  if (paths.some((path) => path.length === 0)) return { after, afterSensitive, afterUnknown };
  if (!paths.length) return { after: before, afterSensitive: beforeSensitive, afterUnknown: false };
  if (!isObject(before) || !isObject(after)) return { after, afterSensitive, afterUnknown };
  const result: Part = { after: {}, afterSensitive: isObject(afterSensitive) ? { ...afterSensitive } : afterSensitive,
    afterUnknown: isObject(afterUnknown) ? { ...afterUnknown } : afterUnknown };
  const keys = [before, after, afterSensitive, afterUnknown].filter(isObject).flatMap(Object.keys);
  for (const key of new Set(keys)) {
    const child = relevantPart(before[key], after[key], maskChild(beforeSensitive, key), maskChild(afterSensitive, key),
      maskChild(afterUnknown, key), paths.filter((path) => path[0] === key).map((path) => path.slice(1)));
    if (child.after !== undefined) result.after[key] = child.after;
    for (const [name, value] of [["afterSensitive", child.afterSensitive], ["afterUnknown", child.afterUnknown]] as ["afterSensitive" | "afterUnknown", JsonValue][]) {
      if (isObject(result[name])) {
        if (value === undefined) delete result[name][key];
        else result[name][key] = value;
      } else if (result[name] !== true && value) {
        result[name] = { [key]: value };
      }
    }
  }
  return result;
}

function relevantChange(change: Change, paths: (string | number)[][]): Change {
  const part = relevantPart(change.before, change.after, change.before_sensitive, change.after_sensitive,
    change.after_unknown, paths);
  return { ...change, after: part.after, after_sensitive: part.afterSensitive, after_unknown: part.afterUnknown };
}

function driftEntry(rc: ResourceChange, id: string, relevant: RelevantAttribute[] | null): ResourceEntry | null {
  let change: Change = rc.change ?? {};
  const actions = Array.isArray(change.actions) ? change.actions : [];
  if (!actions.length || actions.every((action) => action === "no-op")) return null;
  if (relevant) {
    const paths = relevant.filter((attr) => isObject(attr) && (!attr.resource || attr.resource === rc.address))
      .map((attr) => (Array.isArray(attr.attribute) ? attr.attribute : []));
    if (!paths.length) return null;
    change = relevantChange(change, paths);
  }
  const deleted = actions.includes("delete");
  const diff = diffChange(null, change);
  if (relevant && !changedLeafCount(diff)) return null;
  return {
    id,
    address: rc.address ?? "(unknown resource)",
    mode: rc.mode ?? "managed",
    type: rc.type ?? "",
    name: rc.name ?? "",
    kinds: [deleted ? "delete" : "update"],
    action: deleted ? "delete" : "update",
    marker: deleted ? "-" : "~",
    sentence: deleted ? "has been deleted" : "has changed",
    notes: [],
    changed: changedLeafCount(diff),
    changedKeys: changedKeys(diff),
    diff,
  };
}

// The attributes that the planned changes depend on, or null to show all of
// the drift. Plans before format 1.1 (Terraform 1.2) do not record them, and a
// refresh-only plan, which has no resource changes, shows all of its drift.
// Terraform leaves relevant_attributes out when it is empty.
function relevantAttributes(plan: Plan): RelevantAttribute[] | null {
  if (!Array.isArray(plan.resource_changes) || !plan.resource_changes.length) return null;
  if (Array.isArray(plan.relevant_attributes)) return plan.relevant_attributes;
  const [major = NaN, minor = NaN] = String(plan.format_version ?? "").split(".").map(Number);
  return major > 1 || (major === 1 && minor >= 1) ? [] : null;
}

// Accepts a parsed `terraform show -json` plan, its JSON text, or the
// human-readable output of `terraform plan` / `terraform show <planfile>`.
export function preparePlan(input: string | Plan): PreparedData {
  const plan: Plan = typeof input === "string" ? (isPlanText(input) ? parsePlanText(input) : JSON.parse(input)) : input;
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    throw new Error("Expected a Terraform JSON plan object");
  }
  if (plan.resource_changes != null && !Array.isArray(plan.resource_changes)) {
    throw new Error("Expected resource_changes to be an array");
  }

  const counts = Object.fromEntries(operations.map((operation) => [operation, 0])) as Record<Operation, number>;
  const resources: ResourceEntry[] = [];
  for (const rc of plan.resource_changes ?? []) {
    const entry = resourceEntry(rc, `r${resources.length}`);
    if (!entry) continue;
    for (const kind of entry.kinds) counts[kind]++;
    resources.push(entry);
  }

  const outputs: OutputEntry[] = [];
  for (const [name, change] of Object.entries(plan.output_changes ?? {})) {
    const actions = Array.isArray(change?.actions) ? change.actions : [];
    const action: OutputEntry["action"] | null = actions.includes("create") ? "create" : actions.includes("delete") ? "delete" :
      actions.includes("update") ? "update" : null;
    if (!action) continue;
    outputs.push({ name, action, diff: diffChange(name, change) });
  }

  const relevant = relevantAttributes(plan);
  // Like `terraform plan`, a plan with nothing to do does not list drift,
  // unless it is a refresh-only plan.
  const hasChanges = resources.some((entry) => entry.action !== "import") || outputs.length > 0;
  const drift = relevant && !hasChanges ? [] : (Array.isArray(plan.resource_drift) ? plan.resource_drift : [])
    .map((rc, index) => driftEntry(rc, `d${index}`, relevant))
    .filter((entry) => entry !== null);

  return {
    meta: {
      terraformVersion: plan.terraform_version,
      formatVersion: plan.format_version,
      errored: plan.errored === true,
      fromText: plan.source === "terraform-text",
      applyable: plan.applyable,
    },
    counts,
    resources,
    outputs,
    drift,
  };
}

const addressParts = /^((?:module\.[^.[]+(?:\[[^\]]*\])?\.)*)(data\.)?([^.]+)\.([^.[]+)(\[.*\])?$/;

// Without a plan, the resources and their actions come from the progress lines.
function planFromResults(results: Results): Plan {
  const resource_changes: ResourceChange[] = [];
  for (const record of results.byAddress.values()) {
    const actions = [...new Set(record.steps.map((step) => step.action))];
    if (!actions.length) continue;
    const parts = addressParts.exec(record.address) ?? [];
    resource_changes.push({
      address: record.address,
      mode: parts[2] ? "data" : "managed",
      type: parts[3],
      name: parts[4],
      change: { actions, attributes_unknown: true },
    });
  }
  return { resource_changes };
}

// Accepts the output of `terraform apply -json` or of `terraform apply`. The
// plan that was applied (`terraform show -json`, or its text) adds the
// attribute values that the JSON log leaves out.
export function prepareApply(input: unknown, { plan }: PrepareOptions = {}): PreparedData {
  const log = parseApplyLog(input);
  const planSource = plan != null ? "plan" : log.plan ? "log" : "progress";
  const data = preparePlan(plan ?? log.plan ?? planFromResults(log.results));
  const finished = log.summary != null;
  const byAddress = new Map(data.resources.map((entry) => [entry.address, entry]));
  const diagnostics: Diagnostic[] = [];
  for (const diagnostic of log.diagnostics) {
    if (diagnostic.address && byAddress.has(diagnostic.address)) log.results.get(diagnostic.address).diagnostics.push(diagnostic);
    else diagnostics.push(diagnostic);
  }
  const statuses: Record<ResultStatus, number> = { complete: 0, errored: 0, started: 0, pending: 0, unknown: 0 };
  for (const entry of data.resources) {
    entry.result = resultOf(log.results.byAddress.get(entry.address), entry.action, finished);
    statuses[entry.result.status]++;
  }
  const errored = statuses.errored > 0 || diagnostics.some((diagnostic) => diagnostic.severity === "error");
  data.meta.terraformVersion = log.terraformVersion ?? data.meta.terraformVersion;
  const apply: ApplyInfo = {
    source: log.source,
    status: errored ? "failed" : finished ? "succeeded" : "incomplete",
    summary: log.summary,
    statuses,
    diagnostics,
    outputs: log.outputs,
    // "plan": given separately; "log": printed or announced in the log;
    // "progress": inferred from the progress lines, so unstarted changes are missing.
    planSource,
    attributes: data.resources.some((entry) => entry.diff),
  };
  data.apply = apply;
  return data;
}

// A plan or an apply log, as the renderers accept them.
export function prepare(input: string | Plan, options: PrepareOptions = {}): PreparedData {
  if (options.plan != null || (typeof input === "string" && isApplyLog(input))) return prepareApply(input, options);
  return preparePlan(input);
}
