import { changedKeys, changedLeafCount, diffValue } from "./diff.js";
import { isPlanText, parsePlanText } from "./text.js";
import { isApplyLog, parseApplyLog, resultOf } from "./apply.js";

export const operations = ["create", "update", "delete", "replace", "import", "move", "forget", "read"];

const deleteReasons = {
  delete_because_no_resource_config: (rc) => `because ${rc.address} is not in configuration`,
  delete_because_no_module: (rc) => `because ${rc.module_address ?? "its module"} is not in configuration`,
  delete_because_wrong_repetition: () => "because the resource's count / for_each setting no longer matches this instance key",
  delete_because_count_index: (rc) => `because index [${rc.index}] is out of range for count`,
  delete_because_each_key: (rc) => `because key [${JSON.stringify(rc.index)}] is not in for_each map`,
  delete_because_no_move_target: (rc) => `because ${rc.previous_address ?? rc.address} was moved to ${rc.address}, which is not in configuration`,
};

const readReasons = {
  read_because_config_unknown: "config refers to values not yet known",
  read_because_dependency_pending: "depends on a resource or a module with changes pending",
  read_because_check_nested: "the data source is used in a check block",
};

function describe(rc, actions) {
  const reason = rc.action_reason;
  const notes = [];
  let marker = " ";
  let action = "noop";
  let sentence;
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
    if (deleteReasons[reason]) notes.push(deleteReasons[reason](rc));
  } else if (actions.includes("read")) {
    action = "read"; marker = "<="; sentence = "will be read during apply";
    if (readReasons[reason]) notes.push(readReasons[reason]);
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

function kindsOf(change, actions, rc) {
  const kinds = [];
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

function diffChange(key, change) {
  return diffValue(key, change.before, change.after, {
    beforeSensitive: change.before_sensitive,
    afterSensitive: change.after_sensitive,
    afterUnknown: change.after_unknown,
    replacePaths: new Set((change.replace_paths ?? []).map((path) => JSON.stringify(path))),
    hiddenCounts: change.text_hidden_counts,
  });
}

function filterDiff(node, paths, path = []) {
  if (paths.some((candidate) =>
    candidate.length <= path.length && candidate.every((part, index) => part === path[index]))) return node;
  const matching = paths.filter((candidate) =>
    path.every((part, index) => part === candidate[index]));
  if (!matching.length) return null;
  if (node.c === "array") return node;
  if (!node.ch) return null;
  const children = node.ch.map((child) =>
    child.k == null ? null : filterDiff(child, matching, [...path, child.k])
  ).filter(Boolean);
  return children.length ? { ...node, ch: children } : null;
}

function resourceEntry(rc, id) {
  const change = rc.change ?? {};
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
    previousAddress: rc.previous_address,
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

function driftEntry(rc, id, relevantPaths) {
  const change = rc.change ?? {};
  const actions = Array.isArray(change.actions) ? change.actions : [];
  if (!actions.length || actions.every((action) => action === "no-op")) return null;
  const deleted = actions.includes("delete");
  const diff = diffChange(null, change);
  const filteredDiff = relevantPaths ? filterDiff(diff, relevantPaths) : diff;
  if (!filteredDiff || !changedLeafCount(filteredDiff)) return null;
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
    changed: changedLeafCount(filteredDiff),
    changedKeys: changedKeys(filteredDiff),
    diff: filteredDiff,
  };
}

// Accepts a parsed `terraform show -json` plan, its JSON text, or the
// human-readable output of `terraform plan` / `terraform show <planfile>`.
export function preparePlan(input) {
  const plan = typeof input === "string" ? (isPlanText(input) ? parsePlanText(input) : JSON.parse(input)) : input;
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    throw new Error("Expected a Terraform JSON plan object");
  }
  if (plan.resource_changes != null && !Array.isArray(plan.resource_changes)) {
    throw new Error("Expected resource_changes to be an array");
  }

  const counts = Object.fromEntries(operations.map((operation) => [operation, 0]));
  const resources = [];
  for (const rc of plan.resource_changes ?? []) {
    const entry = resourceEntry(rc, `r${resources.length}`);
    if (!entry) continue;
    for (const kind of entry.kinds) counts[kind]++;
    resources.push(entry);
  }

  const outputs = [];
  for (const [name, change] of Object.entries(plan.output_changes ?? {})) {
    const actions = Array.isArray(change?.actions) ? change.actions : [];
    const action = actions.includes("create") ? "create" : actions.includes("delete") ? "delete" :
      actions.includes("update") ? "update" : null;
    if (!action) continue;
    outputs.push({ name, action, diff: diffChange(name, change) });
  }

  const hasRelevantAttributes = Array.isArray(plan.relevant_attributes);
  const drift = (Array.isArray(plan.resource_drift) ? plan.resource_drift : [])
    .map((rc, index) => {
      if (!hasRelevantAttributes) return driftEntry(rc, `d${index}`);
      const relevantPaths = plan.relevant_attributes
        .filter((entry) => entry?.resource === rc.address)
        .map((entry) => Array.isArray(entry.attribute) ? entry.attribute :
          typeof entry.attribute === "string" ? [entry.attribute] : [])
        .filter((path) => path.length && path.every((part) => typeof part === "string" || typeof part === "number"));
      return relevantPaths.length ? driftEntry(rc, `d${index}`, relevantPaths) : null;
    })
    .filter(Boolean);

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
function planFromResults(results) {
  const resource_changes = [];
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
export function prepareApply(input, { plan } = {}) {
  const log = parseApplyLog(input);
  const planSource = plan != null ? "plan" : log.plan ? "log" : "progress";
  const data = preparePlan(plan ?? log.plan ?? planFromResults(log.results));
  const finished = log.summary != null;
  const byAddress = new Map(data.resources.map((entry) => [entry.address, entry]));
  const diagnostics = [];
  for (const diagnostic of log.diagnostics) {
    if (diagnostic.address && byAddress.has(diagnostic.address)) log.results.get(diagnostic.address).diagnostics.push(diagnostic);
    else diagnostics.push(diagnostic);
  }
  const statuses = { complete: 0, errored: 0, started: 0, pending: 0, unknown: 0 };
  for (const entry of data.resources) {
    entry.result = resultOf(log.results.byAddress.get(entry.address), entry.action, finished);
    statuses[entry.result.status]++;
  }
  const errored = statuses.errored > 0 || diagnostics.some((diagnostic) => diagnostic.severity === "error");
  data.meta.terraformVersion = log.terraformVersion ?? data.meta.terraformVersion;
  data.apply = {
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
  return data;
}

// A plan or an apply log, as the renderers accept them.
export function prepare(input, options = {}) {
  if (options.plan != null || (typeof input === "string" && isApplyLog(input))) return prepareApply(input, options);
  return preparePlan(input);
}
