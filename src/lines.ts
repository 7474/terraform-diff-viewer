// Turns a diff tree (see diff.js) into Terraform-like lines.
// A line is { d: depth, m: marker, a: action, s: [[className, text], ...] }.
// Every renderer (React, static HTML and Markdown) uses these lines, so the
// text is the same everywhere and stays readable without colors.
import type { Action, DiffNode, Leaf, Line, LineOptions, OutputEntry, ResourceEntry, Segment } from "./types.ts";

const markers: Record<Action, string> = { create: "+", delete: "-", update: "~", noop: " " };
export const identifying = new Set<string | null>(["id", "name", "tags"]);
// A destroyed resource lists only these unless all attributes are requested.
export const identifyingDeleted = new Set<string | null>(["arn", "id", "name"]);
const textContext = 2;

export const isIdentifier = (key: string): boolean => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(key);
// Terraform quotes keys only when they are not identifiers, also inside jsonencode().
const keyText = (key: string | null): string => (key !== null && isIdentifier(key) ? key : JSON.stringify(key));
export const isNullLeaf = (node: DiffNode): boolean => !node.ch && node.c !== "text" &&
  (node.b?.t ?? "null") === "null" && (node.f?.t ?? "null") === "null";
const isBlockList = (node: DiffNode): boolean => !node.j && node.c === "array" && !node.b && !node.f &&
  node.ch!.length > 0 && node.ch!.every((element) => element.c === "object" && !element.b && !element.f);

export function literal(leaf: Leaf): Segment {
  switch (leaf.t) {
    case "str": return ["str", JSON.stringify(leaf.v)];
    case "num": return ["num", leaf.v!];
    case "bool": return ["bool", leaf.v!];
    case "sens": return ["sens", "(sensitive value)"];
    case "unk": return ["unk", "(known after apply)"];
    case "line": return ["str", leaf.v!];
    default: return ["null", "null"];
  }
}

// Splits a changed value into unchanged prefix, changed middle and unchanged suffix
// so that e.g. only the differing part of an AMI ID or image tag is emphasized.
export function highlighted(before: Leaf, after: Leaf): [Segment[], Segment[]] {
  const [, left] = literal(before);
  const [, right] = literal(after);
  const plain: [Segment[], Segment[]] = [
    [["unk", "sens"].includes(before.t) ? literal(before) : ["old", left]],
    [["unk", "sens"].includes(after.t) ? literal(after) : ["new", right]],
  ];
  if (before.t !== after.t || !["str", "num", "line"].includes(before.t)) return plain;
  let start = 0;
  while (start < left.length && start < right.length && left[start] === right[start]) start++;
  let end = 0;
  while (end < left.length - start && end < right.length - start &&
    left[left.length - 1 - end] === right[right.length - 1 - end]) end++;
  const common = start + end;
  if (common < 4 || common < Math.min(left.length, right.length) * 0.3) return plain;
  const split = (text: string, cls: string) => ([
    [cls, text.slice(0, start)],
    [`${cls}-hl`, text.slice(start, text.length - end)],
    [cls, text.slice(text.length - end)],
  ] as Segment[]).filter(([, part]) => part);
  return [split(left, "old"), split(right, "new")];
}

function valueSegments(node: DiffNode, toNull = true): Segment[] {
  if (node.a === "update") {
    // Terraform shows a sensitive value that becomes unknown as "(sensitive value)" too.
    if (node.b!.t === "sens" && (node.f!.t === "sens" || node.f!.t === "unk")) return [["sens", "(sensitive value)"]];
    const [left, right] = highlighted(node.b!, node.f!);
    return [...left, ["arrow", " -> "], ...right];
  }
  if (node.a === "create") return [literal(node.f!)];
  if (node.a === "delete") return toNull ? [literal(node.b!), ["arrow", " -> "], ["null", "null"]] : [literal(node.b!)];
  return [literal((node.f ?? node.b)!)];
}

function closingSuffix(node: DiffNode, toNull: boolean): Segment[] {
  if (node.f) return [["arrow", " -> "], literal(node.f)];
  if (node.a === "delete" && toNull) return [["arrow", " -> "], ["null", "null"]];
  return [];
}

class Writer {
  lines: Line[];
  showUnchanged: boolean;

  constructor(options: LineOptions) {
    this.lines = [];
    this.showUnchanged = options.showUnchanged === true;
  }

  push(depth: number, action: Action, segments: Segment[], marker = markers[action]) {
    this.lines.push({ d: depth, m: marker, a: action, s: segments.filter(([, text]) => text !== "") });
  }

  comment(depth: number, text: string) {
    this.push(depth, "noop", [["cmt", `# ${text}`]]);
  }

