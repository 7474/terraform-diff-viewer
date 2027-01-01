// Types shared by the parsers, the diff and the renderers.

// A value of a Terraform JSON document (before / after values and their
// sensitive / unknown masks). Its shape depends on the provider's schema, so
// the code inspects it at run time.
export type JsonValue = any;

// --- Input: `terraform show -json` -----------------------------------------
// https://developer.hashicorp.com/terraform/internals/json-format

export type AttributePath = (string | number)[];

// Counts of the "# (N unchanged attributes hidden)" comments of a text plan,
// and the width that Terraform aligned "=" to.
export interface HiddenCounts {
  attribute?: number;
  block?: number;
  element?: number;
  line?: number;
  pad?: number;
}

export interface Change {
  actions?: string[];
  before?: JsonValue;
  after?: JsonValue;
  after_unknown?: JsonValue;
  before_sensitive?: JsonValue;
  after_sensitive?: JsonValue;
  replace_paths?: AttributePath[];
  importing?: { id?: string; identity?: unknown } | null;
  // Set by the apply log parser: the log names the action but not the values.
  attributes_unknown?: boolean;
  // Set by the text plan parser, keyed by the JSON of the container's path.
  text_hidden_counts?: Record<string, HiddenCounts>;
}

export interface ResourceChange {
  address?: string;
  previous_address?: string;
  module_address?: string;
  mode?: string;
  type?: string;
  name?: string;
  index?: string | number;
  deposed?: string;
  action_reason?: string;
  change?: Change;
}

export interface RelevantAttribute {
  resource?: string;
  attribute?: AttributePath;
}

export interface Plan {
  format_version?: string;
  terraform_version?: string;
  // "terraform-text" when parsed from the text output of `terraform plan`.
  source?: string;
  resource_changes?: ResourceChange[];
  resource_drift?: ResourceChange[];
  output_changes?: Record<string, Change>;
  relevant_attributes?: RelevantAttribute[];
  errored?: boolean;
  applyable?: boolean;
}

// --- Diff tree (see diff.ts) -------------------------------------------------

export type Action = "create" | "delete" | "update" | "noop";

export interface Leaf {
  t: "str" | "num" | "bool" | "null" | "sens" | "unk" | "line";
  v?: string;
}

export interface DiffNode {
  // Key of an object member, null for list elements.
  k: string | null;
  a: Action;
  // Before and after values of a leaf.
  b?: Leaf;
  f?: Leaf;
  c?: "object" | "array" | "text";
  ch?: DiffNode[];
  // The value is a JSON-encoded string, shown as jsonencode(...).
  j?: boolean;
  // A change of this path forces the resource to be replaced.
  r?: boolean;
  x?: HiddenCounts;
}

// --- Lines (see lines.ts) ----------------------------------------------------

// [class name, text]
export type Segment = [string, string];

export interface Line {
  d: number;
  m: string;
  a: string;
  s: Segment[];
}

// --- Prepared data -----------------------------------------------------------

export type Operation = "create" | "update" | "delete" | "replace" | "import" | "move" | "forget" | "read";
export type EntryAction = Operation | "noop";

export interface ChangedKey {
  key: string;
  replace: boolean;
}

export interface ResourceEntry {
  id: string;
  address: string;
  previousAddress?: string;
  mode: string;
  type: string;
  name: string;
  kinds: Operation[];
  action: EntryAction;
  marker: string;
  sentence: string;
  notes: string[];
  changed: number;
  changedKeys: ChangedKey[];
  // null when the values are unknown (an apply log without its plan).
  diff: DiffNode | null;
  result?: ResourceResult;
}

export interface OutputEntry {
  name: string;
  action: "create" | "update" | "delete";
  diff: DiffNode;
}

export interface PlanMeta {
  terraformVersion?: string;
  formatVersion?: string;
  errored: boolean;
  fromText: boolean;
  applyable?: boolean;
}

export interface PreparedData {
  meta: PlanMeta;
  counts: Record<Operation, number>;
  resources: ResourceEntry[];
  outputs: OutputEntry[];
  drift: ResourceEntry[];
  apply?: ApplyInfo;
}

// --- Apply -------------------------------------------------------------------

export type StepStatus = "started" | "complete" | "errored";
export type ResultStatus = "complete" | "errored" | "started" | "pending" | "unknown";

export interface Step {
  action: string;
  status: StepStatus;
  elapsed: number | null;
  id: string | null;
}

export interface Provisioner {
  name: string;
  status: StepStatus;
  output: string[];
}

export interface Diagnostic {
  severity: "error" | "warning";
  summary: string;
  detail: string;
  address: string | null;
  location: string | null;
  code: string | null;
  context: string | null;
}

export interface ResultRecord {
  address: string;
  steps: Step[];
  provisioners: Provisioner[];
  diagnostics: Diagnostic[];
}

export interface ResourceResult {
  status: ResultStatus;
  text: string;
  elapsed: number | null;
  id: string | null;
  diagnostics: Diagnostic[];
  provisioners: Provisioner[];
}

export interface ApplyOutput {
  name: string;
  sensitive: boolean;
  known: boolean;
  // From `terraform apply -json`.
  value?: unknown;
  // From the text output, as Terraform printed it.
  text?: string;
}

export interface ApplySummary {
  text: string;
  add?: number;
  change?: number;
  remove?: number;
  import?: number;
  operation?: string;
}

export interface ApplyInfo {
  source: "json" | "text";
  status: "succeeded" | "failed" | "incomplete";
  summary: ApplySummary | null;
  statuses: Record<ResultStatus, number>;
  diagnostics: Diagnostic[];
  outputs: ApplyOutput[] | null;
  // "plan": given separately; "log": printed or announced in the log;
  // "progress": inferred from the progress lines, so unstarted changes are missing.
  planSource: "plan" | "log" | "progress";
  attributes: boolean;
}

// --- Rendering options -------------------------------------------------------

export interface PrepareOptions {
  // The applied plan (`terraform show -json` or its text), for an apply log.
  plan?: string | Plan;
}

export type ViewerTheme = "system" | "light" | "dark";

export interface LineOptions {
  showUnchanged?: boolean;
}
