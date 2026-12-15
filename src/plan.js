const operations = ["create", "update", "delete", "import", "forget", "replace", "read"];

function maskValue(value, sensitive, unknown) {
  if (sensitive === true) return "(sensitive value)";
  if (unknown === true) return "(known after apply)";

  const isArray = Array.isArray(value) || Array.isArray(unknown);
  const isObject = value !== null && typeof value === "object";
  const hasUnknown = unknown !== null && typeof unknown === "object";
  if (!isObject && !hasUnknown) return value;

  if (isArray) {
    return Array.from({ length: Math.max(value?.length ?? 0, unknown?.length ?? 0) }, (_, i) =>
      maskValue(value?.[i], sensitive?.[i], unknown?.[i])
    );
  }
  const keys = new Set([
    ...Object.keys(isObject ? value : {}),
    ...Object.keys(hasUnknown ? unknown : {}),
  ]);
  const entries = [...keys].map((key) => [
    key,
    maskValue(value?.[key], sensitive?.[key], unknown?.[key]),
  ]);
  return Object.fromEntries(entries);
}

export function preparePlan(plan) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) {
    throw new Error("Expected a Terraform JSON plan object");
  }
  if (plan.resource_changes != null && !Array.isArray(plan.resource_changes)) {
    throw new Error("Expected resource_changes to be an array");
  }

  const counts = Object.fromEntries(operations.map((operation) => [operation, 0]));
  const resources = [];
  for (const resource of plan.resource_changes ?? []) {
    const change = resource.change ?? {};
    const actions = Array.isArray(change.actions) ? change.actions : [];
    const kinds = operations.filter((op) =>
      op === "import" ? change.importing != null :
      op === "replace" ? actions.includes("create") && actions.includes("delete") :
      actions.includes(op)
    );
    if (!kinds.length) continue;
    for (const kind of kinds) counts[kind]++;
    resources.push({
      address: resource.address ?? "(unknown resource)",
      kinds,
      before: maskValue(change.before, change.before_sensitive, false),
      after: maskValue(change.after, change.after_sensitive, change.after_unknown),
    });
  }
  return { counts, resources };
}
