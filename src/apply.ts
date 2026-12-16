// Reads the output of `terraform apply`: either its machine-readable UI
// (`terraform apply -json`, one JSON object per line) or its text output.
// https://developer.hashicorp.com/terraform/internals/machine-readable-ui
import { parsePlanText } from "./text.ts";
import type {
  ApplyOutput, ApplySummary, Diagnostic, JsonValue, Plan, Provisioner, ResourceChange, ResourceResult, ResultRecord,
  ResultStatus, Step, StepStatus,
} from "./types.ts";

export interface ApplyLog {
  source: "json" | "text";
  terraformVersion: string | null;
  // The plan in the log: planned_change messages, or the printed plan.
  plan: Plan | null;
  results: Results;
  diagnostics: Diagnostic[];
  summary: ApplySummary | null;
  outputs: ApplyOutput[] | null;
}

const ansi = /\x1b\[[0-9;]*[A-Za-z]/g;

// Planned actions of `planned_change` messages, as `terraform show -json` spells them.
const plannedActions: Record<string, string[]> = {
  create: ["create"],
  update: ["update"],
  delete: ["delete"],
  replace: ["delete", "create"],
  read: ["read"],
  move: ["no-op"],
  import: ["no-op"],
  noop: ["no-op"],
};

const plannedReasons: Record<string, string> = {
  tainted: "replace_because_tainted",
  requested: "replace_by_request",
  cannot_update: "replace_because_cannot_update",
};

const verbs: Record<string, string[]> = {
  create: ["Creating", "Creation", "creating"],
  update: ["Modifying", "Modifications", "modifying"],
  delete: ["Destroying", "Destruction", "destroying"],
  read: ["Reading", "Read", "reading"],
};

export function isApplyJson(text: unknown): text is string {
  if (typeof text !== "string") return false;
  const first = text.trimStart().split("\n", 1)[0] ?? "";
  try {
    const message = JSON.parse(first);
    return message !== null && typeof message === "object" && "@message" in message;
  } catch {
    return false;
  }
}

// The text output of `terraform apply` reports the progress of each resource,
// or at least ends with its summary.
const textProgress = /^\S.*: (?:Creating|Modifying|Destroying|Reading)\.\.\.(?: \[id=.*\])?$|^(?:Apply|Destroy) complete! Resources: /m;

export function isApplyText(text: unknown): text is string {
  return typeof text === "string" && !text.trimStart().startsWith("{") && textProgress.test(text.replace(ansi, ""));
}

export function isApplyLog(text: unknown): text is string {
  return isApplyJson(text) || isApplyText(text);
}

function parseDuration(text: string): number | null {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Math.round(Number(match[3] ?? 0));
}

export class Results {
  byAddress: Map<string, ResultRecord>;

  constructor() {
    this.byAddress = new Map();
  }

  get(address: string): ResultRecord {
    if (!this.byAddress.has(address)) {
      this.byAddress.set(address, { address, steps: [], provisioners: [], diagnostics: [] });
    }
    return this.byAddress.get(address)!;
  }

  // A replacement runs as two steps (destroy and create) on the same address.
  start(address: string, action: string, id?: string | null) {
    const result = this.get(address);
    result.steps.push({ action, status: "started", elapsed: null, id: id ?? null });
  }

  step(address: string, action: string): Step {
    const steps = this.get(address).steps;
    let step = [...steps].reverse().find((item) => item.action === action);
    if (!step) {
      step = { action, status: "started", elapsed: null, id: null };
      steps.push(step);
    }
    return step;
  }

  finish(address: string, action: string, status: StepStatus, elapsed?: number | null, id?: string | null) {
    const step = this.step(address, action);
    step.status = status;
    if (elapsed != null) step.elapsed = elapsed;
    if (id != null) step.id = id;
  }

  progress(address: string, action: string, elapsed: number | null) {
    this.step(address, action).elapsed = elapsed;
  }

  provisioner(address: string, name: string): Provisioner {
    const provisioners = this.get(address).provisioners;
    let provisioner = [...provisioners].reverse().find((item) => item.name === name && item.status === "started");
    if (!provisioner) {
      provisioner = { name, status: "started", output: [] };
      provisioners.push(provisioner);
    }
    return provisioner;
  }
}

function diagnosticFrom(message: JsonValue): Diagnostic {
  const diagnostic = message.diagnostic ?? {};
  const range = diagnostic.range;
  return {
    severity: diagnostic.severity === "warning" ? "warning" : "error",
    summary: diagnostic.summary ?? "",
    detail: diagnostic.detail ?? "",
    address: diagnostic.address ?? null,
    location: range ? `${range.filename} line ${range.start?.line}` : null,
    code: diagnostic.snippet ? `${diagnostic.snippet.start_line}: ${diagnostic.snippet.code}` : null,
    context: diagnostic.snippet?.context ?? null,
  };
}

function plannedChange(change: JsonValue): ResourceChange {
  const resource = change.resource ?? {};
  const rc: ResourceChange = {
    address: resource.addr,
    module_address: resource.module || undefined,
    type: resource.resource_type,
    name: resource.resource_name,
    index: resource.resource_key ?? undefined,
    action_reason: plannedReasons[change.reason] ?? change.reason,
    change: { actions: plannedActions[change.action] ?? ["no-op"], attributes_unknown: true },
  };
  rc.mode = /^(?:module\.[^.]+(?:\[[^\]]*\])?\.)*data\./.test(resource.addr ?? "") ? "data" : "managed";
  if (change.previous_resource?.addr) rc.previous_address = change.previous_resource.addr;
  if (change.action === "import") rc.change!.importing = {};
  return rc;
}

