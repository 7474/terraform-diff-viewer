// Converts the human-readable output of `terraform plan` / `terraform show
// <planfile>` into the shape of `terraform show -json`, so that the rest of
// the viewer can render it.
//
// The text output omits attributes that do not change ("# (N unchanged
// attributes hidden)"), so the result only contains the values the text shows.
import type { AttributePath, Change, HiddenCounts, JsonValue, Plan, ResourceChange } from "./types.ts";

const ansi = /\x1b\[[0-9;]*m/g;
const markerPattern = /^(\s*)(-\/\+|\+\/-|<=|[-+~.])\s(.*)$/;
const hiddenComment = /^# \(\d+ unchanged (attribute|block|element|line)s? hidden\)$/;
const replaceComment = /\s+# forces replacement$/;

const sentences: [string, string[] | null, string?][] = [
  ["will be created", ["create"]],
  ["will be updated in-place", ["update"]],
  ["will be destroyed", ["delete"]],
  ["must be replaced", null],
  ["is tainted, so must be replaced", null, "replace_because_tainted"],
  ["will be replaced, as requested", null, "replace_by_request"],
  ["will be read during apply", ["read"]],
  ["will no longer be managed by Terraform, but will not be destroyed", ["forget"]],
  ["will be imported", ["no-op"]],
  ["has changed", ["update"]],
  ["has been deleted", ["delete"]],
];

const readReasons: Record<string, string> = {
  "config refers to values not yet known": "read_because_config_unknown",
  "depends on a resource or a module with changes pending": "read_because_dependency_pending",
};

function splitLine(line: string): { marker: string; content: string; column: number } {
  const marked = markerPattern.exec(line);
  if (marked) return { marker: marked[2]!, content: marked[3]!, column: marked[1]!.length + marked[2]!.length + 1 };
  const indent = /^\s*/.exec(line)![0].length;
  return { marker: " ", content: line.slice(indent), column: indent };
}

// --- Scalars ------------------------------------------------------------

function readString(text: string, start: number): [string, number] {
  let i = start + 1;
  while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
  const raw = text.slice(start, i + 1);
  let value: string;
  try {
    value = JSON.parse(raw);
  } catch {
    value = raw.slice(1, -1);
  }
  return [value.replaceAll("$${", "${").replaceAll("%%{", "%{"), i + 1];
}

interface Scalar {
  kind: "value" | "unknown" | "sensitive";
  value?: JsonValue;
}

// Reads one value and returns [{ kind, value }, nextIndex].
function readScalar(text: string, start: number): [Scalar, number] {
  const rest = text.slice(start);
  if (rest.startsWith('"')) {
    const [value, end] = readString(text, start);
    return [{ kind: "value", value }, end];
  }
  const tokens: [string, Scalar][] = [
    ["(known after apply)", { kind: "unknown" }],
    ["(sensitive value)", { kind: "sensitive" }],
    ["(sensitive)", { kind: "sensitive" }],
    ["null", { kind: "value", value: null }],
    ["true", { kind: "value", value: true }],
    ["false", { kind: "value", value: false }],
    ["[]", { kind: "value", value: [] }],
    ["{}", { kind: "value", value: {} }],
  ];
  for (const [token, scalar] of tokens) {
    if (rest.startsWith(token)) return [scalar, start + token.length];
  }
  const number = /^-?\d+(\.\d+)?([eE][-+]?\d+)?/.exec(rest);
  if (number) return [{ kind: "value", value: Number(number[0]) }, start + number[0].length];
  const arrow = rest.indexOf(" -> ");
  const raw = arrow >= 0 ? rest.slice(0, arrow) : rest;
  return [{ kind: "value", value: raw.replace(/,$/, "") }, start + raw.length];
}

function parseScalars(text: string): { left: Scalar; right?: Scalar } {
  const [left, end] = readScalar(text, 0);
  const tail = text.slice(end);
  if (tail.startsWith(" -> ")) {
    const [right] = readScalar(tail, 4);
    return { left, right };
  }
  return { left };
}

// --- Values with both sides ---------------------------------------------
// A parsed value V = { hasB, hasF, b, f, bs, fs, au }: before / after values,
// their sensitivity marks and the unknown marks of the after value.
interface Value {
  hasB: boolean;
  hasF: boolean;
  b?: JsonValue;
  f?: JsonValue;
  bs?: JsonValue;
  fs?: JsonValue;
  au?: JsonValue;
  bu?: JsonValue;
}

function presence(marker: string): Value {
  return {
    hasB: !["+", "<="].includes(marker),
    hasF: marker !== "-",
  };
}

// Sensitive values are not in the text. Placeholders keep them present and,
// for "~", different on both sides; the viewer never displays them.
const hidden: Record<"b" | "f", string> = { b: "(sensitive value before)", f: "(sensitive value after)" };

function side(scalar: Scalar, target: "b" | "f", sens: "bs" | "fs", unknown: "bu" | "au"): Partial<Value> {
  if (scalar.kind === "sensitive") return { [target]: hidden[target], [sens]: true };
  if (scalar.kind === "unknown") return { [target]: undefined, [unknown]: true };
  return { [target]: scalar.value };
}

function scalarValue(marker: string, text: string): Value {
  const { left, right } = parseScalars(text);
  const result = presence(marker);
  if (right) {
    // "old -> new"; "-> null" means the value goes away.
    Object.assign(result, side(left, "b", "bs", "bu"));
    result.hasB = true;
    if (right.kind === "value" && right.value === null) result.hasF = false;
    else Object.assign(result, side(right, "f", "fs", "au"), { hasF: true });
  } else {
    if (result.hasB) Object.assign(result, side(left, "b", "bs", "bu"));
    if (result.hasF) Object.assign(result, side(left, "f", "fs", "au"));
    if (marker !== "~" && result.hasB && result.hasF) result.f = result.b;
  }
  delete result.bu;
  return result;
}

function applySuffix(value: Value, suffix: string): Value {
  const match = / -> (.*)$/.exec(suffix);
  if (!match) return value;
  const [right] = readScalar(match[1]!, 0);
  if (right.kind === "value" && right.value === null) return { ...value, hasF: false, f: undefined };
  return { ...value, hasF: true, ...side(right, "f", "fs", "au") };
}

interface Key {
  name: string;
  block?: boolean;
}

interface Entry {
  key: Key | null;
  value: Value;
}

function collect(entries: Entry[], list: boolean) {
  const result: Record<"b" | "f" | "bs" | "fs" | "au", JsonValue> = { b: list ? [] : {}, f: list ? [] : {}, bs: list ? [] : {}, fs: list ? [] : {}, au: list ? [] : {} };
  const put = (target: JsonValue, key: Key | null, value: JsonValue) => {
    if (list) target.push(value);
    else if (key!.block) (target[key!.name] ??= []).push(value);
    else target[key!.name] = value;
  };
  for (const { key, value } of entries) {
    if (value.hasB) {
      put(result.b, key, value.b ?? null);
      put(result.bs, key, value.bs ?? false);
    }
    if (value.hasF) {
      put(result.f, key, value.f ?? null);
      put(result.fs, key, value.fs ?? false);
      put(result.au, key, value.au ?? false);
    }
  }
  return result;
}

class Parser {
  lines: string[];
  i: number;
  replacePaths: AttributePath[];
  hiddenCounts: Record<string, HiddenCounts>;
  // What follows the closing bracket of the last body, such as " -> null".
  closing = "";

  constructor(lines: string[], start: number, replacePaths: AttributePath[], hiddenCounts: Record<string, HiddenCounts> = {}) {
    this.lines = lines;
    this.i = start;
    this.replacePaths = replacePaths;
    // "# (N unchanged attributes hidden)" by container path, to show the same counts.
    this.hiddenCounts = hiddenCounts;
  }

  // Lines of a heredoc, positioned relative to the opening line's column.
  heredoc(column: number): { before: string[]; after: string[]; suffix: string } {
    const before: string[] = [];
    const after: string[] = [];
    while (this.i < this.lines.length) {
      const line = this.lines[this.i++]!;
      const content = line.slice(column);
      if (/^EOT\b/.test(content.trimStart()) && /^\s*$/.test(line.slice(0, column))) {
        return { before, after, suffix: content.trimStart().slice(3) };
      }
      const marker = line.slice(column + 2, column + 3);
      const text = line.slice(column + 4);
      if (hiddenComment.test(text.trim()) && line.slice(column, column + 4).trim() === "") continue;
      if (marker === "-" && line[column + 3] === " ") before.push(text);
      else if (marker === "+" && line[column + 3] === " ") after.push(text);
      else {
        before.push(text);
        after.push(text);
      }
    }
    return { before, after, suffix: "" };
  }

  // A value whose first line (after "key = ") is `text`.
  value(marker: string, text: string, column: number, path: AttributePath): Value {
    if (text === "{" || text === "[") {
      const list = text === "[";
      const entries = this.body(list, path);
      const closing = this.closing;
      const collected = collect(entries, list);
      const result: Value = { ...presence(marker), ...collected };
      if (!result.hasB) { delete result.b; delete result.bs; }
      if (!result.hasF) { delete result.f; delete result.fs; delete result.au; }
      return applySuffix(result, closing);
    }
    if (text.startsWith("jsonencode(")) {
      let inner: Value = { hasB: false, hasF: false };
      while (this.i < this.lines.length) {
        const { marker: innerMarker, content } = splitLine(this.lines[this.i++]!);
        if (content.startsWith(")")) {
          const outer = presence(marker);
          const result: Value = { ...outer };
          if (outer.hasB) result.b = inner.b === undefined ? null : JSON.stringify(inner.b);
          if (outer.hasF) result.f = inner.f === undefined ? null : JSON.stringify(inner.f);
          return applySuffix(result, content.slice(1));
        }
        if (!content || hiddenComment.test(content)) continue;
        inner = this.value(innerMarker === " " ? marker : innerMarker, content.replace(/,$/, ""), column, path);
      }
      return presence(marker);
    }
    if (/^<<-?EOT$/.test(text)) {
      const { before, after, suffix } = this.heredoc(column);
      const result = presence(marker);
      if (result.hasB) result.b = `${before.join("\n")}\n`;
      if (result.hasF) result.f = `${after.join("\n")}\n`;
      return applySuffix(result, suffix);
    }
    return scalarValue(marker, text.replace(/,$/, ""));
  }

  // Entries of an object or list body, up to its closing bracket.
  body(list: boolean, path: AttributePath): Entry[] {
    const entries: Entry[] = [];
    this.closing = "";
    while (this.i < this.lines.length) {
      const line = this.lines[this.i++]!;
      const { marker, content, column } = splitLine(line);
      if (!content) continue;
      const hiddenMatch = hiddenComment.exec(content);
      if (hiddenMatch) {
        const counts = (this.hiddenCounts[JSON.stringify(path)] ??= {});
        const noun = hiddenMatch[1] as "attribute" | "block" | "element" | "line";
        counts[noun] = (counts[noun] ?? 0) + Number(/\d+/.exec(content)![0]);
        continue;
      }
      if (/^[}\]]/.test(content)) {
        this.closing = content.slice(1).replace(/^,/, "");
        return entries;
      }
      const replace = replaceComment.test(content);
      const text = content.replace(replaceComment, "").replace(/\s+# forces replacement$/, "");
      if (list) {
        const value = this.value(marker, text.replace(/,$/, ""), column, [...path, entries.length]);
        entries.push({ key: null, value });
        continue;
      }
      const block = /^([A-Za-z0-9_-]+) \{( # forces replacement)?$/.exec(content);
      if (block) {
        const name = block[1]!;
        const count = entries.filter((entry) => entry.key?.block && entry.key.name === name).length;
        const value = this.value(marker, "{", column, [...path, name, count]);
        if (block[2]) this.replacePaths.push([...path, name]);
        entries.push({ key: { name, block: true }, value });
        continue;
      }
      const attribute = /^("(?:[^"\\]|\\.)*"|[^\s=]+)\s*=\s?(.*)$/.exec(text);
      if (!attribute) continue;
      const rawName = attribute[1]!;
      const name = rawName.startsWith('"') ? readString(rawName, 0)[0] : rawName;
      // Terraform aligns "=" across all attributes, hidden ones included: keep that width.
      // The viewer quotes only keys that are not identifiers, so measure it the same way.
      const shownKey = /^[A-Za-z_][A-Za-z0-9_-]*$/.test(name) ? name : JSON.stringify(name);
      const width = /^(\S+\s*)=/.exec(text)![1]!.length - 1 - rawName.length + shownKey.length;
      const counts = (this.hiddenCounts[JSON.stringify(path)] ??= {});
      counts.pad = Math.max(counts.pad ?? 0, width);
      let rest = attribute[2]!;
      // "{ # forces replacement" puts the comment after an opening bracket.
      const openerReplace = /^([{[]|jsonencode\(|<<-?EOT) # forces replacement$/.exec(rest);
      if (openerReplace) rest = openerReplace[1]!;
      if (replace || openerReplace) this.replacePaths.push([...path, name]);
      entries.push({ key: { name }, value: this.value(marker, rest, column, [...path, name]) });
    }
    return entries;
  }
}

// --- Plan structure -----------------------------------------------------

function parseAddress(address: string): Partial<ResourceChange> {
  const index = /\[((?:"(?:[^"\\]|\\.)*")|\d+)\]$/.exec(address);
  const modules = /^((?:module\.[^.[]+(?:\[[^\]]*\])?\.)*)/.exec(address)![1]!.replace(/\.$/, "");
  return {
    ...(modules ? { module_address: modules } : {}),
    ...(index ? { index: JSON.parse(index[1]!) } : {}),
  };
}

interface Header {
  subject: string;
  sentence: string;
  actions: string[] | null;
  reason?: string | undefined;
  movedTo?: string;
}

function parseHeader(comment: string): Header | null {
  // Longest first: "is tainted, so must be replaced" also ends with "must be replaced".
  for (const [sentence, actions, reason] of [...sentences].sort((x, y) => y[0].length - x[0].length)) {
    if (comment.endsWith(` ${sentence}`)) {
      return { subject: comment.slice(0, -sentence.length - 1), sentence, actions, reason };
    }
  }
  const moved = / has moved to (.+)$/.exec(comment);
  if (moved) return { subject: comment.slice(0, moved.index), sentence: "has moved", actions: ["no-op"], movedTo: moved[1]! };
  return null;
}

function notesReason(notes: string[], address: string): string | undefined {
  for (const note of notes) {
    if (readReasons[note]) return readReasons[note];
    let match;
    if ((match = /^because (.+) is not in configuration$/.exec(note))) {
      return match[1] === address ? "delete_because_no_resource_config" : "delete_because_no_module";
    }
    if (/^because index \[.*\] is out of range for count$/.test(note)) return "delete_because_count_index";
    if (/^because key \[.*\] is not in for_each map$/.test(note)) return "delete_because_each_key";
    if (/^because .+ was moved to .+, which is not in configuration$/.test(note)) return "delete_because_no_move_target";
    if (/^because resource (does not use|uses) (count|for_each)/.test(note)) return "delete_because_wrong_repetition";
  }
  return undefined;
}

function resourceChange(lines: string[], start: number, header: Header, notes: string[]): { entry: ResourceChange; next: number } {
  const opener = /^(?:(-\/\+|\+\/-|<=|[-+~.])\s+)?(resource|data) "([^"]+)" "([^"]+)" \{$/.exec(lines[start]!.trim())!;
  const marker = opener[1] ?? " ";
  const replacePaths: AttributePath[] = [];
  const hiddenCounts: Record<string, HiddenCounts> = {};
  const parser = new Parser(lines, start + 1, replacePaths, hiddenCounts);
  const value = parser.value(marker === "-/+" || marker === "+/-" ? "~" : marker === "." ? " " : marker, "{", 0, []);

  const deposed = / \(deposed object ([^)]+)\)$/.exec(header.subject);
  let address = deposed ? header.subject.slice(0, deposed.index) : header.subject;
  let previousAddress: string | undefined;
  if (header.movedTo) {
    previousAddress = address;
    address = header.movedTo;
  }
  for (const note of notes) {
    const moved = /^moved from (.+)$/.exec(note);
    if (moved) previousAddress = moved[1];
  }
  const actions = header.actions ?? (marker === "+/-" ? ["create", "delete"] : ["delete", "create"]);
  const imported = notes.map((note) => /^imported from "(.*)"$/.exec(note)).find(Boolean);
  const change: Change = {
    actions,
    before: value.hasB ? value.b : null,
    after: value.hasF ? value.f ?? {} : null,
    after_unknown: value.hasF ? value.au ?? {} : {},
    before_sensitive: value.hasB ? value.bs ?? {} : false,
    after_sensitive: value.hasF ? value.fs ?? {} : false,
  };
  if (replacePaths.length) change.replace_paths = replacePaths;
  if (Object.keys(hiddenCounts).length) change.text_hidden_counts = hiddenCounts;
  if (imported || header.sentence === "will be imported") {
    change.importing = { id: imported ? imported[1]! : value.f?.id ?? "" };
  }
  const reason = header.reason ?? notesReason(notes, address);
  return {
    entry: {
      address,
      ...(previousAddress ? { previous_address: previousAddress } : {}),
      ...parseAddress(address),
      mode: opener[2] === "data" ? "data" : "managed",
      type: opener[3],
      name: opener[4],
      ...(deposed ? { deposed: deposed[1] } : {}),
      change,
      ...(reason ? { action_reason: reason } : {}),
    },
    next: parser.i,
  };
}

function outputChanges(lines: string[], start: number): { output: Record<string, Change>; next: number } {
  const output: Record<string, Change> = {};
  const replacePaths: AttributePath[] = [];
  const parser = new Parser(lines, start, replacePaths);
  while (parser.i < lines.length) {
    const line = lines[parser.i]!;
    if (!line.trim()) { parser.i++; continue; }
    if (!/^\s/.test(line)) break;
    parser.i++;
    const { marker, content, column } = splitLine(line);
    const attribute = /^([^\s=]+)\s*=\s?(.*)$/.exec(content);
    if (!attribute) continue;
    const value = parser.value(marker, attribute[2], column, [attribute[1]]);
    output[attribute[1]] = {
      actions: [{ "+": "create", "-": "delete", "~": "update" }[marker] ?? "no-op"],
      before: value.hasB ? value.b ?? null : null,
      after: value.hasF ? value.f ?? null : null,
      after_unknown: value.hasF ? value.au ?? false : false,
      before_sensitive: value.bs ?? false,
      after_sensitive: value.fs ?? false,
    };
  }
  return { output, next: parser.i };
}

export function isPlanText(text: unknown): text is string {
  return typeof text === "string" && !text.trimStart().startsWith("{");
}

export interface TextPlan extends Plan {
  resource_drift: ResourceChange[];
  resource_changes: ResourceChange[];
  output_changes: Record<string, Change>;
}

export function parsePlanText(input: string): TextPlan {
  const lines = input.replace(ansi, "").replace(/\r+\n/g, "\n").split("\n");
  const plan: TextPlan = {
    format_version: "text",
    source: "terraform-text",
    resource_drift: [],
    resource_changes: [],
    output_changes: {},
  };
  let section = "changes";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^Note: Objects have changed outside of Terraform/.test(line)) section = "drift";
    else if (/^(Terraform will perform the following actions|Terraform used the selected providers|Unless you have made equivalent changes)/.test(line)) section = "changes";
    else if (/^Changes to Outputs:/.test(line)) {
      const { output, next } = outputChanges(lines, i + 1);
      Object.assign(plan.output_changes, output);
      i = next - 1;
      continue;
    }

    const comment = /^\s*# (.+)$/.exec(line);
    if (!comment) continue;
    const header = parseHeader(comment[1]!.trim());
    if (!header) continue;
    const notes: string[] = [];
    let j = i + 1;
    while (j < lines.length && /^\s*# \((.+)\)$/.test(lines[j]!)) notes.push(/^\s*# \((.+)\)$/.exec(lines[j++]!)![1]!);
    if (!/^\s*(?:(?:-\/\+|\+\/-|<=|[-+~.])\s+)?(resource|data) "[^"]+" "[^"]+" \{$/.test(lines[j] ?? "")) continue;
    const { entry, next } = resourceChange(lines, j, header, notes);
    const drift = section === "drift" || ["has changed", "has been deleted"].includes(header.sentence);
    (drift ? plan.resource_drift : plan.resource_changes).push(entry);
    i = next - 1;
  }
  return plan;
}