  hidden(depth: number, count: number, noun: string, state = "unchanged") {
    if (count > 0) this.comment(depth, `(${count} ${state} ${noun}${count === 1 ? "" : "s"} hidden)`);
  }

  // Closing lines share the action of their opening line so that a changed
  // block keeps one background color, but they carry no marker.
  close(depth: number, node: DiffNode, segments: Segment[]) {
    this.push(depth, node.a, segments, " ");
  }

  replaceNote(node: DiffNode): Segment[] {
    return node.r ? [["rep", " # forces replacement"]] : [];
  }

  visible(node: DiffNode, { top = false, parentAction = "update" }: { top?: boolean; parentAction?: Action } = {}): boolean {
    if (node.a !== "noop") return true;
    if (isNullLeaf(node)) return false;
    // An unchanged value inside a shown unchanged value (such as tags) is shown in full.
    if (this.showUnchanged || parentAction === "create" || parentAction === "delete") return true;
    if (!top) return parentAction === "noop";
    return identifying.has(node.k) && !(node.ch && node.ch.length === 0);
  }

  // Members of an object, as attributes followed by nested blocks.
  members(node: DiffNode, depth: number, { json = false, top = false }: { json?: boolean; top?: boolean } = {}) {
    const children = [...(node.ch ?? [])].sort((x, y) => String(x.k).localeCompare(String(y.k)));
    const attributes: DiffNode[] = [];
    const blocks: [DiffNode, DiffNode[]][] = [];
    let hiddenAttributes = 0;
    let hiddenBlocks = 0;
    const compact = top && node.a === "delete" && !this.showUnchanged;
    for (const child of children) {
      const asBlocks = !json && isBlockList(child);
      if (compact) {
        if (!asBlocks && identifyingDeleted.has(child.k) && !isNullLeaf(child)) attributes.push(child);
        else if (asBlocks) hiddenBlocks += child.ch!.length;
        else if (!isNullLeaf(child)) hiddenAttributes++;
      } else if (asBlocks) {
        const shown = child.ch!.filter((element) => this.visible(element, { parentAction: node.a }));
        hiddenBlocks += child.ch!.length - shown.length;
        if (shown.length) blocks.push([child, shown]);
      } else if (this.visible(child, { top, parentAction: node.a })) {
        attributes.push(child);
      } else if (!isNullLeaf(child)) {
        hiddenAttributes++;
      }
    }
    hiddenAttributes += node.x?.attribute ?? 0;
    hiddenBlocks += node.x?.block ?? 0;
    // Like Terraform, align "=" across every attribute of the object, hidden ones included.
    const pad = Math.max(node.x?.pad ?? 0, ...children.filter((child) => !isNullLeaf(child) && (json || !isBlockList(child))).map((child) => keyText(child.k).length));
    // Like Terraform, only the outermost deleted value says "-> null".
    const toNull = top || (node.a !== "delete" && !node.f?.t);
    for (const child of attributes) this.attribute(child, depth, pad, json, toNull);
    for (const [child, elements] of blocks) {
      for (const element of elements) {
        this.push(depth, element.a, [["key", keyText(child.k)], ["p", " {"], ...this.replaceNote(child)]);
        this.members(element, depth + 1);
        this.close(depth, element, [["p", "}"]]);
      }
    }
    const state = compact ? "other" : "unchanged";
    this.hidden(depth, hiddenAttributes, "attribute", state);
    this.hidden(depth, hiddenBlocks, "block", state);
  }

  // Like Terraform, a list shows the unchanged element just before and just
  // after each change, so that the reader can tell where the change is.
  elements(node: DiffNode, depth: number, json: boolean) {
    this.hidden(depth, node.x?.element ?? 0, "element");
    let unchanged: DiffNode[] = [];
    let renderNext = false;
    for (const element of node.ch!) {
      const shown = element.a !== "noop" || this.visible(element, { parentAction: node.a });
      if (!shown && !renderNext) {
        unchanged.push(element);
        continue;
      }
      renderNext = false;
      this.hidden(depth, unchanged.length - 1, "element");
      if (unchanged.length) this.element(unchanged.at(-1)!, depth, json, ",");
      unchanged = [];
      if (element.a !== "noop") renderNext = true;
      this.element(element, depth, json, ",");
    }
    this.hidden(depth, unchanged.length, "element");
  }

  textLines(node: DiffNode, depth: number) {
    const changed = node.ch!.map((line, index) => (line.a !== "noop" ? index : -1)).filter((index) => index >= 0);
    const perLine = node.a === "update" && !node.f;
    const near = (index: number) => !perLine || this.showUnchanged ||
      changed.some((other) => Math.abs(other - index) <= textContext);
    let hiddenCount = 0;
    node.ch!.forEach((line, index) => {
      if (line.a !== "noop" || near(index)) {
        this.hidden(depth, hiddenCount, "line");
        hiddenCount = 0;
        // A heredoc added or removed as a whole has no marker on each line.
        this.push(depth, perLine ? line.a : node.a, [literal((line.f ?? line.b)!)], perLine ? undefined : " ");
      } else {
        hiddenCount++;
      }
    });
    this.hidden(depth, hiddenCount, "line");
  }