function parseJson(input: string): ApplyLog {
  const plan: Plan & { resource_changes: ResourceChange[] } = { resource_changes: [] };
  const log: ApplyLog = { source: "json", terraformVersion: null, plan, results: new Results(), diagnostics: [], summary: null, outputs: null };
  for (const line of input.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let message: JsonValue;
    try {
      message = JSON.parse(line);
    } catch {
      continue;
    }
    const hook = message.hook ?? {};
    const address = hook.resource?.addr;
    switch (message.type) {
      case "version":
        log.terraformVersion = message.terraform ?? null;
        break;
      case "planned_change":
        if (message.change?.resource?.addr) plan.resource_changes.push(plannedChange(message.change));
        break;
      case "apply_start":
        log.results.start(address, hook.action, hook.id_value);
        break;
      case "apply_progress":
        log.results.progress(address, hook.action, hook.elapsed_seconds);
        break;
      case "apply_complete":
        log.results.finish(address, hook.action, "complete", hook.elapsed_seconds, hook.id_value);
        break;
      case "apply_errored":
        log.results.finish(address, hook.action, "errored", hook.elapsed_seconds);
        break;
      case "provision_start":
        log.results.provisioner(address, hook.provisioner);
        break;
      case "provision_progress":
        log.results.provisioner(address, hook.provisioner).output.push(hook.output ?? "");
        break;
      case "provision_complete":
        log.results.provisioner(address, hook.provisioner).status = "complete";
        break;
      case "provision_errored":
        log.results.provisioner(address, hook.provisioner).status = "errored";
        break;
      case "diagnostic":
        log.diagnostics.push(diagnosticFrom(message));
        break;
      case "change_summary":
        if (message.changes?.operation !== "plan") log.summary = { text: message["@message"], ...message.changes };
        break;
      case "outputs":
        log.outputs = Object.entries<JsonValue>(message.outputs ?? {}).map(([name, output]) => ({
          name,
          sensitive: output.sensitive === true,
          value: output.value,
          known: "value" in output || output.sensitive === true,
        }));
        break;
    }
  }
  return log;
}

// Diagnostics in the text output: boxed with "│" when colored, plain otherwise.
function readDiagnostic(lines: string[], start: number): { diagnostic: Diagnostic; next: number } {
  const boxed = lines[start]!.startsWith("│");
  const strip = (line: string) => boxed ? line.replace(/^│ ?/, "") : line;
  const head = /^(Error|Warning): (.*)$/.exec(strip(lines[start]!))!;
  const body: string[] = [];
  let i = start + 1;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    if (boxed) {
      if (line.startsWith("╵")) {
        i++;
        break;
      }
      if (!line.startsWith("│")) break;
    } else if (/^(?:Error|Warning): /.test(line) || /^(?:Apply|Destroy) complete! /.test(line) || /^Outputs:$/.test(line)) {
      break;
    }
    body.push(strip(line));
  }
  while (body.length && !body.at(-1)!.trim()) body.pop();
  while (body.length && !body[0]!.trim()) body.shift();
  const diagnostic: Diagnostic = {
    severity: head[1] === "Warning" ? "warning" : "error",
    summary: head[2]!,
    detail: "",
    address: null,
    location: null,
    code: null,
    context: null,
  };
  // "  with ADDRESS," / "  on FILE line N, in CONTEXT:" / "  N: CODE" precede the detail.
  let j = 0;
  const withLine = /^ {2}with (.+),$/.exec(body[j] ?? "");
  if (withLine) {
    diagnostic.address = withLine[1]!;
    j++;
  }
  const onLine = /^ {2}on (.+) line (\d+)(?:, in (.+))?:$/.exec(body[j] ?? "");
  if (onLine) {
    diagnostic.location = `${onLine[1]} line ${onLine[2]}`;
    diagnostic.context = onLine[3] ?? null;
    j++;
    const code: string[] = [];
    while (j < body.length && /^ {2}\s*\d+:|^ {2}\s+[│├].*/.test(body[j]!)) code.push(body[j++]!.trim());
    if (code.length) diagnostic.code = code.join("\n");
  }
  diagnostic.detail = body.slice(j).join("\n").trim();
  return { diagnostic, next: i };
}

function readOutputs(lines: string[], start: number): { outputs: ApplyOutput[]; next: number } {
  const outputs: (Omit<ApplyOutput, "text"> & { text: string[] })[] = [];
  let i = start;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim()) {
      if (outputs.length) break;
      continue;
    }
    const attribute = /^([^\s=]+) = (.*)$/.exec(line);
    if (attribute) {
      outputs.push({ name: attribute[1]!, sensitive: attribute[2] === "<sensitive>", text: [attribute[2]!], known: true });
    } else if (outputs.length) {
      outputs.at(-1)!.text.push(line);
    } else {
      break;
    }
  }
  return { outputs: outputs.map(({ text, ...output }) => ({ ...output, text: text.join("\n") })), next: i };
}

function parseText(input: string): ApplyLog {
  const text = input.replace(ansi, "").replace(/\r+\n/g, "\n");
  const lines = text.split("\n");
  const log: ApplyLog = { source: "text", terraformVersion: null, plan: null, results: new Results(), diagnostics: [], summary: null, outputs: null };
  // The plan that `terraform apply` prints before asking for approval.
  const plan = parsePlanText(text);
  if (plan.resource_changes.length || Object.keys(plan.output_changes).length) log.plan = plan;
  const address = String.raw`([^\s:()][^:]*?)`;
  const start = new RegExp(`^${address}: (Creating|Modifying|Destroying|Reading)\\.\\.\\.(?: \\[id=(.*)\\])?$`);
  const complete = new RegExp(`^${address}: (Creation|Modifications|Destruction|Read) complete after (\\S+)(?: \\[id=(.*)\\])?$`);
  const still = new RegExp(`^${address}: Still (creating|modifying|destroying|reading)\\.\\.\\. \\[(\\S+) elapsed\\]$`);
  const provisioning = new RegExp(`^${address}: Provisioning with '(.+)'\\.\\.\\.$`);
  const provisionOutput = new RegExp(`^${address} \\(([^)]+)\\): ?(.*)$`);
  const actionOf = (word: string) => Object.keys(verbs).find((action) => verbs[action]!.includes(word))!;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    let match: RegExpExecArray | null;
    if ((match = start.exec(line))) {
      log.results.start(match[1]!, actionOf(match[2]!), match[3]);
    } else if ((match = complete.exec(line))) {
      log.results.finish(match[1]!, actionOf(match[2]!), "complete", parseDuration(match[3]!), match[4]);
    } else if ((match = still.exec(line))) {
      log.results.progress(match[1]!, actionOf(match[2]!), parseDuration(match[3]!));
    } else if ((match = provisioning.exec(line))) {
      log.results.provisioner(match[1]!, match[2]!);
    } else if ((match = provisionOutput.exec(line))) {
      log.results.provisioner(match[1]!, match[2]!).output.push(match[3]!);
    } else if (/^│? ?(?:Error|Warning): /.test(line) && (line.startsWith("│") || /^(?:Error|Warning): /.test(line))) {
      const { diagnostic, next } = readDiagnostic(lines, i);
      log.diagnostics.push(diagnostic);
      i = next - 1;
    } else if ((match = /^(Apply|Destroy) complete! Resources: (.*)\.$/.exec(line))) {
      const counts: Record<string, number> = Object.fromEntries([...match[2]!.matchAll(/(\d+) (\w+)/g)].map(([, n, word]) => [word, Number(n)]));
      log.summary = {
        text: line,
        add: counts.added ?? 0,
        change: counts.changed ?? 0,
        remove: counts.destroyed ?? 0,
        import: counts.imported ?? 0,
        operation: match[1] === "Destroy" ? "destroy" : "apply",
      };
    } else if (/^Outputs:$/.test(line)) {
      const { outputs, next } = readOutputs(lines, i + 1);
      log.outputs = outputs;
      i = next - 1;
    }
  }
  return log;
}