  // A composite value: an object, a list, a heredoc string or jsonencode(...).
  composite(node: DiffNode, depth: number, head: Segment[], json: boolean, toNull = false) {
    const note = this.replaceNote(node);
    const suffix = closingSuffix(node, toNull);
    if (node.j && !json) {
      this.push(depth, node.a, [...head, ["fn", "jsonencode("], ...note]);
      this.element({ ...node, j: false, r: false, k: null }, depth + 1, true, "", false);
      this.close(depth, node, [["fn", ")"], ...suffix]);
      return;
    }
    if (node.c === "text") {
      this.push(depth, node.a, [...head, ["p", "<<-EOT"], ...note]);
      this.textLines(node, depth + 1);
      this.close(depth, node, [["p", "EOT"], ...suffix]);
      return;
    }
    const [open, close] = node.c === "array" ? ["[", "]"] : ["{", "}"];
    if (node.b) head = [...head, literal(node.b), ["arrow", " -> "]];
    if (!node.ch!.length) {
      this.push(depth, node.a, [...head, ["p", open + close], ...suffix, ...note]);
      return;
    }
    this.push(depth, node.a, [...head, ["p", open], ...note]);
    if (node.c === "array") this.elements(node, depth + 1, json);
    else this.members(node, depth + 1, { json });
    this.close(depth, node, [["p", close], ...suffix]);
  }

  attribute(node: DiffNode, depth: number, pad: number, json: boolean, toNull = true) {
    const head: Segment[] = [["key", keyText(node.k).padEnd(pad)], ["p", " = "]];
    if (node.ch || node.c === "text") this.composite(node, depth, head, json, toNull);
    else this.push(depth, node.a, [...head, ...valueSegments(node, toNull), ...this.replaceNote(node)]);
  }

  element(node: DiffNode, depth: number, json: boolean, comma: string, withComma = true) {
    const tail = withComma ? comma : "";
    if (node.ch || node.c === "text") {
      const before = this.lines.length;
      this.composite(node, depth, [], json);
      const last = this.lines[this.lines.length - 1]!;
      if (tail && this.lines.length > before) last.s.push(["p", tail]);
      return;
    }
    this.push(depth, node.a, [...valueSegments(node, false), ["p", tail], ...this.replaceNote(node)]);
  }
}

// Lines of a resource body, without the surrounding `resource "type" "name" {}`.
export function resourceBodyLines(diff: DiffNode | null | undefined, options: LineOptions = {}, depth = 0): Line[] {
  const writer = new Writer(options);
  if (diff?.c === "object") writer.members(diff, depth, { top: true });
  else if (diff) writer.attribute({ ...diff, k: "value" }, depth, 0, false);
  return writer.lines;
}

export function outputLines(outputs: OutputEntry[], options: LineOptions = {}, depth = 0): Line[] {
  const writer = new Writer(options);
  const pad = Math.max(0, ...outputs.map((output) => keyText(output.name).length));
  for (const output of outputs) writer.attribute({ ...output.diff, k: output.name }, depth, pad, false);
  return writer.lines;
}

export function headerText(entry: ResourceEntry): string {
  return entry.action === "move" ? `${entry.previousAddress} ${entry.sentence}` : `${entry.address} ${entry.sentence}`;
}

// Full Terraform-like text for one resource, used by the Markdown renderer.
export function resourceLines(entry: ResourceEntry, options: LineOptions = {}): Line[] {
  const lines: Line[] = [{ d: 0, m: "", a: "noop", s: [["cmt", `# ${headerText(entry)}`]] }];
  for (const note of entry.notes) lines.push({ d: 0, m: "", a: "noop", s: [["cmt", `# (${note})`]] });
  const keyword = entry.mode === "data" ? "data" : "resource";
  lines.push({
    d: 0, m: entry.marker, a: entry.action,
    s: [["kw", keyword], ["p", " "], ["str", JSON.stringify(entry.type)], ["p", " "], ["str", JSON.stringify(entry.name)], ["p", " {"]],
  });
  lines.push(...resourceBodyLines(entry.diff, options, 1));
  lines.push({ d: 0, m: " ", a: "noop", s: [["p", "}"]] });
  return lines;
}

export function lineText(line: Line): string {
  const text = line.s.map(([, part]) => part).join("");
  // Comment lines above a resource have no marker column.
  if (line.m === "") return `  ${text}`;
  return `${"    ".repeat(line.d)}${line.m.padStart(3)} ${text}`;
}