export function parseApplyLog(input: unknown): ApplyLog {
  if (isApplyJson(input)) return parseJson(input);
  if (isApplyText(input)) return parseText(input);
  throw new Error("Expected the output of terraform apply (-json or text)");
}

const resultWords: Record<string, string> = {
  create: "Creation",
  update: "Modifications",
  delete: "Destruction",
  read: "Read",
};

// The outcome of one resource: "complete", "errored", "started" (no outcome
// was logged, e.g. after an interrupt), "pending" (never started) or
// "unknown" (a state-only change in an apply that did not finish).
export function resultOf(record: ResultRecord | undefined, plannedAction: string, finished: boolean): ResourceResult {
  const steps = record?.steps ?? [];
  const diagnostics = record?.diagnostics ?? [];
  const provisioners = record?.provisioners ?? [];
  const errored = steps.some((step) => step.status === "errored") ||
    diagnostics.some((diagnostic) => diagnostic.severity === "error");
  let status: ResultStatus;
  if (errored) status = "errored";
  else if (!steps.length) {
    // Moves, imports and forgets change only the state, with no progress lines.
    const stateOnly = ["move", "import", "forget", "noop"].includes(plannedAction);
    status = !stateOnly ? "pending" : finished ? "complete" : "unknown";
  }
  else if (steps.every((step) => step.status === "complete")) {
    // A replacement that only got through its destroy step is unfinished.
    status = plannedAction === "replace" && steps.length < 2 && !finished ? "started" : "complete";
  } else status = "started";
  const last = steps.at(-1);
  const elapsed = steps.reduce((sum, step) => sum + (step.elapsed ?? 0), 0);
  const id = [...steps].reverse().find((step) => step.id && step.action !== "delete")?.id ?? last?.id ?? null;
  let text: string;
  // The text output does not say when a provisioner finished.
  const settled = provisioners.map((provisioner) => provisioner.status === "started" && status !== "started" ?
    { ...provisioner, status: (status === "errored" ? "errored" : "complete") as StepStatus } : provisioner);
  if (status === "pending") text = "Not applied";
  else if (status === "unknown") text = "Outcome not in the log";
  else if (!last) text = "Applied";
  else {
    const word = resultWords[last.action] ?? "Apply";
    const failed = steps.find((step) => step.status === "errored") ?? (errored ? last : null);
    if (failed) text = `${resultWords[failed.action] ?? "Apply"} errored${failed.elapsed != null ? ` after ${failed.elapsed}s` : ""}`;
    else if (status === "started") text = `${word} did not finish`;
    else text = `${word} complete after ${last.elapsed ?? 0}s`;
  }
  return { status, text, elapsed: steps.length ? elapsed : null, id, diagnostics, provisioners: settled };
}
